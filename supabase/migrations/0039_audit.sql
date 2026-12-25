-- Fixes from the December 2026 audit.

-- 1. What a guest agreed to, their private link and a request they took back stay as they are, whoever signed in asks. Guests and our server have no signed-in user.
create function public.keep_promises() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.terms := old.terms; new.no_refund := old.no_refund; new.withdrawn := old.withdrawn; new.guest_key := old.guest_key;
  end if;
  return new;
end $$;
create trigger a_keep_promises before update on public.bookings for each row execute function keep_promises();

-- 2. A stay moved to earlier dates is still paid before the guest arrives.
create or replace function public.set_pay_by() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; d date := cabo_now()::date;
begin
  if tg_op = 'INSERT' then new.pay_by := null; return new; end if;
  new.pay_by := old.pay_by;
  if old.status = 'request' and new.status = 'confirmed' and new.channel is null and new.total > new.paid then
    select coalesce((data->>'payDays')::int, 0) into n from homes where id = new.home;
    if n > 0 then new.pay_by := greatest(d, least(d + n, new.checkin - 1)); end if;
  elsif new.checkin < old.checkin and new.pay_by >= new.checkin then new.pay_by := greatest(d, new.checkin - 1);
  end if;
  return new;
end $$;

-- 3. Owners see the terms each stay was booked on.
create or replace view public.my_bookings as
  select b.id, b.home, b.status, b.checkin, b.checkout, b.guests, case when h.hidden then no_contacts(b.name) else b.name end as name, case when h.hidden then '' else b.email end as email, case when h.hidden then '' else b.phone end as phone,
    case when h.hidden then no_contacts(b.message) else b.message end as message, b.notes, b.total, b.paid, b.channel, b.uid, b.fee_pct, b.our_pct, b.card_paid, b.refunded_at, b.created_at, b.alerted_at, b.guest_key,
    case when h.hidden then (select coalesce(jsonb_object_agg(e.key, no_contacts(e.value)), '{}') from jsonb_each_text(b.trip) e) else b.trip end as trip,
    b.invite, b.withdrawn, b.sent, b.typed, b.held, b.hold_until, b.gift, b.advisor, b.advisor_fee, b.advisor_paid, b.needs_sign, b.deposit, b.direct_price, h.hidden,
    case when is_admin() then b.claim when not b.sent then b.claim - 'of' end as claim, b.claim_ok, b.no_refund, b.pay_by, b.terms
  from public.bookings b cross join lateral (select not is_admin() and hides_contact(b) as hidden) h
  where b.home in (select my_homes());

-- 4. A few emails a run, and ones already sent never stand in the way of new ones.
create or replace function public.take_mails() returns table (booking uuid, kind text, body text)
language plpgsql security definer set search_path = public as $$
declare d date := cabo_now()::date;
begin
  return query
  with due as (
    select b.id, m.kind k, m.body t from bookings b join mails m on m.home = b.home and m.live
    where b.status = 'confirmed' and b.channel is null and b.uid is null and b.email <> ''
      and case m.kind when 'arrival' then b.checkin between d + 1 and d + 7 and exists (select 1 from guides g where g.home = b.home and trim(g.address) <> '' and trim(g.entry) <> '') else b.checkout = d + 1 and b.checkin < d end
      and not exists (select 1 from mailed x where x.booking = b.id and x.kind = m.kind)
    order by b.checkin limit 5
  ), kept as (insert into mailed (booking, kind) select id, k from due on conflict do nothing returning mailed.booking b, mailed.kind k)
  select kept.b, kept.k, due.t from kept join due on due.id = kept.b and due.k = kept.k;
end $$;
create or replace function public.take_nudges() returns table (booking uuid, kind text)
language plpgsql security definer set search_path = public as $$
declare d date := cabo_now()::date;
begin
  return query
  with due as (
    select w.id, w.k from (
      select b.id, b.created_at, case when b.status = 'confirmed' then 'late' when b.created_at < now() - interval '60 hours' then 'still' else 'wait' end k
      from bookings b
      where b.channel is null and not b.held and (
        (b.status = 'request' and b.checkin >= d and b.created_at < now() - interval '12 hours')
        or (b.status = 'confirmed' and b.total > b.paid and b.pay_by < d and b.checkout > d))) w
    where not exists (select 1 from nudged x where x.booking = w.id and x.kind = w.k)
    order by w.created_at desc limit 5
  )
  insert into nudged as n (booking, kind) select id, k from due on conflict do nothing returning n.booking, n.kind;
end $$;

-- 5. When we last looked at the building's prices, whatever came of it, so we never ask more often than we said.
create table public.official_looks (home uuid primary key references public.homes (id) on delete cascade, at timestamptz not null default now());
alter table public.official_looks enable row level security;
revoke all on public.official_looks from public, anon, authenticated;
grant all on public.official_looks to service_role;
insert into public.official_looks (home, at) select home, max(created_at) from public.official_rates where auto group by home;
-- True, and counted, when this home was not looked at for that long. 
create function public.may_look(p_home uuid, p_hours numeric) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into official_looks (home) values (p_home)
    on conflict (home) do update set at = now() where official_looks.at < now() - make_interval(secs => p_hours * 3600);
  return found;
end $$;
revoke execute on function public.keep_promises(), public.may_look(uuid, numeric) from public, anon, authenticated;
grant execute on function public.may_look(uuid, numeric) to service_role;

-- 6. An assistant says it too when a yes would leave the guest with no way to pay.
alter function public.assistant_check(uuid, text, jsonb) rename to assistant_check_most;
create function public.assistant_check(p_home uuid, p_kind text, p jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare t text := assistant_check_most(p_home, p_kind, p);
begin
  if p_kind = 'approve' and exists (select 1 from bookings b join homes h on h.id = b.home where b.id = (p->>'stay')::uuid and b.home = p_home and b.channel is null and b.total > b.paid
      and (b.sent or (not coalesce((h.data->>'payOnline')::boolean, false) and b.our_pct = 0 and b.card_paid = 0)))
    and not exists (select 1 from guides g where g.home = p_home and trim(g.pay) <> '') then
    t := t || ' They will not see how to pay yet: the main owner adds that on the site, under Bookings, then Payments.';
  end if;
  return t;
end $$;
revoke execute on function public.assistant_check(uuid, text, jsonb), public.assistant_check_most(uuid, text, jsonb) from public, anon, authenticated;
