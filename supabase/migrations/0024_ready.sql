-- Emails before a guest arrives and leaves, a rental agreement they sign, and a card kept for damage.

-- 1. Emails. Written once by an owner, and off until they turn them on. Only for guests who booked direct.
create table public.mails (
  home uuid not null references public.homes (id) on delete cascade,
  kind text not null check (kind in ('arrival', 'leaving')),
  body text not null check (length(trim(body)) between 1 and 3000),
  live boolean not null default false,
  primary key (home, kind)
);
alter table public.mails enable row level security;
revoke all on public.mails from public, anon, authenticated;
create policy "emails of my homes" on public.mails for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
grant select, insert, update on public.mails to authenticated;
grant all on public.mails to service_role;
-- One of each for a stay, ever.
create table public.mailed (
  booking uuid not null references public.bookings (id) on delete cascade,
  kind text not null,
  at timestamptz not null default now(),
  primary key (booking, kind)
);
alter table public.mailed enable row level security;
revoke all on public.mailed from public, anon, authenticated;
create policy "emails sent to my guests" on public.mailed for select to authenticated using (exists (select 1 from bookings b where b.id = booking and b.home in (select my_homes())));
grant select on public.mailed to authenticated;
grant all on public.mailed to service_role;
-- What is due now, marked as sent in the same step so two runs never send it twice. A missed day is caught up, and nobody hears after the moment has passed.
create function public.take_mails() returns table (booking uuid, kind text, body text)
language plpgsql security definer set search_path = public as $$
declare d date := cabo_now()::date;
begin
  return query
  with due as (
    select b.id, m.kind k, m.body t from bookings b join mails m on m.home = b.home and m.live
    where b.status = 'confirmed' and b.channel is null and b.uid is null and b.email <> ''
      and case m.kind when 'arrival' then b.checkin between d + 1 and d + 7 else b.checkout = d + 1 and b.checkin < d end
    order by b.checkin limit 50
  ), kept as (insert into mailed (booking, kind) select id, k from due on conflict do nothing returning mailed.booking b, mailed.kind k)
  select kept.b, kept.k, due.t from kept join due on due.id = kept.b and due.k = kept.k;
end $$;
-- It did not go, so the next run tries again.
create function public.mail_failed(p_booking uuid, p_kind text) returns void
language sql security definer set search_path = public as $$ delete from mailed where booking = p_booking and kind = p_kind $$;

-- 2. What a guest agrees to is fixed when they book: turning either on later never surprises someone already booked.
alter table public.bookings add needs_sign boolean not null default false, add deposit numeric(10,2) not null default 0 check (deposit between 0 and 25000);
create function public.set_terms() returns trigger language plpgsql security definer set search_path = public as $$
declare s jsonb;
begin
  if tg_op = 'UPDATE' then new.needs_sign := old.needs_sign; new.deposit := old.deposit; return new; end if;
  select data into s from homes where id = new.home;
  if new.channel is null and new.status <> 'blocked' and not new.held and new.checkout > cabo_now()::date then
    new.needs_sign := coalesce((s->'agreement'->>'live')::boolean, false);
    new.deposit := case when coalesce(new.gift, '{}') = '{}' then coalesce((s->>'deposit')::numeric, 0) else 0 end;
  else new.needs_sign := false; new.deposit := 0; end if;
  return new;
end $$;
create trigger set_terms before insert or update of needs_sign, deposit on public.bookings for each row execute function set_terms();
create function public.guard_terms() returns trigger language plpgsql security definer set search_path = public as $$
declare a jsonb := new.data->'agreement'; d jsonb := new.data->'deposit';
begin
  if d is not null and (jsonb_typeof(d) <> 'number' or d::numeric not between 0 and 25000) then raise exception 'A damage deposit can be up to $25,000.'; end if;
  if a is not null then
    if jsonb_typeof(a) <> 'object' or jsonb_typeof(a->'text') is distinct from 'string' or jsonb_typeof(a->'live') is distinct from 'boolean' or length(a->>'text') > 30000 then raise exception 'That agreement could not be saved. It may be too long.'; end if;
    if (a->>'live')::boolean and (length(trim(a->>'text')) < 200 or a->>'text' ~ '[\[\]]') then raise exception 'Finish the agreement first. Every part in [brackets] needs your own words.'; end if;
  end if;
  return new;
