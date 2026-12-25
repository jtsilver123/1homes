-- Easier prices for owners, an optional non-refundable rate for guests, and sharper photos of the first home.

-- 1. The non-refundable rate. Off until an owner sets `noRefund`, a whole % off the nights. What a guest agreed to is kept on their stay, so later changes to the terms do not reach it.
alter table public.bookings add column no_refund boolean not null default false, add column terms text not null default '';
-- The same words as NO_REFUND in lib/site.ts.
create function public.no_refund_terms() returns text language sql immutable as $$
  select 'This is the non-refundable rate. If you cancel, nothing is paid back. If the owners have to cancel, you get everything back.' $$;
create function public.guard_no_refund() returns trigger language plpgsql set search_path = public as $$
begin
  if new.data ? 'noRefund' and (jsonb_typeof(new.data->'noRefund') <> 'number' or (new.data->>'noRefund')::numeric not between 0 and 50 or (new.data->>'noRefund')::numeric % 1 <> 0) then raise exception 'Choose a whole number from 0 to 50 for the non-refundable rate.'; end if;
  return new;
end $$;
create trigger guard_no_refund before insert or update of data on public.homes for each row execute function guard_no_refund();

drop function public.request_stay(uuid, date, date, int, text, text, text, text, uuid);
drop function public.add_stay(uuid, text, date, date, int, text, text, text, text, uuid);
drop function public.quote(uuid, date, date, int, numeric, boolean);
-- Must match quote() in lib/pricing.ts; test/db.test.js compares the two.
create function public.quote(p_home uuid, p_in date, p_out date, p_guests int, p_rate numeric default null, p_set boolean default false, p_no_refund boolean default false) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  s jsonb; d date; m text; se jsonb; min_n int; room numeric := 0; n int := p_out - p_in;
  today date := (now() at time zone 'America/Mazatlan')::date;
begin
  select data into s from homes where id = p_home;
  if s is null then raise exception 'That home was not found.'; end if;
  if p_in is null or p_out is null or n < 1 then raise exception 'Choose a day to leave that is after you arrive.'; end if;
  if p_in < today then raise exception 'That day has passed. Choose a later day to arrive.'; end if;
  if p_out - today > (s->>'maxAdvanceDays')::int then raise exception 'Those dates are too far ahead to book yet. Please choose earlier dates.'; end if;
  if p_guests is null or p_guests < 1 or p_guests > (s->>'maxGuests')::int then raise exception 'This home has room for up to % guests.', s->>'maxGuests'; end if;
  min_n := (s->>'minNights')::int;
  for i in 0 .. n - 1 loop
    d := p_in + i; m := to_char(d, 'MM-DD');
    select e into se from jsonb_array_elements(s->'seasons') with ordinality t(e, o)
      where case when e->>'from' <= e->>'to' then m between e->>'from' and e->>'to'
                 else m >= e->>'from' or m <= e->>'to' end
      order by o limit 1;
    room := room + coalesce(p_rate, (se->>'rate')::numeric, (s->>'baseRate')::numeric);
    min_n := greatest(min_n, coalesce((se->>'minNights')::int, 0));
  end loop;
  if n < min_n and not p_set then raise exception 'For these dates, please stay % nights or more.', min_n; end if;
  -- The rate for a guest who gives up their refund: that much off the nights, never off an owner's own rate.
  if p_no_refund and p_rate is null then room := round(room * (100 - coalesce((s->>'noRefund')::int, 0)) / 100, 2); end if;
  return round((room + (s->>'cleaningFee')::numeric) * (1 + (s->>'taxRate')::numeric), 2);
