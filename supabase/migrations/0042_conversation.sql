-- One conversation for each stay. The guest reads both sides on their page and can write there from the day they ask;
-- owners see it in the admin, with what still waits for an answer. Each message is emailed to the other side by our server.
alter table public.letters add seen_at timestamptz;
update public.letters set seen_at = now() where from_guest;

-- An owner's own words answer what the guest wrote before them. Our ready-made emails, such as "your payment has arrived", carry the link to the page and answer nothing.
create function public.answered_letters() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.from_guest and new.sent_at is not null and (tg_op = 'INSERT' or old.sent_at is null) and strpos(new.body, '/stay/' || (select guest_key from bookings where id = new.booking)) = 0 then
    update letters set seen_at = now() where booking = new.booking and from_guest and seen_at is null and created_at <= new.created_at;
  end if;
  return null;
end $$;
create trigger answered_letters after insert or update of sent_at on public.letters for each row execute function answered_letters();

-- "No reply needed".
create function public.heard(p_booking uuid) returns void
language sql security definer set search_path = public as $$
  update letters set seen_at = now() where booking = p_booking and home in (select my_homes()) and from_guest and not to_team and seen_at is null;
$$;

alter function public.guest_stay(uuid) rename to guest_stay_quiet;
create function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := guest_stay_quiet(p_key); b bookings; w boolean; agent boolean;
begin
  if r is null then return null; end if;
  select * into b from bookings where guest_key = p_key;
  -- What we write about an advisor's stay goes to the advisor, who may share this page with their client. So it stays out of the page, as before.
  w := hides_contact(b); agent := coalesce(b.advisor->>'name', '') <> '';
  return r || jsonb_build_object('hidden', w,
    'write', b.channel is null and not b.held and b.email <> '' and b.status not in ('blocked','expired','hold') and b.checkout >= cabo_now()::date - 30 and (w or not agent),
    'asked', case when b.channel is null and not b.typed and not agent and trim(b.message) <> '' then jsonb_build_object('body', b.message, 'at', b.created_at) end,
    'said', coalesce((select jsonb_agg(jsonb_build_object('body', l.body, 'at', l.sent_at, 'team', l.to_team, 'ours', not l.from_guest) order by l.created_at desc)
      from letters l where l.booking = b.id and l.sent_at is not null and (l.from_guest or not agent)), '[]'));
end $$;
revoke execute on function public.answered_letters(), public.heard(uuid), public.guest_stay_quiet(uuid), public.guest_stay(uuid) from public, anon, authenticated;
grant execute on function public.heard(uuid) to authenticated;
grant execute on function public.guest_stay(uuid) to anon, authenticated, service_role;
