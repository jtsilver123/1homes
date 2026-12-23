-- Many homes. Superadmins (the admins table) run everything; an owner sees only the homes their email is listed on.
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create table public.homes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  status text not null default 'draft' check (status in ('draft','live','paused')), -- guests see live homes only
  data jsonb not null,                                            -- rates, terms and the details guests read. All public once live.
  direct_pct numeric(5,2) not null default 0 check (direct_pct between 0 and 100),   -- our fee on stays booked here
  channel_pct numeric(5,2) not null default 0 check (channel_pct between 0 and 100), -- our fee on stays from other platforms
  stripe_account text,
  payouts_on boolean not null default false,                      -- Stripe says this owner's bank can be paid
  created_at timestamptz not null default now()
);

-- Who runs a home, by sign-in email, so an owner can be added before their first sign-in.
create table public.owners (
  home uuid not null references public.homes (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  created_at timestamptz not null default now(),
  primary key (home, email)
);

-- The homes the signed-in person may run. Only a confirmed email counts, or anyone could claim an owner's address.
create function public.my_homes() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if is_admin() then return query select id from homes;
  else return query select o.home from owners o join auth.users u on lower(u.email) = o.email where u.id = auth.uid() and u.email_confirmed_at is not null;
  end if;
end $$;
-- Our server and superadmins. auth.uid() is empty for the service role; the access rules keep out everyone else without one.
create function public.is_us() returns boolean
language sql stable security definer set search_path = public as $$ select auth.uid() is null or is_admin() $$;

insert into public.homes (slug, status, data)
select 'medano-residence', 'live', jsonb_build_object('home', '{ "property": "one", "name": "Médano Residence", "area": "Médano Beach, Cabo San Lucas", "headline": "A private home, with pools and the beach downstairs", "tagline": "A three-bedroom condo above Médano Beach, facing Land’s End across the bay.", "intro": "Three bedrooms, a full kitchen and a covered terrace, finished in wood, local stone and hand-applied stucco. It is a private condo in a larger building with shared pools. Médano is the main swimming beach in Cabo San Lucas. The marina is next door. You book with the people who own the home.", "bedrooms": 3, "bedCount": 4, "bathrooms": 3.5, "sqft": 3473, "beds": "Two king rooms and a third with two doubles.", "inside": "A plunge pool on the terrace, full kitchen, washer and dryer, WiFi, TVs, Bluetooth speaker and Nespresso machine.", "building": "A private condo in a larger building.", "amenities": "There is also a food truck by the beach.", "placeTitle": "Médano Beach, on foot", "placeText": "Most beaches here are too rough for swimming. Médano Beach is on the calmer bay. Walk to dinner, or take a water taxi out to the arch.", "nearby": "The marina, for fishing charters, whale trips and boats to Land’s End.", "gettingHere": "Los Cabos International (SJD) is about 45 minutes by road.", "arrival": "Check in from 3 pm. Check out by noon.", "rules": "No pets; service animals are welcome. The home is smoke-free.", "photos": [ { "id": "hero", "name": "Living room", "text": "The glass folds back and the room becomes part of the terrace.", "src": "/home/hero.webp" }, { "id": "living", "name": "The sofa", "text": "A wraparound sofa, facing the arch.", "src": "/home/living.webp" }, { "id": "dining", "name": "Dining table", "text": "A long table under clay lamps, for the fish you caught that morning.", "src": "/home/dining.webp" }, { "id": "kitchen", "name": "Kitchen", "text": "A full kitchen with a stone island to gather around.", "src": "/home/kitchen.webp" }, { "id": "terrace", "name": "Terrace", "text": "Covered for the middle of the day, open to the breeze, with deep sofas and the water in front of you.", "src": "/home/terrace.webp" }, { "id": "pool", "name": "Plunge pool", "text": "A private plunge pool, with the bay behind it. Good before breakfast and better after the beach.", "src": "/home/pool.webp" }, { "id": "primary", "name": "King bedroom, bay view", "text": "A king bed, cotton sheets and Land’s End in the window. Wake up and check the water from bed.", "src": "/home/primary.webp" }, { "id": "king2", "name": "King bedroom, marina view", "text": "A second king room, with a balcony that looks over the marina.", "src": "/home/king2.webp" }, { "id": "twin", "name": "Third bedroom", "text": "Two double beds, for kids or for friends.", "src": "/home/twin.webp" }, { "id": "bath", "name": "Bathroom with a tub", "text": "A deep soaking tub between glass showers, with a sink on each side.", "src": "/home/bath.webp" }, { "id": "bath2", "name": "Bathroom with a shower", "text": "A rain shower, a long stone sink and robes to come back to.", "src": "/home/bath2.webp" } ] }'::jsonb) || (data - 'home') from public.settings where id = 1;
drop table public.settings cascade;

alter table public.bookings add home uuid references public.homes (id) on delete restrict,
  add our_pct numeric(5,2) not null default 0 check (our_pct between 0 and 100), -- our fee when this stay was booked
  add refunded_at timestamptz,                                                     -- we sent a cancelled stay's card payment back; only we can say so
  add card_paid numeric(12,2) not null default 0,                                 -- what Stripe collected; owners cannot edit it
  add guest_key uuid not null unique default gen_random_uuid();                   -- opens the guest's own page, so it is only for that guest
alter table public.channels add home uuid references public.homes (id) on delete cascade;
alter table public.tasks add home uuid references public.homes (id) on delete cascade;
update public.bookings set home = (select id from public.homes), card_paid = case when stripe_session is null then 0 else paid end;
update public.channels set home = (select id from public.homes);
update public.tasks set home = (select id from public.homes);
alter table public.bookings alter home set not null, drop constraint no_double_booking,
  add constraint no_double_booking exclude using gist (home extensions.gist_uuid_ops with =, stay with &&) where (status in ('hold','confirmed','blocked'));
alter table public.channels alter home set not null, drop constraint channels_name_key, add unique (home, name);
alter table public.tasks alter home set not null;
create index on public.bookings (home, checkin);
-- Luxury homes only, so the budget and long-stay sites go unless someone already uses them.
delete from public.channels c where name in ('Craigslist', 'Houfy', 'Furnished Finder') and not live and import_url = '' and listing_url = ''
  and not exists (select 1 from public.bookings b where b.channel = c.id);
create index on public.tasks (home);

-- One payout per stay, written by our server only.
create table public.payouts (
  booking uuid primary key references public.bookings (id) on delete restrict,
  home uuid not null references public.homes (id) on delete restrict,
  gross numeric(12,2) not null,    -- the guest paid, less refunds
  card_fee numeric(12,2) not null, -- Stripe's charge
  our_fee numeric(12,2) not null,
  net numeric(12,2) not null check (net > 0 and net = gross - card_fee - our_fee),
  transfer text not null,
  created_at timestamptz not null default now()
);

-- What owners may not change, even by calling the database directly.
create function public.guard_home() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if is_us() then return new; end if;
  if (new.id, new.slug, new.status, new.direct_pct, new.channel_pct, new.stripe_account, new.payouts_on, new.data->'instantBook')
     is distinct from (old.id, old.slug, old.status, old.direct_pct, old.channel_pct, old.stripe_account, old.payouts_on, old.data->'instantBook') then
    raise exception 'Only our team can change that.';
  end if;
  return new;
end $$;
create trigger guard_home before update on public.homes for each row execute function guard_home();

create function public.guard_booking() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.channel is not null and not exists (select 1 from channels c where c.id = new.channel and c.home = new.home) then raise exception 'That channel belongs to another home.'; end if;
  if tg_op = 'INSERT' then
    select case when new.channel is null then direct_pct else channel_pct end into new.our_pct from homes where id = new.home;
    if not is_us() then new.card_paid := 0; new.stripe_session := null; new.refunded_at := null; end if;
    return new;
  end if;
  if new.home <> old.home then raise exception 'A stay cannot move to another home.'; end if;
  if old.status = 'cancelled' and new.status = 'confirmed' and coalesce((to_jsonb(old)->>'withdrawn')::boolean, false) then raise exception 'The guest took this request back.'; end if;
  if not is_us() then new.card_paid := old.card_paid; new.stripe_session := old.stripe_session; new.refunded_at := old.refunded_at; new.our_pct := old.our_pct; end if;
  if new.channel is distinct from old.channel then
    if old.card_paid > 0 then raise exception 'This stay was paid here, so its source cannot change.'; end if;
    select case when new.channel is null then direct_pct else channel_pct end into new.our_pct from homes where id = new.home;
  end if;
  return new;
end $$;
create trigger guard_booking before insert or update on public.bookings for each row execute function guard_booking();

-- Access rules
alter table public.homes enable row level security;
alter table public.owners enable row level security;
alter table public.payouts enable row level security;
revoke all on public.homes, public.owners, public.payouts from anon, authenticated;
drop policy "owners manage bookings" on public.bookings;
drop policy "owners manage channels" on public.channels;
drop policy "owners manage tasks" on public.tasks;
drop policy "owners tick tasks" on public.task_done;
create policy "see my homes" on public.homes for select to authenticated using (id in (select my_homes()));
create policy "edit my homes" on public.homes for update to authenticated using (id in (select my_homes())) with check (id in (select my_homes()));
create policy "see my co-owners" on public.owners for select to authenticated using (home in (select my_homes()));
create policy "superadmins manage owners" on public.owners for all to authenticated using (is_admin()) with check (is_admin());
create policy "run my bookings" on public.bookings for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
create policy "run my channels" on public.channels for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
create policy "run my tasks" on public.tasks for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
create policy "tick my tasks" on public.task_done for all to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking and b.home in (select my_homes())))
  with check (exists (select 1 from public.bookings b join public.tasks t on t.home = b.home where b.id = booking and t.id = task and b.home in (select my_homes())));
