-- Channels: every place the home is listed, with a calendar link in each direction.
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null default 'calendar' check (kind in ('calendar','manual')),
  live boolean not null default false,                 -- off = our link tells the channel every date is taken
  fee numeric(5,2),                                   -- percent taken by the channel
  listing_url text not null default '',
  import_url text not null default '',                -- the channel's iCal link
  export_key uuid not null default gen_random_uuid(), -- secret in the link we give the channel
  last_sync timestamptz,
  last_error text not null default '',
  note text not null default '',
  sort int not null default 0
);
alter table public.channels enable row level security;
revoke all on public.channels from anon;
create policy "owners manage channels" on public.channels for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.channels to authenticated, service_role;

alter table public.bookings add channel uuid references public.channels (id) on delete set null, add uid text,
  add fee_pct numeric(5,2) not null default 0 check (fee_pct between 0 and 100); -- the channel's fee when this stay was booked
create unique index bookings_channel_uid on public.bookings (channel, uid);

-- Fees as published in December 2026. Check each against your own agreement.
insert into public.channels (name, kind, fee, sort, note) values
  ('Airbnb', 'calendar', 16, 1, 'Widest reach. The 16% is the Mexico host fee.'),
  ('Vrbo', 'calendar', 12, 2, 'Families and groups. Guests also pay Vrbo a service fee.'),
  ('Booking.com', 'calendar', 15, 3, 'International guests. Around 15%; your agreement sets the exact rate.'),
  ('Plum Guide', 'calendar', 16.5, 4, 'Vetted, design-led homes. Also a one-time $400 onboarding fee.'),
  ('Houfy', 'calendar', 0, 5, 'No commission and a small audience. You take the payment.'),
  ('Furnished Finder', 'calendar', 0, 6, 'Stays of 30 days or more. $199 a year instead of a commission.'),
  ('Google', 'manual', 0, 7, 'Free listings in Search and Maps, only through an approved booking partner.'),
  ('Marriott Homes & Villas', 'manual', 15, 8, 'Premium guests. Only through an approved management company.'),
  ('Craigslist', 'manual', 0, 9, 'Free, with a high scam risk. Send people to this site to book.'),
  ('1 Homes', 'calendar', null, 10, 'Add the fee from your rental agreement.');

-- Makes our copy of a channel's calendar match its feed.
-- p_events: [{uid, start, end, block, name}]. block = the channel marked dates unavailable rather than sold.
-- Those are skipped: mostly they repeat dates we sent. Owners block dates here, not on a channel.
create function public.sync_channel(p_id uuid, p_events jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb; a date; b date; f numeric := coalesce((select fee from channels where id = p_id), 0);
begin
  update bookings set status = 'expired' where status = 'hold' and hold_until < now();
  update bookings set status = 'cancelled' where channel = p_id and checkout >= current_date and status in ('confirmed','blocked','conflict')
    and uid not in (select x->>'uid' from jsonb_array_elements(p_events) x where not (x->>'block')::boolean);
  for e in select * from jsonb_array_elements(p_events) loop
    a := (e->>'start')::date; b := (e->>'end')::date;
    if b < current_date or (e->>'block')::boolean then continue; end if;
    -- The owner dismissed this one.
    if exists (select 1 from bookings where channel = p_id and uid = e->>'uid' and status = 'declined') then continue; end if;
    begin
      insert into bookings (channel, uid, status, checkin, checkout, name, fee_pct) values (p_id, e->>'uid', 'confirmed', a, b, left(coalesce(e->>'name',''), 120), f)
      on conflict (channel, uid) do update set status = excluded.status, checkin = excluded.checkin, checkout = excluded.checkout;
    exception when exclusion_violation then
      insert into bookings (channel, uid, status, checkin, checkout, name, fee_pct) values (p_id, e->>'uid', 'conflict', a, b, left(coalesce(e->>'name',''), 120), f)
      on conflict (channel, uid) do update set status = 'conflict', checkin = excluded.checkin, checkout = excluded.checkout;
    end;
  end loop;
  update channels set last_sync = now(), last_error = '' where id = p_id;
end $$;

-- Dates a channel should block: everything except what it told us itself. No guest details.
-- A channel that is switched off is told the next two years are taken.
create function public.export_calendar(p_key uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not c.live then jsonb_build_array(jsonb_build_object('id', c.id, 'start', current_date, 'end', current_date + 730)) else coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'start', b.checkin, 'end', b.checkout) order by b.checkin)
    from bookings b where b.channel is distinct from c.id and b.checkout >= current_date
      and (b.status in ('confirmed','blocked') or (b.status = 'hold' and b.hold_until > now()))), '[]') end
  from channels c where c.export_key = p_key
$$;
revoke execute on function public.sync_channel(uuid, jsonb), public.export_calendar(uuid) from public, anon, authenticated;
grant execute on function public.sync_channel(uuid, jsonb), public.export_calendar(uuid) to service_role;
