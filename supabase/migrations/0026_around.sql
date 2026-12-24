-- A guest who finds a home here is one we introduced. These parts keep it fair on both sides: contact details wait for payment, we remember who found whom for a year,
-- owners agree to one plain rule, and guests can write from their page. lib/found.ts has the same rules for the preview and our emails; test/around.test.js compares them.

alter table public.guides drop constraint guides_pay_check, add constraint guides_pay_check check (length(pay) <= 1200);

-- 1. Who found whom.
alter table public.bookings
  add claim jsonb,           -- why we think we introduced this guest: {of, why, since, until, flag}. With `flag` it is only for us to look at, and no fee is charged.
  add claim_ok timestamptz;  -- one of us has looked and decided

create function public.same_guest(a public.bookings, b public.bookings) returns text
language sql immutable set search_path = public as $$
  select case
    -- An advisor's email and phone belong to the advisor, who may send many different guests.
    when a.advisor = '{}' and b.advisor = '{}' and trim(a.email) <> '' and lower(trim(a.email)) = lower(trim(b.email)) then 'email'
    when a.advisor = '{}' and b.advisor = '{}' and length(regexp_replace(a.phone, '\D', '', 'g')) >= 10 and right(regexp_replace(a.phone, '\D', '', 'g'), 10) = right(regexp_replace(b.phone, '\D', '', 'g'), 10) then 'phone'
    when trim(a.name) ~ '\S\s+\S' and lower(regexp_replace(trim(a.name), '\s+', ' ', 'g')) = lower(regexp_replace(trim(b.name), '\s+', ' ', 'g')) then 'name'
  end
$$;

-- Runs after the other checks on a stay (they run in order of name), once it is known whether it would be free.
create function public.whose_guest() returns trigger language plpgsql security definer set search_path = public as $$
declare f bookings; y text; owner_asks boolean := auth.uid() is not null and not is_admin();
begin
  if owner_asks then
    if tg_op = 'INSERT' then new.created_at := now(); new.claim := null; new.claim_ok := null;
    else
      new.created_at := old.created_at; new.claim := old.claim; new.claim_ok := old.claim_ok;
      if old.channel is null and not old.sent and not old.typed and old.status <> 'blocked' and not old.held and new.channel is not null then raise exception 'This guest found the home here, so where it was booked cannot change. If that is wrong, tell us and we will fix it.'; end if;
      if old.claim is not null and not old.sent and new.channel is not null then raise exception 'Our fee applies to this stay, so where it was booked cannot change. If that is wrong, tell us and we will fix it.'; end if;
      if hides_contact(old) then new.email := old.email; new.phone := old.phone; new.name := old.name; new.message := old.message; new.trip := old.trip; end if;
    end if;
  end if;
  if new.claim_ok is not null or new.uid is not null or new.status = 'blocked' or new.held or new.gift <> '{}' then return new; end if;
  if tg_op = 'UPDATE' and (new.sent, new.email, new.phone, new.name, new.status, new.channel) is not distinct from (old.sent, old.email, old.phone, old.name, old.status, old.channel) then return new; end if;

  -- A year on, a guest we found who has stayed is the owner's own.
  if tg_op = 'INSERT' and auth.uid() is null and new.channel is null and not new.sent then
    if exists (select 1 from bookings x where x.home = new.home and found_here(x) and x.status = 'confirmed' and x.checkout <= cabo_now()::date and x.created_at <= now() - interval '12 months' and same_guest(x, new) in ('email', 'phone')) then new.sent := true; new.our_pct := 0; end if;
    return new;
  end if;
  if not new.sent or (tg_op = 'UPDATE' and old.claim is not null and old.sent) then return new; end if;

  -- The first time we introduced them, within the last year.
  select x.* into f from bookings x where x.home = new.home and x.id <> new.id and found_here(x) and x.created_at > now() - interval '12 months' and x.created_at <= new.created_at and same_guest(x, new) is not null order by x.created_at limit 1;
  if f.id is not null then
    y := same_guest(f, new);
    if exists (select 1 from bookings x where x.home = new.home and x.id <> new.id and x.status = 'confirmed' and same_guest(x, new) is not null
      and ((x.sent and x.channel is null and x.created_at < f.created_at) or (found_here(x) and x.checkout <= cabo_now()::date and x.created_at <= now() - interval '12 months'))) then return new; end if;
    new.claim := jsonb_build_object('of', f.id, 'why', y, 'since', (f.created_at at time zone 'America/Mazatlan')::date, 'until', ((f.created_at + interval '12 months') at time zone 'America/Mazatlan')::date);
    if new.channel is null and new.card_paid = 0 then
      new.sent := false; select direct_pct into new.our_pct from homes where id = new.home;
    else new.claim := new.claim || '{"flag": true}'; end if;
  elsif auth.uid() is not null then
    -- The very same nights as someone we introduced, under another name. That can be chance, so it is only for us to look at.
    select x.* into f from bookings x where x.home = new.home and x.id <> new.id and found_here(x) and x.status in ('request', 'declined', 'cancelled') and x.checkin = new.checkin and x.checkout = new.checkout and x.created_at > now() - interval '90 days' order by x.created_at desc limit 1;
    if f.id is not null then new.claim := jsonb_build_object('of', f.id, 'why', 'dates', 'since', (f.created_at at time zone 'America/Mazatlan')::date, 'until', ((f.created_at + interval '12 months') at time zone 'America/Mazatlan')::date, 'flag', true); end if;
  end if;
  return new;
