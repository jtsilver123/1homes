-- Days' notice before an arrival, a date to pay by, and reminders to owners who have not answered.

-- 1. `notice`: the fewest days between asking and arriving. `payDays`: how many days a guest has to pay after a yes. Both off when blank or 0.
create function public.guard_timing() returns trigger language plpgsql set search_path = public as $$
declare k text;
begin
  foreach k in array array['notice', 'payDays'] loop
    if new.data ? k and (jsonb_typeof(new.data->k) <> 'number' or (new.data->>k)::numeric not between 0 and 60 or (new.data->>k)::numeric % 1 <> 0) then raise exception 'Choose a whole number of days, from 0 to 60.'; end if;
  end loop;
  return new;
end $$;
create trigger guard_timing before insert or update of data on public.homes for each row execute function guard_timing();

-- Must match quote() in lib/pricing.ts; test/db.test.js compares the two. Dates an owner chose for a guest need no notice.
create or replace function public.quote(p_home uuid, p_in date, p_out date, p_guests int, p_rate numeric default null, p_set boolean default false, p_no_refund boolean default false) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  s jsonb; d date; m text; se jsonb; min_n int; room numeric := 0; n int := p_out - p_in;
  today date := (now() at time zone 'America/Mazatlan')::date;
begin
  select data into s from homes where id = p_home;
  if s is null then raise exception 'That home was not found.'; end if;
  if p_in is null or p_out is null or n < 1 then raise exception 'Choose a day to leave that is after you arrive.'; end if;
  if p_in < today then raise exception 'That day has passed. Choose a later day to arrive.'; end if;
  if not p_set and p_in < today + coalesce((s->>'notice')::int, 0) then raise exception 'We need % notice. Please choose a later day to arrive.', case when (s->>'notice')::int = 1 then '1 day of' else (s->>'notice') || ' days of' end; end if;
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

-- 2. The day to pay by is set once, when an owner says yes to a request. Nobody changes it, and nothing is cancelled by itself when it passes.
alter table public.bookings add column pay_by date;
create function public.set_pay_by() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; d date := cabo_now()::date;
begin
  if tg_op = 'INSERT' then new.pay_by := null; return new; end if;
  new.pay_by := old.pay_by;
  if old.status = 'request' and new.status = 'confirmed' and new.channel is null and new.total > new.paid then
    select coalesce((data->>'payDays')::int, 0) into n from homes where id = new.home;
    if n > 0 then new.pay_by := greatest(d, least(d + n, new.checkin - 1)); end if;
  end if;
  return new;
end $$;
create trigger set_pay_by before insert or update on public.bookings for each row execute function set_pay_by();

create or replace view public.my_bookings as
  select b.id, b.home, b.status, b.checkin, b.checkout, b.guests, case when h.hidden then no_contacts(b.name) else b.name end as name, case when h.hidden then '' else b.email end as email, case when h.hidden then '' else b.phone end as phone,
    case when h.hidden then no_contacts(b.message) else b.message end as message, b.notes, b.total, b.paid, b.channel, b.uid, b.fee_pct, b.our_pct, b.card_paid, b.refunded_at, b.created_at, b.alerted_at, b.guest_key,
    case when h.hidden then (select coalesce(jsonb_object_agg(e.key, no_contacts(e.value)), '{}') from jsonb_each_text(b.trip) e) else b.trip end as trip,
    b.invite, b.withdrawn, b.sent, b.typed, b.held, b.hold_until, b.gift, b.advisor, b.advisor_fee, b.advisor_paid, b.needs_sign, b.deposit, b.direct_price, h.hidden,
    case when is_admin() then b.claim when not b.sent then b.claim - 'of' end as claim, b.claim_ok, b.no_refund, b.pay_by
  from public.bookings b cross join lateral (select not is_admin() and hides_contact(b) as hidden) h
  where b.home in (select my_homes());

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
    'cancellation', coalesce(nullif(b.terms, ''), r->>'cancellation'), 'no_refund', b.no_refund, 'pay_by', case when b.status = 'confirmed' and b.total > b.paid then b.pay_by end, 'found', b.our_pct > 0 and b.channel is null and not b.sent and card,
    'said', coalesce((select jsonb_agg(jsonb_build_object('body', l.body, 'at', l.sent_at, 'team', l.to_team) order by l.created_at desc) from letters l where l.booking = b.id and l.from_guest), '[]'));
