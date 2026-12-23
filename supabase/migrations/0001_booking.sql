-- Direct booking: settings, bookings, owner access.
-- The database, not the page, sets prices and prevents double bookings.

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  status text not null check (status in ('request','hold','confirmed','blocked','declined','cancelled','expired','conflict')),
  checkin date not null,
  checkout date not null,
  stay daterange generated always as (daterange(checkin, checkout)) stored,
  guests int,
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  message text not null default '',
  notes text not null default '',
  total numeric(12,2) not null default 0,
  paid numeric(12,2) not null default 0,
  stripe_session text unique,
  hold_until timestamptz,
  created_at timestamptz not null default now(),
  check (checkout > checkin),
  -- Two stays that hold the home can never overlap. Same-day turnover is fine.
  constraint no_double_booking exclude using gist (stay with &&) where (status in ('hold','confirmed','blocked'))
);
create index on public.bookings (checkin);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from admins where user_id = auth.uid()) $$;

alter table public.admins enable row level security;
alter table public.settings enable row level security;
alter table public.bookings enable row level security;
create policy "owners manage settings" on public.settings for all to authenticated using (is_admin()) with check (is_admin());
create policy "owners manage bookings" on public.bookings for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.settings, public.bookings to authenticated, service_role;

-- Must match quote() in public/pricing.js; test/db.test.js compares the two.
create function public.quote(p_in date, p_out date, p_guests int) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  s jsonb; d date; m text; se jsonb; min_n int; room numeric := 0; n int := p_out - p_in;
  today date := (now() at time zone 'America/Mazatlan')::date;
begin
  select data into s from settings where id = 1;
  if p_in is null or p_out is null or n < 1 then raise exception 'Departure must be after arrival.'; end if;
  if p_in < today then raise exception 'Arrival is in the past.'; end if;
  if p_out - today > (s->>'maxAdvanceDays')::int then raise exception 'Those dates are too far ahead to book online.'; end if;
  if p_guests is null or p_guests < 1 or p_guests > (s->>'maxGuests')::int then raise exception 'The home sleeps up to %.', s->>'maxGuests'; end if;
  min_n := (s->>'minNights')::int;
  for i in 0 .. n - 1 loop
    d := p_in + i; m := to_char(d, 'MM-DD');
    select e into se from jsonb_array_elements(s->'seasons') with ordinality t(e, o)
      where case when e->>'from' <= e->>'to' then m between e->>'from' and e->>'to'
                 else m >= e->>'from' or m <= e->>'to' end
      order by o limit 1;
    room := room + coalesce((se->>'rate')::numeric, (s->>'baseRate')::numeric);
    min_n := greatest(min_n, coalesce((se->>'minNights')::int, 0));
  end loop;
  if n < min_n then raise exception 'These dates have a %-night minimum.', min_n; end if;
  return round((room + (s->>'cleaningFee')::numeric) * (1 + (s->>'taxRate')::numeric), 2);
end $$;

-- What any visitor may see: settings and taken dates. No guest details.
create function public.get_site() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'settings', (select data from settings where id = 1),
    'blocks', coalesce((select jsonb_agg(jsonb_build_object('start', checkin, 'end', checkout) order by checkin) from bookings
      where checkout >= current_date - 1 and (status in ('confirmed','blocked') or (status = 'hold' and hold_until > now()))), '[]'))
$$;

create function public.add_stay(p_status text, p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text, p_message text)
returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b bookings; t numeric := quote(p_in, p_out, p_guests);
begin
  if length(trim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'Please add your name.'; end if;
  if coalesce(p_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then raise exception 'Please add a valid email.'; end if;
  if length(coalesce(p_phone,'')) > 40 or length(coalesce(p_message,'')) > 2000 then raise exception 'That message is too long.'; end if;
  update bookings set status = 'expired' where status = 'hold' and hold_until < now();
  if exists (select 1 from bookings where status in ('hold','confirmed','blocked') and stay && daterange(p_in, p_out)) then
    raise exception 'Those dates were just taken. Please choose others.';
  end if;
  insert into bookings (status, checkin, checkout, guests, name, email, phone, message, total, hold_until)
  values (p_status, p_in, p_out, p_guests, trim(p_name), lower(trim(p_email)), coalesce(p_phone,''), coalesce(p_message,''), t,
    case when p_status = 'hold' then now() + interval '35 minutes' end)
  returning * into b;
  return b;
exception when exclusion_violation then
  raise exception 'Those dates were just taken. Please choose others.';
end $$;

create function public.request_stay(p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text default '', p_message text default '')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if (select count(*) from bookings where status = 'request' and created_at > now() - interval '1 day') >= 60
     or (select count(*) from bookings where status = 'request' and email = lower(trim(p_email)) and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many requests today. Please try again tomorrow.';
  end if;
  b := add_stay('request', p_in, p_out, p_guests, p_name, p_email, p_phone, p_message);
  return jsonb_build_object('id', b.id, 'total', b.total);
end $$;

-- Called by the Stripe webhook. Safe to call twice.
create function public.confirm_payment(p_id uuid, p_session text, p_amount numeric) returns text
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from bookings where id = p_id for update;
  if st is null or st in ('confirmed','conflict') then return st; end if;
  begin
    update bookings set status = 'confirmed', paid = p_amount, stripe_session = p_session, hold_until = null where id = p_id;
    return 'confirmed';
  exception when exclusion_violation then
    -- Paid after the hold lapsed and someone else took the dates: the owner must refund or move them.
    update bookings set status = 'conflict', paid = p_amount, stripe_session = p_session, hold_until = null where id = p_id;
    return 'conflict';
  end;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.get_site() to anon, authenticated;
grant execute on function public.request_stay(date, date, int, text, text, text, text) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.add_stay(text, date, date, int, text, text, text, text), public.confirm_payment(uuid, text, numeric) to service_role;

-- Sample numbers. Change them in the admin under Rates.
insert into public.settings (data) values ('{
  "baseRate": 1450, "cleaningFee": 350, "taxRate": 0, "minNights": 4, "maxGuests": 7, "maxAdvanceDays": 540,
  "seasons": [
    {"name": "Festive", "from": "12-20", "to": "01-04", "rate": 3200, "minNights": 7},
    {"name": "High season", "from": "01-05", "to": "04-30", "rate": 1950, "minNights": 4}
  ],
  "cancellation": "Full refund up to 60 days before arrival, half up to 30 days, none after that.",
  "contactEmail": "", "instantBook": false, "sample": true
}');
