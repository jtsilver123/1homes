-- Direct bookings: dates held for one invited guest, links guests pass to friends, travel advisors, paying once approved, and advice an owner has already dealt with.

alter table public.bookings
  add held boolean not null default false, -- kept for one invited guest until hold_until; not a payment in progress
  add advisor jsonb not null default '{}', -- the travel advisor who booked it: name, agency
  add advisor_fee numeric(12,2) not null default 0 check (advisor_fee >= 0), -- fixed when booked; the owner pays it after the stay
  add advisor_paid date,
  add withdrawn boolean not null default false, -- the guest took their own request back
  add gift jsonb not null default '{}', -- a stay an owner gives someone: who from, and a note. Never priced, so it earns and costs nothing
  add constraint gifts_are_free check (gift = '{}' or (total = 0 and channel is null and length(gift->>'from') between 1 and 80 and length(coalesce(gift->>'note', '')) <= 600));
-- A guest who stayed can pass the home on to a friend. This says whose stay it came from.
alter table public.invites add from_stay uuid references public.bookings (id) on delete set null;

-- An owner can set the nightly rate for the exact dates on a personal link. Only that link gets it, and only for those dates.
alter table public.invites add rate numeric(10,2),
  add check (rate is null or (kind = 'guest' and checkin is not null and rate between 1 and 100000));
grant insert (rate) on public.invites to authenticated;

-- Must match quote() in lib/pricing.ts; test/db.test.js compares the two. `p_rate` is an owner's own rate for the nights; `p_set` means an owner chose these dates, so the minimum stay is already agreed.
drop function public.quote(uuid, date, date, int);
create function public.quote(p_home uuid, p_in date, p_out date, p_guests int, p_rate numeric default null, p_set boolean default false) returns numeric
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
  return round((room + (s->>'cleaningFee')::numeric) * (1 + (s->>'taxRate')::numeric), 2);
end $$;

-- Suggestions an owner took or put aside, so neither owner is asked again until then.
create table public.hushed (
  home uuid not null references public.homes (id) on delete cascade,
  key text not null check (length(key) between 1 and 120),
  until date not null,
  primary key (home, key)
);
alter table public.hushed enable row level security;
revoke all on public.hushed from anon, authenticated;
create policy "put advice aside" on public.hushed for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
grant select, insert, update, delete on public.hushed to authenticated;

-- Holds an invitation's dates for that guest alone, on every linked channel, until the days run out.
create function public.hold_for(p_key uuid, p_days int) returns void
language plpgsql security definer set search_path = public as $$
declare i invites;
begin
  select * into i from invites where key = p_key and kind = 'guest' and home in (select my_homes());
  if i.key is null then raise exception 'That invitation was not found.'; end if;
  if i.checkin is null or i.checkin < cabo_now()::date then raise exception 'Choose dates to hold.'; end if;
  if p_days is null or p_days not between 1 and 30 then raise exception 'Dates can be held for up to 30 days.'; end if;
  insert into bookings (home, status, checkin, checkout, name, hold_until, invite, held)
  values (i.home, 'hold', i.checkin, i.checkout, 'Held for ' || i.name, now() + make_interval(days => p_days), i.key, true);
exception when exclusion_violation then raise exception 'Those dates are already taken.';
end $$;

-- Before a stay takes its dates, clear holds that have run out and the one kept for this same guest.
create function public.clear_holds() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('hold','confirmed','blocked') then
    update bookings set status = 'expired' where home = new.home and id <> new.id and status = 'hold' and (hold_until < now() or (held and invite = new.invite));
  end if;
  return new;
end $$;
create trigger clear_holds before insert or update of status, checkin, checkout on public.bookings for each row execute function clear_holds();
-- An invited guest who opens the payment page and leaves keeps the dates the owner held for them.
create function public.keep_hold() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update bookings set status = 'hold' where id = (select id from bookings where held and invite = new.invite and status = 'expired' and hold_until > now() order by hold_until desc limit 1);
  return null;
exception when exclusion_violation then return null;
end $$;
create trigger keep_hold after update of status on public.bookings for each row when (old.status = 'hold' and new.status = 'expired' and not new.held and new.invite is not null) execute function keep_hold();
create function public.drop_hold() returns trigger
language plpgsql security definer set search_path = public as $$
begin update bookings set status = 'expired' where invite = old.key and held and status = 'hold'; return old; end $$;
create trigger drop_hold before delete on public.invites for each row execute function drop_hold();

