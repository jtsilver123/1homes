-- A direct connection to Airbnb, Vrbo and Booking.com through Beds24. Off until we turn it on for a home.
create table public.links (
  home uuid primary key references public.homes (id) on delete cascade,
  property bigint not null check (property > 0), room bigint not null unique check (room > 0),
  sites text[] not null check (sites <@ array['Airbnb','Vrbo','Booking.com'] and cardinality(sites) > 0),
  live boolean not null default false,
  sent jsonb not null default '{}', -- what each night was last set to there, so only changes are sent
  last_sync timestamptz, last_error text not null default '', alerted_at timestamptz
);
alter table public.links enable row level security;
create policy "owners see their link" on public.links for select to authenticated using (home in (select my_homes()));
revoke all on public.links from anon, authenticated;
grant select (home, property, room, sites, live, last_sync, last_error) on public.links to authenticated;
grant all on public.links to service_role;

-- What the booking site last said a stay was worth, so an amount the owner corrects is not overwritten.
alter table public.bookings add direct_price numeric(12,2);

create function public.set_link(p_home uuid, p_property bigint, p_room bigint, p_sites text[], p_live boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Only our team can connect a home.'; end if;
  if cardinality(coalesce(p_sites, '{}')) = 0 then raise exception 'Choose at least one booking site.'; end if;
  if coalesce(p_property, 0) <= 0 or coalesce(p_room, 0) <= 0 then raise exception 'Add both numbers from Beds24.'; end if;
  if exists (select 1 from links where room = p_room and home <> p_home) then raise exception 'Another home already uses that room number.'; end if;
  insert into links (home, property, room, sites, live) values (p_home, p_property, p_room, p_sites, p_live)
  on conflict (home) do update set property = excluded.property, room = excluded.room, sites = excluded.sites, live = excluded.live, sent = '{}', last_error = '', alerted_at = null;
end $$;

-- Stays from the booking sites. A stay missing from the list is left alone: only a cancellation there cancels it here.
create function public.save_direct(p_home uuid, p_stays jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb; c channels; ref text; a date; b date; price numeric; k uuid; tries text;
begin
  perform 1 from links where home = p_home for update;
  update bookings set status = 'expired' where home = p_home and status = 'hold' and hold_until < now();
  -- Cancellations first, so their nights are free for whoever took them next.
  for e in select x from jsonb_array_elements(p_stays) x order by (x->>'gone')::boolean desc loop
    ref := 'b24:' || (e->>'id');
    select * into c from channels where home = p_home and name = e->>'site' limit 1;
    if (e->>'gone')::boolean then
      update bookings set status = 'cancelled' where channel = c.id and uid = ref and status in ('confirmed','conflict');
      continue;
    end if;
    if c.id is null then insert into channels (home, name, sort) values (p_home, e->>'site', 99) returning * into c; end if;
    a := (e->>'start')::date; b := (e->>'end')::date; price := nullif((e->>'total')::numeric, 0);
    if b <= a or exists (select 1 from bookings where channel = c.id and uid = ref and status = 'declined') then continue; end if;
    -- The same stay, typed in or read from the calendar before the direct connection.
    if not exists (select 1 from bookings where channel = c.id and uid = ref) then
      update bookings set uid = ref where id = (select id from bookings where channel = c.id and coalesce(uid, '') not like 'b24:%' and status in ('confirmed','conflict') and checkin = a and checkout = b limit 1);
    end if;
    foreach tries in array array['confirmed','conflict'] loop
      begin
        insert into bookings as t (home, channel, uid, status, checkin, checkout, guests, name, phone, total, direct_price, fee_pct)
        values (p_home, c.id, ref, tries, a, b, (e->>'guests')::int, left(coalesce(e->>'name', ''), 120), left(coalesce(e->>'phone', ''), 40), coalesce(price, 0), price, coalesce((e->>'fee')::numeric, c.fee, 0))
        on conflict (channel, uid) do update set status = excluded.status, checkin = excluded.checkin, checkout = excluded.checkout, guests = coalesce(excluded.guests, t.guests),
          name = coalesce(nullif(excluded.name, ''), t.name), phone = coalesce(nullif(excluded.phone, ''), t.phone),
          total = case when excluded.direct_price is not null and excluded.direct_price is distinct from t.direct_price then excluded.direct_price else t.total end,
          fee_pct = case when excluded.direct_price is not null and excluded.direct_price is distinct from t.direct_price then excluded.fee_pct else t.fee_pct end,
          direct_price = coalesce(excluded.direct_price, t.direct_price);
        exit;
      exception when exclusion_violation then null;
      end;
    end loop;
  end loop;
  update channels set live = true, last_sync = now(), last_error = '' where home = p_home and name = any ((select sites from links where home = p_home)::text[]);
  for k in select id from bookings where home = p_home and status = 'conflict' and uid like 'b24:%' and checkout >= current_date loop
    begin update bookings set status = 'confirmed' where id = k; exception when exclusion_violation then null; end;
  end loop;
end $$;

revoke execute on function public.set_link(uuid, bigint, bigint, text[], boolean), public.save_direct(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.set_link(uuid, bigint, bigint, text[], boolean) to authenticated;
grant execute on function public.save_direct(uuid, jsonb) to service_role;