end $$;
-- A stay by someone who found the home on our site by themselves.
create function public.found_here(b public.bookings) returns boolean
language sql immutable set search_path = public as $$ select b.channel is null and not b.sent and not b.typed and not b.held and b.status <> 'blocked' and b.claim is null $$;

-- 2. Until a guest we found has paid, owners see who they are and when, but not how to reach them. They write to each other through us.
-- Where we take no card, the owner has to arrange the payment, so they see it once they say yes. So they do once the guest has arrived.
create function public.hides_contact(b public.bookings) returns boolean
language sql stable security definer set search_path = public as $$
  select b.channel is null and not b.sent and not b.typed and not b.held and b.status <> 'blocked' and b.card_paid = 0
    and not (b.status = 'confirmed' and (greatest(b.real_in, b.checkin) <= cabo_now()::date or not coalesce((select (h.data->>'payOnline')::boolean from homes h where h.id = b.home), false)))
$$;
create trigger whose_guest before insert or update on public.bookings for each row execute function whose_guest();

revoke select on public.bookings from authenticated;
grant select (id, home, status, checkin, checkout, stay, guests, notes, total, paid, hold_until, created_at, channel, uid, fee_pct, alerted_at, our_pct, refunded_at, card_paid, guest_key, invite, held, advisor, advisor_fee, advisor_paid, withdrawn, gift, sent, typed, real_in, real_out, needs_sign, deposit, direct_price) on public.bookings to authenticated;
-- What the admin reads. Rows are limited here, because a view skips the table's own rules.
create view public.my_bookings as
  select b.id, b.home, b.status, b.checkin, b.checkout, b.guests, case when h.hidden then no_contacts(b.name) else b.name end as name, case when h.hidden then '' else b.email end as email, case when h.hidden then '' else b.phone end as phone,
    case when h.hidden then no_contacts(b.message) else b.message end as message, b.notes, b.total, b.paid, b.channel, b.uid, b.fee_pct, b.our_pct, b.card_paid, b.refunded_at, b.created_at, b.alerted_at, b.guest_key,
    case when h.hidden then (select coalesce(jsonb_object_agg(e.key, no_contacts(e.value)), '{}') from jsonb_each_text(b.trip) e) else b.trip end as trip,
    b.invite, b.withdrawn, b.sent, b.typed, b.held, b.hold_until, b.gift, b.advisor, b.advisor_fee, b.advisor_paid, b.needs_sign, b.deposit, b.direct_price, h.hidden,
    case when is_admin() then b.claim when not b.sent then b.claim - 'of' end as claim, b.claim_ok
  from public.bookings b cross join lateral (select not is_admin() and hides_contact(b) as hidden) h
  where b.home in (select my_homes());
revoke all on public.my_bookings from public, anon, authenticated;
grant select on public.my_bookings to authenticated;