-- As before, and dates held for an invited guest are open to that guest.
drop function public.request_stay(uuid, date, date, int, text, text, text, text);
drop function public.add_stay(uuid, text, date, date, int, text, text, text, text);
create function public.add_stay(p_home uuid, p_status text, p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text, p_message text, p_invite uuid default null)
returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b bookings; t numeric; i invites;
begin
  if not exists (select 1 from homes where id = p_home and status = 'live') then raise exception 'That home is not open for booking.'; end if;
  if (select (data->>'sample')::boolean from homes where id = p_home) then raise exception 'Booking opens soon. The rates here are not final yet.'; end if;
  select * into i from invites where key = p_invite and kind = 'guest' and home = p_home and checkin = p_in and checkout = p_out and created_at > now() - interval '180 days';
  t := quote(p_home, p_in, p_out, p_guests, i.rate, i.key is not null);
  if length(trim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'Please add your name.'; end if;
  if coalesce(p_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then raise exception 'Please add a valid email.'; end if;
  if length(coalesce(p_phone,'')) > 40 or length(coalesce(p_message,'')) > 2000 then raise exception 'That message is too long.'; end if;
  update bookings set status = 'expired' where status = 'hold' and hold_until < now();
  if exists (select 1 from bookings where home = p_home and (status in ('hold','confirmed','blocked') or (status = 'conflict' and channel is not null)) and stay && daterange(p_in, p_out) and not (held and invite is not distinct from p_invite)) then
    raise exception 'Those dates were just taken. Please choose others.';
  end if;
  if p_status = 'hold' then update bookings set status = 'expired' where home = p_home and held and status = 'hold' and invite = p_invite; end if;
  insert into bookings (home, status, checkin, checkout, guests, name, email, phone, message, total, hold_until)
  values (p_home, p_status, p_in, p_out, p_guests, trim(p_name), lower(trim(p_email)), coalesce(p_phone,''), coalesce(p_message,''), t,
    case when p_status = 'hold' then now() + interval '35 minutes' end)
  returning * into b;
  return b;
exception when exclusion_violation then
  raise exception 'Those dates were just taken. Please choose others.';
end $$;
create function public.request_stay(p_home uuid, p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text default '', p_message text default '', p_invite uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  -- A dropped connection makes people press twice. That is one request, not two.
  select * into b from bookings where home = p_home and status = 'request' and email = lower(trim(p_email)) and name = trim(p_name) and checkin = p_in and checkout = p_out and guests = p_guests and invite is not distinct from p_invite and created_at > now() - interval '10 minutes' limit 1;
  if b.id is not null then return jsonb_build_object('id', b.id, 'total', b.total, 'key', b.guest_key, 'again', true); end if;
  if (select count(*) from bookings where home = p_home and status = 'request' and created_at > now() - interval '1 day') >= 60
     or (select count(*) from bookings where status = 'request' and email = lower(trim(p_email)) and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many requests today. Please try again tomorrow.';
  end if;
  b := add_stay(p_home, 'request', p_in, p_out, p_guests, p_name, p_email, p_phone, p_message, p_invite);
  return jsonb_build_object('id', b.id, 'total', b.total, 'key', b.guest_key);
end $$;

-- Our server calls this when a travel advisor books for a client. The commission is the home's own rate, on the nights and not on cleaning or tax.
create function public.by_advisor(p_booking uuid, p_name text, p_agency text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if length(trim(coalesce(p_name, ''))) not between 1 and 120 or length(trim(coalesce(p_agency, ''))) not between 1 and 120 then raise exception 'Please add your name and agency.'; end if;
  update bookings b set advisor = jsonb_build_object('name', trim(p_name), 'agency', trim(p_agency)),
    advisor_fee = greatest(0, round((b.total / (1 + (h.data->>'taxRate')::numeric) - (h.data->>'cleaningFee')::numeric) * least(50, coalesce((h.data->>'advisorPct')::numeric, 0)) / 100, 2))
  from homes h where b.id = p_booking and h.id = b.home and b.channel is null;
end $$;

-- `p_look` is the sender checking their own page, which does not count as opened.
drop function public.open_invite(uuid);
create function public.open_invite(p_key uuid, p_look boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i invites; h homes;
begin
  update invites set opened_at = case when p_look then opened_at else coalesce(opened_at, now()) end where key = p_key and created_at > now() - interval '180 days' returning * into i;
  if i.key is null then return null; end if;
  select * into h from homes where id = i.home;
  if i.kind = 'guest' and h.status <> 'live' then return null; end if;
  return jsonb_build_object('kind', i.kind, 'sender', i.sender, 'name', i.name, 'note', i.note, 'checkin', i.checkin, 'checkout', i.checkout, 'rate', i.rate, 'slug', h.slug,
    'held', (select (hold_until at time zone 'America/Mazatlan')::date from bookings where invite = i.key and held and status = 'hold' and hold_until > now() limit 1),
    'home', case when h.status = 'live' then jsonb_build_object('name', h.data->'home'->>'name', 'photo', h.data->'home'->'photos'->0->>'src') end);
end $$;

-- The guest's page also says whether the stay is a gift, whether they can pay by card, whether the same week next year is open, and whether they can pass the home on.
-- Stays an advisor booked are left to the advisor, so neither offer is made there.
create or replace function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings; h homes; d date := cabo_now()::date; sure boolean; ours boolean; locked boolean; again boolean;
begin
  select * into b from bookings where guest_key = p_key and status <> 'blocked' and not held;
  if b.id is null then return null; end if;
  select * into h from homes where id = b.home; sure := b.status = 'confirmed';
  -- How to get in stays hidden until a stay booked here is paid for. Other sites take the payment themselves.
  locked := sure and b.channel is null and b.total > b.paid and exists (select 1 from guides g where g.home = b.home and g.entry <> '');
  ours := sure and b.channel is null and b.advisor = '{}' and h.status = 'live' and d >= b.checkin;
  again := ours and b.gift = '{}' and d >= b.checkout
    and not exists (select 1 from bookings x where x.home = b.home and (x.status in ('confirmed','blocked') or (x.status = 'conflict' and x.channel is not null) or (x.status = 'hold' and x.hold_until > now())) and x.stay && daterange(b.checkin + 364, b.checkout + 364));
  -- Offer it only if it could be booked: next year's minimum stay may be longer.
  if again then begin perform quote(b.home, b.checkin + 364, b.checkout + 364, coalesce(b.guests, 1), null, false); exception when raise_exception then again := false; end; end if;
  return jsonb_build_object('status', case when b.status = 'hold' and b.hold_until < now() then 'expired' else b.status end, 'checkin', b.checkin, 'checkout', b.checkout, 'guests', b.guests, 'today', d,
    'name', case when sure and b.uid is null and b.advisor = '{}' then split_part(trim(b.name), ' ', 1) else '' end,
    'direct', b.channel is null, 'total', case when b.channel is null and b.gift = '{}' then b.total end, 'paid', case when b.channel is null and b.gift = '{}' then b.paid end, 'gift', nullif(b.gift, '{}'),
    'taxed', coalesce((h.data->>'taxRate')::numeric, 0) > 0, 'withdrawn', b.withdrawn,
    'payable', (b.status = 'hold' and b.hold_until > now() and b.paid = 0) or sure and b.channel is null and b.card_paid = 0 and b.total > b.paid and b.checkout >= d and coalesce((h.data->>'payOnline')::boolean, false) and not coalesce((h.data->>'sample')::boolean, true),
    'trip', case when sure then b.trip else '{}'::jsonb end,
    'slug', case when h.status = 'live' then h.slug end, 'home', h.data->'home', 'email', h.data->>'contactEmail', 'cancellation', h.data->>'cancellation',
    'opens', b.checkin - 7,
    'share', ours,
    'again', case when again then jsonb_build_object('in', b.checkin + 364, 'out', b.checkout + 364) end,
    'locked', locked,
    'guide', case when sure and d between b.checkin - 7 and b.checkout then (select to_jsonb(g) - 'home' || case when locked then '{"entry": ""}'::jsonb else '{}'::jsonb end from guides g where g.home = b.home) end);
end $$;
create function public.guest_withdraw(p_key uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update bookings set status = 'cancelled', withdrawn = true where guest_key = p_key and status = 'request';
  if not found then raise exception 'This request has already been answered. Write to the owners to change it.'; end if;
end $$;
-- A friend's link from a guest who stayed. It opens a page and grants nothing; the only words on it are two names.
create function public.pass_on(p_key uuid, p_sender text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b bookings; k uuid;
begin
  select * into b from bookings where guest_key = p_key and status = 'confirmed' and channel is null and advisor = '{}' and checkin <= cabo_now()::date for update;
  if b.id is null then raise exception 'This can be shared once you have arrived.'; end if;
  if length(trim(coalesce(p_sender, ''))) not between 1 and 80 or length(trim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'Please add both names.'; end if;
  if (select count(*) from invites where from_stay = b.id) >= 5 then raise exception 'You have made five of these. Write to the owners for more.'; end if;
  insert into invites (kind, home, sender, name, from_stay) values ('guest', b.home, trim(p_sender), trim(p_name), b.id) returning key into k;
  return k;
end $$;

-- As before, and a stay the owners already approved can be paid later. Safe to call twice for one payment.
create or replace function public.confirm_payment(p_id uuid, p_session text, p_amount numeric) returns text
language plpgsql security definer set search_path = public as $$
declare st text; had numeric;
begin
  select status, card_paid into st, had from bookings where id = p_id for update;
  if st is null then return null; end if;
  -- Each payment counts once, however often Stripe tells us about it.
  insert into payments (session, booking, amount) values (p_session, p_id, p_amount) on conflict do nothing;
  if not found then return st; end if;
  if st in ('confirmed','conflict') then
    update bookings set paid = paid + p_amount, card_paid = card_paid + p_amount, stripe_session = p_session where id = p_id;
    return case when had > 0 then 'twice' else st end;
  end if;
  begin
    -- Paid after it was cancelled or declined: the owners must refund it, so it is not confirmed behind their backs.
    if st in ('cancelled','declined') then raise exclusion_violation; end if;
    update bookings set status = 'confirmed', paid = p_amount, card_paid = p_amount, stripe_session = p_session, hold_until = null where id = p_id;
    return 'confirmed';
  exception when exclusion_violation then
    update bookings set status = 'conflict', paid = p_amount, card_paid = p_amount, stripe_session = p_session, hold_until = null where id = p_id;
    return 'conflict';
  end;
end $$;

-- Paying online, before or after approval, stays ours to switch on.
create or replace function public.guard_home() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if is_us() or current_setting('app.new_main', true) = 'on' then return new; end if;
  if jsonb_typeof(new.data->'seasons') is distinct from 'array' or jsonb_typeof(new.data->'baseRate') is distinct from 'number' or (new.data->>'baseRate')::numeric <= 0 then
    raise exception 'Please add a rate of $1 or more.';
  end if;
  if (new.created_at, new.id, new.slug, new.status, new.direct_pct, new.channel_pct, new.stripe_account, new.payouts_on, new.data->'instantBook', new.data->'payOnline')
     is distinct from (old.created_at, old.id, old.slug, old.status, old.direct_pct, old.channel_pct, old.stripe_account, old.payouts_on, old.data->'instantBook', old.data->'payOnline') then
    raise exception 'Only our team can change that.';
  end if;
  return new;
end $$;

revoke execute on function public.quote(uuid, date, date, int, numeric, boolean), public.hold_for(uuid, int), public.keep_hold(), public.clear_holds(), public.drop_hold(), public.by_advisor(uuid, text, text), public.guest_withdraw(uuid), public.pass_on(uuid, text, text),
  public.add_stay(uuid, text, date, date, int, text, text, text, text, uuid), public.request_stay(uuid, date, date, int, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.hold_for(uuid, int) to authenticated;
grant execute on function public.guest_withdraw(uuid), public.pass_on(uuid, text, text) to anon, authenticated;
grant execute on function public.by_advisor(uuid, text, text), public.add_stay(uuid, text, date, date, int, text, text, text, text, uuid), public.request_stay(uuid, date, date, int, text, text, text, text, uuid) to service_role;