end $$;
create function public.add_stay(p_home uuid, p_status text, p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text, p_message text, p_invite uuid default null, p_no_refund boolean default false)
returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b bookings; t numeric; i invites;
begin
  if not exists (select 1 from homes where id = p_home and status = 'live') then raise exception 'That home is not open for booking.'; end if;
  if (select (data->>'sample')::boolean from homes where id = p_home) then raise exception 'Booking opens soon. The rates here are not final yet.'; end if;
  select * into i from invites where key = p_invite and kind = 'guest' and home = p_home and checkin = p_in and checkout = p_out and created_at > now() - interval '180 days';
  if p_no_refund and (i.rate is not null or coalesce((select (data->>'noRefund')::int from homes where id = p_home), 0) = 0) then raise exception 'The non-refundable rate is not offered for these dates. Please choose again.'; end if;
  t := quote(p_home, p_in, p_out, p_guests, i.rate, i.key is not null, p_no_refund);
  if length(trim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'Please add your name.'; end if;
  if coalesce(p_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then raise exception 'Please add a valid email.'; end if;
  if length(coalesce(p_phone,'')) > 40 or length(coalesce(p_message,'')) > 2000 then raise exception 'That message is too long.'; end if;
  update bookings set status = 'expired' where status = 'hold' and hold_until < now();
  if exists (select 1 from bookings where home = p_home and (status in ('hold','confirmed','blocked') or (status = 'conflict' and channel is not null)) and stay && daterange(p_in, p_out) and not (held and invite is not distinct from p_invite)) then
    raise exception 'Those dates were just taken. Please choose others.';
  end if;
  if p_status = 'hold' then update bookings set status = 'expired' where home = p_home and held and status = 'hold' and invite = p_invite; end if;
  insert into bookings (home, status, checkin, checkout, guests, name, email, phone, message, total, no_refund, terms, hold_until)
  values (p_home, p_status, p_in, p_out, p_guests, trim(p_name), lower(trim(p_email)), coalesce(p_phone,''), coalesce(p_message,''), t, p_no_refund, case when p_no_refund then no_refund_terms() else coalesce((select data->>'cancellation' from homes where id = p_home), '') end,
    case when p_status = 'hold' then now() + interval '35 minutes' end)
  returning * into b;
  return b;
exception when exclusion_violation then
  raise exception 'Those dates were just taken. Please choose others.';
end $$;
create function public.request_stay(p_home uuid, p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text default '', p_message text default '', p_invite uuid default null, p_no_refund boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  -- A dropped connection makes people press twice. That is one request, not two.
  select * into b from bookings where home = p_home and status = 'request' and email = lower(trim(p_email)) and name = trim(p_name) and checkin = p_in and checkout = p_out and guests = p_guests and invite is not distinct from p_invite and no_refund = p_no_refund and created_at > now() - interval '10 minutes' limit 1;
  if b.id is not null then return jsonb_build_object('id', b.id, 'total', b.total, 'key', b.guest_key, 'again', true); end if;
  if (select count(*) from bookings where home = p_home and status = 'request' and created_at > now() - interval '1 day') >= 60
     or (select count(*) from bookings where status = 'request' and email = lower(trim(p_email)) and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many requests today. Please try again tomorrow.';
  end if;
  b := add_stay(p_home, 'request', p_in, p_out, p_guests, p_name, p_email, p_phone, p_message, p_invite, p_no_refund);
  return jsonb_build_object('id', b.id, 'total', b.total, 'key', b.guest_key);
end $$;
revoke execute on function public.quote(uuid, date, date, int, numeric, boolean, boolean), public.add_stay(uuid, text, date, date, int, text, text, text, text, uuid, boolean), public.request_stay(uuid, date, date, int, text, text, text, text, uuid, boolean), public.guard_no_refund() from public, anon, authenticated;
grant execute on function public.add_stay(uuid, text, date, date, int, text, text, text, text, uuid, boolean), public.request_stay(uuid, date, date, int, text, text, text, text, uuid, boolean) to service_role;

create or replace view public.my_bookings as
  select b.id, b.home, b.status, b.checkin, b.checkout, b.guests, case when h.hidden then no_contacts(b.name) else b.name end as name, case when h.hidden then '' else b.email end as email, case when h.hidden then '' else b.phone end as phone,
    case when h.hidden then no_contacts(b.message) else b.message end as message, b.notes, b.total, b.paid, b.channel, b.uid, b.fee_pct, b.our_pct, b.card_paid, b.refunded_at, b.created_at, b.alerted_at, b.guest_key,
    case when h.hidden then (select coalesce(jsonb_object_agg(e.key, no_contacts(e.value)), '{}') from jsonb_each_text(b.trip) e) else b.trip end as trip,
    b.invite, b.withdrawn, b.sent, b.typed, b.held, b.hold_until, b.gift, b.advisor, b.advisor_fee, b.advisor_paid, b.needs_sign, b.deposit, b.direct_price, h.hidden,
    case when is_admin() then b.claim when not b.sent then b.claim - 'of' end as claim, b.claim_ok, b.no_refund
  from public.bookings b cross join lateral (select not is_admin() and hides_contact(b) as hidden) h
  where b.home in (select my_homes());

-- The guest's page shows the terms they booked on.
create or replace function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := stay_terms(p_key); b bookings; w boolean; card boolean;
begin
  if r is null then return null; end if;
  select * into b from bookings where guest_key = p_key; w := hides_contact(b);
  card := coalesce((select (h.data->>'payOnline')::boolean from homes h where h.id = b.home), false);
  if not card and b.status = 'confirmed' and b.channel is null and not b.sent and b.our_pct = 0 and b.gift = '{}' and b.total > b.paid and coalesce(r->'agreement'->>'name', 'none') <> '' then
    r := r || jsonb_build_object('pay', coalesce((select g.pay from guides g where g.home = b.home), ''));
  end if;
  return r || jsonb_build_object('email', case when w then '' else r->>'email' end, 'write', w and b.status not in ('hold','expired') and b.checkout >= cabo_now()::date,
    'cancellation', coalesce(nullif(b.terms, ''), r->>'cancellation'), 'no_refund', b.no_refund, 'found', b.our_pct > 0 and b.channel is null and not b.sent and card,
    'said', coalesce((select jsonb_agg(jsonb_build_object('body', l.body, 'at', l.sent_at, 'team', l.to_team) order by l.created_at desc) from letters l where l.booking = b.id and l.from_guest), '[]'));
end $$;

-- 2. How far below the building an owner wants to be. In its own table, because guests can read a home's settings.
create table public.rate_rules (
  home uuid primary key references public.homes (id) on delete cascade,
  under numeric(4,1) not null default 5 check (under between 0 and 40),
  keep boolean not null default false, -- move the prices each week to stay there
  floor int check (floor between 1 and 100000), -- never below this
  check (not keep or floor is not null)
);
alter table public.rate_rules enable row level security;
revoke all on public.rate_rules from public, anon, authenticated;
create policy "rate rules of my homes" on public.rate_rules for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
grant select, insert, update on public.rate_rules to authenticated;
grant all on public.rate_rules to service_role;

-- What a guest who can still cancel pays the building. `nightly` stays its lowest price of all.
alter table public.official_rates add column flex numeric(10,2) check (flex between 1 and 100000), add column flex_service numeric(10,2) not null default 0 check (flex_service between 0 and 100000);
create or replace function public.save_official(p_home uuid, p_rows jsonb) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from official_rates where home = p_home and auto and seen_on < (now() at time zone 'America/Mazatlan')::date - 60;
  insert into official_rates (home, checkin, checkout, nightly, service, full_price, flex, flex_service, auto)
    select p_home, (r->>'checkin')::date, (r->>'checkout')::date, (r->>'nightly')::numeric, coalesce((r->>'service')::numeric, 0), (r->>'full')::numeric, (r->>'flex')::numeric, coalesce((r->>'flexService')::numeric, 0), true from jsonb_array_elements(p_rows) r;
  get diagnostics n = row_count;
  return n;
end $$;

-- Changes only the prices named, on what is saved now, and only while the owner has asked for it. Never below their floor.
create function public.follow_rates(p_home uuid, p_base int, p_seasons jsonb) returns boolean language plpgsql security definer set search_path = public as $$
declare f int; was jsonb; now_ jsonb;
begin
  select floor into f from rate_rules where home = p_home and keep;
  if f is null then return false; end if;
  select data into was from homes where id = p_home for update;
  now_ := was || jsonb_build_object('seasons', coalesce((select jsonb_agg(case when p_seasons ? (e->>'name') then e || jsonb_build_object('rate', greatest(f, (p_seasons->>(e->>'name'))::int)) else e end order by o) from jsonb_array_elements(was->'seasons') with ordinality t(e, o)), '[]'));
  if p_base is not null then now_ := now_ || jsonb_build_object('baseRate', greatest(f, p_base)); end if;
  if now_ = was then return false; end if;
  update homes set data = now_ where id = p_home;
  return true;
end $$;
revoke execute on function public.follow_rates(uuid, int, jsonb) from public, anon, authenticated;
grant execute on function public.follow_rates(uuid, int, jsonb) to service_role;

-- 3. The same photos, from sharper files, and the airport drive as our guide has it.
update public.homes set data = regexp_replace(data::text, '/home/(hero|living|dining|kitchen|terrace|pool|primary|king2|twin|bath|bath2)\.webp', '/home/\1-hd.webp', 'g')::jsonb where data::text ~ '/home/[a-z0-9]+\.webp';
update public.homes set data = jsonb_set(data, '{home,gettingHere}', '"Los Cabos International (SJD) is around 50 minutes by road."') where data->'home'->>'gettingHere' = 'Los Cabos International (SJD) is about 45 minutes by road.';