end $$;
create trigger guard_terms before insert or update of data on public.homes for each row execute function guard_terms();

-- The words exactly as they were signed. Nobody can change or remove them.
create table public.signed (
  booking uuid primary key references public.bookings (id) on delete cascade,
  home uuid not null references public.homes (id) on delete cascade,
  name text not null, words text not null, at timestamptz not null default now()
);
alter table public.signed enable row level security;
revoke all on public.signed from public, anon, authenticated;
create policy "signed for my homes" on public.signed for select to authenticated using (home in (select my_homes()));
grant select on public.signed to authenticated;
grant select on public.signed to service_role;
create function public.sign_stay(p_key uuid, p_name text, p_words text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; t text;
begin
  select * into b from bookings where guest_key = p_key and status = 'confirmed' and needs_sign and not held for update;
  if b.id is null or b.checkout < cabo_now()::date then raise exception 'There is nothing to sign here.'; end if;
  if exists (select 1 from signed where booking = b.id) then raise exception 'This is already signed. Refresh the page to see it.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 3 and 120 or trim(p_name) !~ '\S\s+\S' then raise exception 'Please type your full name.'; end if;
  select data->'agreement'->>'text' into t from homes where id = b.home;
  if p_words is distinct from t then raise exception 'The owners have just changed the agreement. Refresh the page and read it again.'; end if;
  insert into signed (booking, home, name, words) values (b.id, b.home, trim(p_name), t);
end $$;

-- 3. The card kept for damage. Nothing is charged unless an owner asks, we look at it, and one of us agrees.
create table public.deposits (
  booking uuid primary key references public.bookings (id) on delete cascade,
  home uuid not null references public.homes (id) on delete cascade,
  customer text not null default '', method text not null default '', -- Stripe's names for the guest and the card. We never see a card number.
  saved_at timestamptz not null default now(), dropped_at timestamptz,
  asked numeric(10,2), why text not null default '', asked_at timestamptz,
  taken numeric(10,2), answer text not null default '', answered_at timestamptz, payment text unique
);
alter table public.deposits enable row level security;
revoke all on public.deposits from public, anon, authenticated;
create policy "deposits of my homes" on public.deposits for select to authenticated using (home in (select my_homes()));
grant select (booking, home, saved_at, dropped_at, asked, why, asked_at, taken, answer, answered_at) on public.deposits to authenticated;
grant all on public.deposits to service_role;
create function public.save_card(p_booking uuid, p_customer text, p_method text) returns void
language sql security definer set search_path = public as $$
  insert into deposits (booking, home, customer, method) select id, home, p_customer, p_method from bookings where id = p_booking and deposit > 0 and not sent and channel is null
  on conflict (booking) do update set customer = excluded.customer, method = excluded.method, saved_at = now(), dropped_at = null where deposits.answered_at is null
$$;
create function public.ask_deposit(p_booking uuid, p_amount numeric, p_why text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; d date := cabo_now()::date;
begin
  select * into b from bookings where id = p_booking and home in (select my_homes()) for update;
  if b.id is null then raise exception 'That stay was not found.'; end if;
  if b.status <> 'confirmed' or not exists (select 1 from deposits where booking = b.id and method <> '' and dropped_at is null) then raise exception 'No card is kept for this stay.'; end if;
  if greatest(b.real_in, b.checkin) > d then raise exception 'You can ask once the guest has arrived.'; end if;
  if b.checkout + 14 < d then raise exception 'This can be asked up to 14 days after the guest leaves.'; end if;
  if p_amount is null or p_amount < 1 or p_amount > b.deposit then raise exception 'Please ask for an amount up to the damage deposit.'; end if;
  if length(trim(coalesce(p_why, ''))) not between 10 and 1000 then raise exception 'Please say what was damaged and what it costs to put right. The guest reads this.'; end if;
  update deposits set asked = round(p_amount, 2), why = trim(p_why), asked_at = now() where booking = b.id and asked_at is null;
  if not found then raise exception 'You have already asked about this stay.'; end if;
end $$;
-- Ours alone. An amount of 0 says no.
create function public.close_deposit(p_booking uuid, p_taken numeric, p_answer text, p_payment text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_taken > 0 and p_payment is null then raise exception 'A charge needs its payment.'; end if;
  if length(trim(coalesce(p_answer, ''))) not between 3 and 1000 then raise exception 'Please say why. The guest and the owner read this.'; end if;
  update deposits set taken = round(p_taken, 2), answer = trim(p_answer), answered_at = now(), payment = p_payment where booking = p_booking and asked_at is not null and answered_at is null and p_taken <= asked;
  if not found then raise exception 'This was already answered.'; end if;
end $$;
-- Cards no longer needed: two weeks after the guest leaves with nothing asked, once an ask is answered, or when the stay is called off.
create function public.cards_done() returns table (booking uuid, method text)
language sql stable security definer set search_path = public as $$
  select x.booking, x.method from deposits x join bookings b on b.id = x.booking
  where x.method <> '' and (x.answered_at is not null or (x.asked_at is null and (b.checkout + 14 < cabo_now()::date or b.status in ('cancelled', 'declined', 'expired')))) limit 50
$$;
create function public.card_gone(p_booking uuid) returns void
language sql security definer set search_path = public as $$ update deposits set method = '', customer = '', dropped_at = now() where booking = p_booking $$;

-- The guest's page as before, with what is left to sign and the deposit. Paying and how to get in wait until the agreement is signed.
alter function public.guest_stay(uuid) rename to stay_page;
create function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := stay_page(p_key); b bookings; h homes; s signed; x deposits; sure boolean; unsigned boolean; card boolean; wait boolean;
begin
  if r is null then return null; end if;
  select * into b from bookings where guest_key = p_key; select * into h from homes where id = b.home;
  select * into s from signed where booking = b.id; select * into x from deposits where booking = b.id;
  sure := b.status = 'confirmed' and b.checkout >= cabo_now()::date;
  unsigned := sure and b.needs_sign and s.booking is null;
  card := sure and b.deposit > 0 and not b.sent and x.booking is null and coalesce((h.data->>'payOnline')::boolean, false) and not coalesce((h.data->>'sample')::boolean, true);
  wait := (unsigned or card) and exists (select 1 from guides g where g.home = b.home and g.entry <> '');
  r := r || jsonb_build_object(
    'agreement', case when s.booking is not null then jsonb_build_object('text', s.words, 'name', s.name, 'at', s.at) when unsigned then jsonb_build_object('text', h.data->'agreement'->>'text', 'name', '', 'at', null) end,
    'deposit', case when b.deposit > 0 then jsonb_build_object('amount', b.deposit, 'card', case when b.sent then 'owner' when x.dropped_at is not null then 'gone' when x.booking is not null then 'saved' when card then 'needed' else 'owner' end,
      'asked', x.asked, 'why', coalesce(x.why, ''), 'taken', x.taken, 'answer', coalesce(x.answer, '')) end,
    'payable', (r->>'payable')::boolean and not unsigned, 'pay', case when unsigned then '' else r->>'pay' end, 'locked', (r->>'locked')::boolean or wait);
  if wait and jsonb_typeof(r->'guide') = 'object' then r := jsonb_set(r, '{guide,entry}', '""'); end if;
  return r;
end $$;

revoke execute on function public.stay_page(uuid), public.guest_stay(uuid), public.take_mails(), public.mail_failed(uuid, text), public.set_terms(), public.guard_terms(), public.sign_stay(uuid, text, text),
  public.save_card(uuid, text, text), public.ask_deposit(uuid, numeric, text), public.close_deposit(uuid, numeric, text, text), public.cards_done(), public.card_gone(uuid) from public, anon, authenticated;
grant execute on function public.guest_stay(uuid), public.sign_stay(uuid, text, text) to anon, authenticated, service_role;
grant execute on function public.ask_deposit(uuid, numeric, text) to authenticated;
grant execute on function public.take_mails(), public.mail_failed(uuid, text), public.save_card(uuid, text, text), public.close_deposit(uuid, numeric, text, text), public.cards_done(), public.card_gone(uuid) to service_role;