end $$;

-- 3. The email before arrival says the page has the address, so it waits until the owner has written how to get in.
create or replace function public.take_mails() returns table (booking uuid, kind text, body text)
language plpgsql security definer set search_path = public as $$
declare d date := cabo_now()::date;
begin
  return query
  with due as (
    select b.id, m.kind k, m.body t from bookings b join mails m on m.home = b.home and m.live
    where b.status = 'confirmed' and b.channel is null and b.uid is null and b.email <> ''
      and case m.kind when 'arrival' then b.checkin between d + 1 and d + 7 and exists (select 1 from guides g where g.home = b.home and trim(g.address) <> '' and trim(g.entry) <> '') else b.checkout = d + 1 and b.checkin < d end
    order by b.checkin limit 50
  ), kept as (insert into mailed (booking, kind) select id, k from due on conflict do nothing returning mailed.booking b, mailed.kind k)
  select kept.b, kept.k, due.t from kept join due on due.id = kept.b and due.k = kept.k;
end $$;

-- 4. Reminders to owners, each once for a stay: a request the next morning, again two days later, and a payment that is late.
create table public.nudged (
  booking uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('wait', 'still', 'late')),
  at timestamptz not null default now(),
  primary key (booking, kind)
);
alter table public.nudged enable row level security;
revoke all on public.nudged from public, anon, authenticated;
grant all on public.nudged to service_role;
create function public.take_nudges() returns table (booking uuid, kind text)
language plpgsql security definer set search_path = public as $$
declare d date := cabo_now()::date;
begin
  return query
  with due as (
    select b.id, case when b.status = 'confirmed' then 'late' when b.created_at < now() - interval '60 hours' then 'still' else 'wait' end k
    from bookings b
    where b.channel is null and not b.held and (
      (b.status = 'request' and b.checkin >= d and b.created_at < now() - interval '12 hours')
      or (b.status = 'confirmed' and b.total > b.paid and b.pay_by < d and b.checkout > d))
    order by b.created_at limit 50
  )
  insert into nudged as n (booking, kind) select id, k from due on conflict do nothing returning n.booking, n.kind;
end $$;
create function public.nudge_failed(p_booking uuid, p_kind text) returns void
language sql security definer set search_path = public as $$ delete from nudged where booking = p_booking and kind = p_kind $$;
revoke execute on function public.guard_timing(), public.set_pay_by(), public.take_nudges(), public.nudge_failed(uuid, text) from public, anon, authenticated;
grant execute on function public.take_nudges(), public.nudge_failed(uuid, text) to service_role;

-- 5. Which of the building's homes a price is for, so an owner knows when the closest one was not free.
alter table public.official_rates add column room text;
create or replace function public.save_official(p_home uuid, p_rows jsonb) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from official_rates where home = p_home and auto and seen_on < (now() at time zone 'America/Mazatlan')::date - 60;
  insert into official_rates (home, checkin, checkout, nightly, service, full_price, flex, flex_service, room, auto)
    select p_home, (r->>'checkin')::date, (r->>'checkout')::date, (r->>'nightly')::numeric, coalesce((r->>'service')::numeric, 0), (r->>'full')::numeric, (r->>'flex')::numeric, coalesce((r->>'flexService')::numeric, 0), left(r->>'room', 20), true from jsonb_array_elements(p_rows) r;
  get diagnostics n = row_count;
  return n;
end $$;

-- 6. A home is only handed to someone who has signed in, so it can never be left with an address nobody uses.
create or replace function public.make_main(p_home uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_home not in (select main_homes()) then raise exception 'Only the main owner or our team can change that.'; end if;
  if not exists (select 1 from owners where home = p_home and email = p_email) then raise exception 'That person is not an owner of this home.'; end if;
  if not exists (select 1 from auth.users where lower(email) = p_email and email_confirmed_at is not null) then raise exception 'They need to sign in once first. Then you can make them the main owner.'; end if;
  if not exists (select 1 from owners where home = p_home and email = p_email and main) then
    -- Payouts and guests must never keep paying the last main owner.
    perform set_config('app.new_main', 'on', true);
    update homes set stripe_account = null, payouts_on = false where id = p_home;
    update guides set pay = '' where home = p_home and pay <> '';
    perform set_config('app.new_main', '', true);
  end if;
  update owners set main = false where home = p_home and main;
  update owners set main = true where home = p_home and email = p_email;
end $$;