create policy "see my payouts" on public.payouts for select to authenticated using (home in (select my_homes()));
grant select, update on public.homes to authenticated;
grant select, insert, delete on public.owners to authenticated;
grant select on public.payouts to authenticated;
grant select, insert, update, delete on public.homes, public.owners, public.payouts to service_role;

-- The functions below replace the one-home versions.
drop function public.get_site();
drop function public.quote(date, date, int);
drop function public.add_stay(text, date, date, int, text, text, text, text);
drop function public.request_stay(date, date, int, text, text, text, text);
drop function public.owner_emails();

-- Must match quote() in lib/pricing.ts; test/db.test.js compares the two.
create function public.quote(p_home uuid, p_in date, p_out date, p_guests int) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  s jsonb; d date; m text; se jsonb; min_n int; room numeric := 0; n int := p_out - p_in;
  today date := (now() at time zone 'America/Mazatlan')::date;
begin
  select data into s from homes where id = p_home;
  if s is null then raise exception 'That home was not found.'; end if;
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

-- What any visitor may see of a home: its settings and taken dates. No guest details, no fees.
create function public.public_home(h public.homes) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', h.id, 'slug', h.slug, 'settings', h.data,
    'blocks', coalesce((select jsonb_agg(jsonb_build_object('start', checkin, 'end', checkout) order by checkin) from bookings
      where home = h.id and checkout >= current_date - 1 and (status in ('confirmed','blocked') or (status = 'conflict' and channel is not null) or (status = 'hold' and hold_until > now()))), '[]'))