-- 3. Guests write from their own page. A note about being asked to pay some other way comes to us alone.
alter table public.letters add from_guest boolean not null default false, add to_team boolean not null default false;
drop policy "what we wrote" on public.letters;
create policy "what was written" on public.letters for select to authenticated using (sent_at is not null and home in (select my_homes()) and (not to_team or is_admin()));
create or replace function public.write_letter(p_booking uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid; k uuid; b bookings;
begin
  select * into b from bookings where id = p_booking and email <> '' and channel is null and status not in ('blocked','expired','hold'); h := b.home;
  if h is null then raise exception 'You can write from here only to a guest who booked direct and left an email.'; end if;
  perform 1 from homes where id = h for update;
  if length(trim(coalesce(p_body, ''))) not between 1 and 5000 then raise exception 'Please write something first, up to 5,000 letters.'; end if;
  if hides_contact(b) and no_contacts(p_body) <> p_body then raise exception 'Please leave out phone numbers and email addresses for now. You can share them once this guest has paid.'; end if;
  if exists (select 1 from letters where booking = p_booking and not from_guest and body = trim(p_body) and created_at > now() - interval '10 minutes' and sent_at is not null) then raise exception 'You just sent them this.'; end if;
  if (select count(*) from letters where home = h and not from_guest and created_at > now() - interval '1 day') >= 40 then raise exception 'That is a lot of emails for one day. Please use your own email for now.'; end if;
  insert into letters (booking, home, body) values (p_booking, h, trim(p_body)) returning id into k;
  return k;
end $$;
-- Only our server calls this, since it then sends the email.
create function public.guest_write(p_key uuid, p_body text, p_team boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; t text := trim(coalesce(p_body, ''));
begin
  select * into b from bookings where guest_key = p_key and channel is null and not held and status not in ('blocked','expired','hold') for update;
  if b.id is null or b.checkout < cabo_now()::date - 30 then raise exception 'You can no longer write from this page.'; end if;
  if length(t) not between 2 and 2000 then raise exception 'Please write something first, up to 2,000 letters.'; end if;
  if (select count(*) from letters where booking = b.id and from_guest and created_at > now() - interval '1 day') >= 10 then raise exception 'That is a lot of messages for one day. Please try again tomorrow.'; end if;
  if not p_team and hides_contact(b) then t := no_contacts(t); end if;
  insert into letters (booking, home, body, from_guest, to_team, sent_at) values (b.id, b.home, t, true, p_team, now());
  return jsonb_build_object('id', b.id, 'body', t);
end $$;

-- The guest's page as before. While contact details wait, it has a place to write instead of the owners' email.
alter function public.guest_stay(uuid) rename to stay_terms;
create function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := stay_terms(p_key); b bookings; w boolean;
begin
  if r is null then return null; end if;
  select * into b from bookings where guest_key = p_key; w := hides_contact(b);
  return r || jsonb_build_object('email', case when w then '' else r->>'email' end, 'write', w and b.status not in ('hold','expired') and b.checkout >= cabo_now()::date, 'found', b.channel is null and not b.sent and coalesce((select (h.data->>'payOnline')::boolean from homes h where h.id = b.home), false),
    'said', coalesce((select jsonb_agg(jsonb_build_object('body', l.body, 'at', l.sent_at, 'team', l.to_team) order by l.created_at desc) from letters l where l.booking = b.id and l.from_guest), '[]'));
end $$;

-- 4. One plain rule for owners. What each person agreed to is kept word for word. test/around.test.js keeps lib/rules.ts the same as this.
create function public.owner_rule() returns text language sql immutable as $$ select 'When a guest finds your home on this site, we introduced them. For 12 months from their first request, that guest books your home through this site, and our 10% applies. After 12 months they are your guest, with no fee.

Guests you bring yourself are always free. So are stays from Airbnb, Vrbo and other booking sites.

Please do not ask a guest we introduced to pay you another way. If we get this wrong about someone you already knew, tell us and we will put it right.'::text $$;
create table public.owner_rules (person uuid not null references auth.users (id) on delete cascade, words text not null, at timestamptz not null default now(), primary key (person, words));
alter table public.owner_rules enable row level security;
revoke all on public.owner_rules from public, anon, authenticated;
create policy "my own yes" on public.owner_rules for select to authenticated using (person = auth.uid() or is_admin());
grant select on public.owner_rules to authenticated;
grant select on public.owner_rules to service_role;
create function public.agreed_rule() returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from owner_rules where person = auth.uid() and words = owner_rule()) $$;
create function public.agree_rule(p_words text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or assistant_client() is not null then raise exception 'Please sign in first.'; end if;
  if p_words is distinct from owner_rule() then raise exception 'These words have just changed. Refresh the page and read them again.'; end if;
  insert into owner_rules (person, words) values (auth.uid(), owner_rule()) on conflict do nothing;
end $$;
alter function public.send_application() rename to send_checked;
create function public.send_application() returns uuid
language plpgsql security definer set search_path = public as $$
declare k uuid := send_checked(); -- what else is missing is said first; refusing below undoes it
begin
  if not agreed_rule() then raise exception 'Please read and accept the rule about guests first.'; end if;
  return k;
end $$;

revoke execute on function public.whose_guest(), public.same_guest(public.bookings, public.bookings), public.found_here(public.bookings), public.hides_contact(public.bookings), public.guest_write(uuid, text, boolean), public.stay_terms(uuid), public.guest_stay(uuid),
  public.owner_rule(), public.agreed_rule(), public.agree_rule(text), public.send_checked(), public.send_application(), public.write_letter(uuid, text) from public, anon, authenticated;
grant execute on function public.hides_contact(public.bookings), public.no_contacts(text), public.agreed_rule(), public.agree_rule(text), public.send_application() to authenticated; -- the view asks the first two as the person reading it
grant execute on function public.guest_stay(uuid) to anon, authenticated, service_role;
grant execute on function public.guest_write(uuid, text, boolean), public.write_letter(uuid, text) to service_role;