$$;
create function public.get_sites() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public_home(h) order by h.created_at), '[]') from homes h where h.status = 'live'
$$;
create function public.get_site(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public_home(h) from homes h where h.slug = p_slug and h.status = 'live'
$$;

create function public.add_stay(p_home uuid, p_status text, p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text, p_message text)
returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b bookings; t numeric;
begin
  if not exists (select 1 from homes where id = p_home and status = 'live') then raise exception 'That home is not open for booking.'; end if;
  t := quote(p_home, p_in, p_out, p_guests);
  if length(trim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'Please add your name.'; end if;
  if coalesce(p_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then raise exception 'Please add a valid email.'; end if;
  if length(coalesce(p_phone,'')) > 40 or length(coalesce(p_message,'')) > 2000 then raise exception 'That message is too long.'; end if;
  update bookings set status = 'expired' where status = 'hold' and hold_until < now();
  if exists (select 1 from bookings where home = p_home and status in ('hold','confirmed','blocked') and stay && daterange(p_in, p_out)) then
    raise exception 'Those dates were just taken. Please choose others.';
  end if;
  insert into bookings (home, status, checkin, checkout, guests, name, email, phone, message, total, hold_until)
  values (p_home, p_status, p_in, p_out, p_guests, trim(p_name), lower(trim(p_email)), coalesce(p_phone,''), coalesce(p_message,''), t,
    case when p_status = 'hold' then now() + interval '35 minutes' end)
  returning * into b;
  return b;
exception when exclusion_violation then
  raise exception 'Those dates were just taken. Please choose others.';
end $$;

create function public.request_stay(p_home uuid, p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text default '', p_message text default '')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if (select count(*) from bookings where home = p_home and status = 'request' and created_at > now() - interval '1 day') >= 60
     or (select count(*) from bookings where status = 'request' and email = lower(trim(p_email)) and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many requests today. Please try again tomorrow.';
  end if;
  b := add_stay(p_home, 'request', p_in, p_out, p_guests, p_name, p_email, p_phone, p_message);
  return jsonb_build_object('id', b.id, 'total', b.total, 'key', b.guest_key);
end $$;

create or replace function public.confirm_payment(p_id uuid, p_session text, p_amount numeric) returns text
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from bookings where id = p_id for update;
  if st is null or st in ('confirmed','conflict') then return st; end if;
  begin
    update bookings set status = 'confirmed', paid = p_amount, card_paid = p_amount, stripe_session = p_session, hold_until = null where id = p_id;
    return 'confirmed';
  exception when exclusion_violation then
    -- Paid after the hold lapsed and someone else took the dates: the owner must refund or move them.
    update bookings set status = 'conflict', paid = p_amount, card_paid = p_amount, stripe_session = p_session, hold_until = null where id = p_id;
    return 'conflict';
  end;
end $$;

create or replace function public.sync_channel(p_id uuid, p_events jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb; a date; b date; f numeric; h uuid; k uuid;
begin
  select coalesce(fee, 0), home into f, h from channels where id = p_id;
  if h is null then return; end if;
  update bookings set status = 'expired' where status = 'hold' and hold_until < now();
  update bookings set status = 'cancelled' where channel = p_id and checkout >= current_date and status in ('confirmed','blocked','conflict')
    and uid is not null and uid not in (select x->>'uid' from jsonb_array_elements(p_events) x where not (x->>'block')::boolean);
  for e in select * from jsonb_array_elements(p_events) loop
    a := (e->>'start')::date; b := (e->>'end')::date;
    if b < current_date or (e->>'block')::boolean then continue; end if;
    -- The owner dismissed this one.
    if exists (select 1 from bookings where channel = p_id and uid = e->>'uid' and status = 'declined') then continue; end if;
    -- A stay the owner typed in earlier is this same stay.
    if not exists (select 1 from bookings where channel = p_id and uid = e->>'uid') then
      update bookings set uid = e->>'uid' where id = (select id from bookings where channel = p_id and uid is null and status = 'confirmed' and checkin = a and checkout = b limit 1);
    end if;
    begin
      insert into bookings (home, channel, uid, status, checkin, checkout, name, fee_pct) values (h, p_id, e->>'uid', 'confirmed', a, b, left(coalesce(e->>'name',''), 120), f)
      on conflict (channel, uid) do update set status = excluded.status, checkin = excluded.checkin, checkout = excluded.checkout;
    exception when exclusion_violation then
      insert into bookings (home, channel, uid, status, checkin, checkout, name, fee_pct) values (h, p_id, e->>'uid', 'conflict', a, b, left(coalesce(e->>'name',''), 120), f)
      on conflict (channel, uid) do update set status = 'conflict', checkin = excluded.checkin, checkout = excluded.checkout;
    end;
  end loop;
  -- Two stays that moved together can meet each other's old dates above. Now that both have moved, look again.
  for k in select id from bookings where channel = p_id and status = 'conflict' and uid is not null and checkout >= current_date loop
    begin update bookings set status = 'confirmed' where id = k; exception when exclusion_violation then null; end;
  end loop;
  update channels set last_sync = now(), last_error = '' where id = p_id;
end $$;

create or replace function public.export_calendar(p_key uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not c.live then jsonb_build_array(jsonb_build_object('id', c.id, 'start', current_date, 'end', current_date + 730)) else coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'start', b.checkin, 'end', b.checkout) order by b.checkin)
    from bookings b where b.home = c.home and b.channel is distinct from c.id and b.checkout >= current_date
      and (b.status in ('confirmed','blocked') or (b.status = 'conflict' and b.channel is not null) or (b.status = 'hold' and b.hold_until > now()))), '[]') end
  from channels c where c.export_key = p_key
$$;

-- Where a home's alerts go: its owners, and us.
create function public.owner_emails(p_home uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select jsonb_agg(distinct e) from (select email e from owners where home = p_home
    union select lower(u.email) from auth.users u join admins a on a.user_id = u.id where u.email is not null) x), '[]');
end $$;

-- A new home starts as a draft with sample rates, the usual channels and the usual checklist.
create function public.add_home(p_name text, p_slug text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if not is_admin() then raise exception 'Only our team can add a home.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Please add a name.'; end if;
  insert into homes (slug, data) values (p_slug, jsonb_build_object('home', jsonb_build_object('name', trim(p_name)),
    'baseRate', 1000, 'cleaningFee', 300, 'taxRate', 0, 'minNights', 3, 'maxGuests', 6, 'maxAdvanceDays', 540, 'seasons', '[]'::jsonb,
    'cancellation', '', 'contactEmail', '', 'instantBook', false, 'sample', true)) returning id into h;
  insert into channels (home, name, kind, fee, sort, note) values
    (h, 'Plum Guide', 'calendar', 16.5, 4, 'Vetted, design-led homes. Also a one-time $400 onboarding fee.'),
    (h, 'Marriott Homes & Villas', 'manual', 15, 5, 'Premium guests. Only through an approved management company.'),
    (h, 'Airbnb', 'calendar', 16, 1, 'Widest reach. The 16% is the Mexico host fee.'),
    (h, 'Vrbo', 'calendar', 12, 2, 'Families and groups. Guests also pay Vrbo a service fee.'),
    (h, 'Booking.com', 'calendar', 15, 3, 'International guests. Around 15%; your agreement sets the exact rate.');
  insert into tasks (home, name, anchor, days, sort) values
    (h, 'Send arrival details to the guest', 'checkin', -7, 1), (h, 'Book the cleaner for departure day', 'checkin', -7, 2),
    (h, 'Check the home, pool and air conditioning', 'checkin', -1, 3), (h, 'Stock water, coffee and toiletries', 'checkin', -1, 4),
    (h, 'Clean the home and change the linens', 'checkout', 0, 5), (h, 'Check for damage and lost items', 'checkout', 0, 6),
    (h, 'Thank the guest and ask for a review', 'checkout', 1, 7);
  return h;
exception when unique_violation then raise exception 'Another home already uses that web address.';
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.get_site(text), public.get_sites() to anon, authenticated;
grant execute on function public.is_admin(), public.my_homes(), public.add_home(text, text) to authenticated;
grant execute on function public.add_stay(uuid, text, date, date, int, text, text, text, text), public.request_stay(uuid, date, date, int, text, text, text, text),
  public.confirm_payment(uuid, text, numeric), public.sync_channel(uuid, jsonb), public.export_calendar(uuid), public.owner_emails(uuid),
  public.get_site(text), public.get_sites(), public.quote(uuid, date, date, int) to service_role;
