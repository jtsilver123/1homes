-- The owners' community (phase2/community/plan.md). Nobody reads these tables directly: every read and write goes through the
-- functions below, which leave out what a person chose to hide and set who wrote what, and when, themselves.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'person' check (kind in ('person','couple')),
  name text not null check (length(name) between 1 and 60 and name = trim(name)),
  photo text not null default '' check (photo = '' or photo ~ '^/photos/people/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$'),
  place text not null default '' check (length(place) <= 80),
  about text not null default '' check (length(about) <= 400),
  interests text not null default '' check (length(interests) <= 160), -- commas between them
  languages text not null default '' check (length(languages) <= 100),
  since int check (since between 1950 and 2100),                       -- the year they first owned here
  contact text not null default '' check (length(contact) <= 160),
  homes uuid[] not null default '{}' check (cardinality(homes) <= 50), -- the homes they let members see by name
  share text[] not null default '{photo,place,about,interests,languages,since}'
    check (share <@ '{photo,place,about,interests,languages,since,rents,contact}'::text[]),
  visible boolean not null default false,
  held boolean not null default false,                                 -- hidden by a Superadmin
  created_at timestamptz not null default now()
);
-- One or two sign-ins per profile, and one profile per sign-in.
create table public.profile_members (
  person uuid primary key references auth.users (id) on delete cascade,
  profile uuid not null references public.profiles (id) on delete cascade,
  first text not null default '' check (length(first) <= 40 and first = trim(first)), -- used for a couple, to say which of them wrote something
  joined timestamptz not null default clock_timestamp()
);
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  profile uuid not null references public.profiles (id) on delete cascade,
  arrive date not null,
  leave date not null check (leave > arrive),
  shared boolean not null default false -- false: only the people on this profile see it
);
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 40 and name = trim(name)),
  about text not null default '' check (length(about) <= 160),
  sort int not null default 99
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  room uuid not null references public.rooms (id) on delete cascade,
  profile uuid not null references public.profiles (id) on delete cascade,
  author uuid references auth.users (id) on delete set null, -- never leaves the database
  by_name text not null default '',                          -- their first name then, for when they have left the profile
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp()
);
create table public.events (
  id uuid primary key default gen_random_uuid(),
  profile uuid not null references public.profiles (id) on delete cascade,
  author uuid references auth.users (id) on delete set null,
  by_name text not null default '',
  title text not null check (length(title) between 1 and 100 and title = trim(title)),
  starts timestamp not null, -- Cabo time
  place text not null default '' check (length(place) <= 120),
  details text not null default '' check (length(details) <= 1000),
  most int check (most between 1 and 500),
  cancelled boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create table public.rsvps (
  event uuid not null references public.events (id) on delete cascade,
  profile uuid not null references public.profiles (id) on delete cascade,
  people int not null check (people between 1 and 10),
  primary key (event, profile)
);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references auth.users (id) on delete cascade,
  message uuid references public.messages (id) on delete cascade,
  event uuid references public.events (id) on delete cascade,
  reason text not null default '' check (length(reason) <= 300),
  created_at timestamptz not null default now(),
  check (num_nonnulls(message, event) = 1),
  unique nulls not distinct (person, message, event)
);
-- What Superadmins did to other people's posts, profiles and rooms, so a decision can be explained later. Kept 90 days.
-- `copy` holds text they removed. Nothing people delete themselves is written here.
create table public.community_actions (
  id uuid primary key default gen_random_uuid(),
  by_name text not null,
  action text not null,
  about text not null default '',
  copy text not null default '',
  at timestamptz not null default clock_timestamp()
);
-- What each person did lately, kept a day, so deleting a post does not reset their limit.
create table public.community_log (
  person uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  at timestamptz not null default clock_timestamp()
);
create index on public.profile_members (profile);
create index on public.visits (profile);
create index on public.messages (room, created_at);
create index on public.messages (created_at);
create index on public.events (starts);
create index on public.community_actions (at);
create index on public.community_log (person, kind, at);

insert into public.rooms (name, about, sort) values
  ('Welcome', 'Say hello and tell us what brings you to Cabo.', 1), ('Local tips', 'Food, beaches, boats and things to do.', 2),
  ('Home care', 'Plumbers, cleaners, paint and salt air.', 3), ('Rentals', 'Renting out a home, here or elsewhere. Please leave out guests’ details.', 4);

-- Who is who. None of these can be called from outside.
create function public.cabo_now() returns timestamp language sql stable as $$ select now() at time zone 'America/Mazatlan' $$;
create function public.community_member() returns boolean
language sql stable security definer set search_path = public as $$ select is_admin() or exists (select 1 from my_homes()) $$;
-- The homes a person is listed on. Unlike my_homes(), it does not give Superadmins every home.
create function public.homes_of(p_person uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select o.home from owners o join auth.users u on lower(u.email) = o.email where u.id = p_person and u.email_confirmed_at is not null
$$;
-- The caller's own profile, or null once they are no longer a member.
create function public.my_profile() returns uuid
language sql stable security definer set search_path = public as $$ select profile from profile_members where person = auth.uid() and community_member() $$;
create function public.on_team(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from profile_members m join admins a on a.user_id = m.person where m.profile = p_profile) $$;
-- "Ana & Alex" once both of a couple have joined; until then, the name they typed. Must match titleOf() in phase2/lib/community.ts.
create function public.title_of(p_profile uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p.kind = 'couple' and (select count(*) filter (where first <> '') from profile_members where profile = p.id) = 2
    then (select string_agg(first, ' & ' order by joined, person) from profile_members where profile = p.id) else p.name end from profiles p where p.id = p_profile
$$;
-- Which of a couple wrote something. Blank for one person, whose name is on the profile already.
create function public.by_of(p_profile uuid, p_author uuid, p_then text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select case when p.kind = 'couple' then m.first else '' end from profile_members m join profiles p on p.id = m.profile where m.person = p_author and m.profile = p_profile), p_then)
$$;
create function public.byline(p_profile uuid, p_author uuid, p_then text) returns text
language sql stable security definer set search_path = public as $$ select concat_ws(', of ', nullif(by_of(p_profile, p_author, p_then), ''), title_of(p_profile)) $$;
create function public.my_first() returns text
language sql stable security definer set search_path = public as $$ select coalesce((select m.first from profile_members m join profiles p on p.id = m.profile where m.person = auth.uid() and p.kind = 'couple'), '') $$;
-- Something the caller wrote, or their partner did.
create function public.is_mine(p_profile uuid, p_author uuid) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(p_profile = my_profile(), false) or coalesce(p_author = auth.uid() and community_member(), false) $$;
-- However someone comes off a profile, the one who stays keeps it under their own name. With nobody left, it goes.
create function public.profile_left() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles p set kind = 'person', name = coalesce(nullif(m.first, ''), p.name) from profile_members m where p.id = old.profile and m.profile = p.id;
  if not found then delete from profiles where id = old.profile; end if;
  return null;
end $$;
create trigger profile_left after delete on public.profile_members for each row execute function profile_left();
-- May other members see this profile? Not once everyone on it has left.
create function public.profile_open(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = p_profile and p.visible and not p.held
    and (on_team(p.id) or exists (select 1 from profile_members m, homes_of(m.person) where m.profile = p.id)))
$$;
create function public.who(p_profile uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'name', title_of(id), 'kind', kind, 'photo', case when 'photo' = any(share) then photo else '' end) from profiles where id = p_profile and profile_open(id)
$$;
-- What members see of a profile. Must match cardOf() in phase2/lib/community.ts; phase2/test/community.test.js compares the two.
create function public.profile_card(p public.profiles) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'kind', p.kind, 'name', title_of(p.id),
    'photo', case when 'photo' = any(p.share) then p.photo else '' end, 'place', case when 'place' = any(p.share) then p.place else '' end,
    'about', case when 'about' = any(p.share) then p.about else '' end, 'interests', case when 'interests' = any(p.share) then p.interests else '' end,
    'languages', case when 'languages' = any(p.share) then p.languages else '' end, 'since', case when 'since' = any(p.share) then p.since end,
    'contact', case when 'contact' = any(p.share) then p.contact else '' end, 'rents', 'rents' = any(p.share),
    'homes', coalesce((select jsonb_agg(h.data->'home'->>'name' order by h.created_at) from homes h where h.id = any(p.homes)
      and h.id in (select homes_of(m.person) from profile_members m where m.profile = p.id)), '[]'),
    'team', on_team(p.id))
$$;
-- The profile a person posts as. Nobody posts unnamed.
create function public.speaker() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare p profiles;
begin
  if not community_member() then raise exception 'This is for owners here. Sign in again.'; end if;
  select * into p from profiles where id = my_profile();
  if p.held then raise exception 'Our team has paused your profile. Please contact us.'; end if;
  if p.visible is not true then raise exception 'Show your profile to members first, so people know who you are.'; end if;
  return p.id;
end $$;
create function public.need_team() returns void
language plpgsql stable security definer set search_path = public as $$ begin if not is_admin() then raise exception 'Only our team can do that.'; end if; end $$;
create function public.log_action(p_action text, p_about text, p_copy text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from community_actions where at < now() - interval '90 days';
  insert into community_actions (by_name, action, about, copy)
  values (coalesce(nullif(my_first(), ''), (select p.name from profiles p join profile_members m on m.profile = p.id where m.person = auth.uid()), (select u.email from auth.users u where u.id = auth.uid()), ''), p_action, coalesce(p_about, ''), coalesce(p_copy, ''));
end $$;
-- Counts one more action, or refuses it. One at a time per person, so parallel calls cannot slip past.
create function public.spend(p_kind text, p_minute int, p_day int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('community' || auth.uid()::text, 0));
  delete from community_log where person = auth.uid() and at < now() - interval '1 day';
  if (select count(*) >= p_day or count(*) filter (where at > now() - interval '1 minute') >= p_minute from community_log where person = auth.uid() and kind = p_kind) then
    raise exception 'That is a lot at once. Please wait a little and try again.';
  end if;
  insert into community_log (person, kind) values (auth.uid(), p_kind);
end $$;

-- Everything but the messages, as this person may see it. Only Superadmins get a count of reports. Null for anyone who is not a member.
create function public.community() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare mine uuid := my_profile(); us boolean := is_admin(); d date := cabo_now()::date;
begin
  if not community_member() then return null; end if;
  return jsonb_build_object(
    'profile', (select to_jsonb(p) - 'created_at' || jsonb_build_object('first', (select first from profile_members where person = auth.uid()),
      'partner', (select jsonb_build_object('first', b.first, 'leads', (b.joined, b.person) < (a.joined, a.person)) from profile_members a join profile_members b on b.profile = a.profile and b.person <> a.person where a.person = auth.uid())) from profiles p where p.id = mine),
    'homes', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.data->'home'->>'name') order by h.created_at) from homes h where h.id in (select homes_of(auth.uid())) or h.id in (select homes_of(m.person) from profile_members m where m.profile = mine)), '[]'),
    'offers', case when mine is not null then '[]' else coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', title_of(p.id))) from profiles p where can_join(p.id)), '[]') end,
    'people', coalesce((select jsonb_agg(profile_card(p) order by p.created_at) from profiles p where profile_open(p.id)), '[]'),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'profile', v.profile, 'arrive', v.arrive, 'leave', v.leave, 'shared', v.shared) order by v.arrive, v.leave) from visits v
      where v.leave >= d and (v.profile = mine or (v.shared and profile_open(v.profile)))), '[]'),
    'rooms', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'about', r.about, 'last', (select max(created_at) from messages where room = r.id)) order by r.sort, r.name) from rooms r), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts', e.starts, 'place', e.place, 'details', e.details, 'most', e.most, 'cancelled', e.cancelled,
        'host', who(e.profile), 'by', case when profile_open(e.profile) then by_of(e.profile, e.author, e.by_name) else '' end, 'me', e.author is not distinct from auth.uid(), 'mine', is_mine(e.profile, e.author), 'count', (select coalesce(sum(people), 0) from rsvps where event = e.id),
        'coming', coalesce((select r.people from rsvps r where r.event = e.id and r.profile = mine), 0),
        'going', coalesce((select jsonb_agg(who(r.profile) || jsonb_build_object('people', r.people)) from rsvps r where r.event = e.id and profile_open(r.profile)), '[]')) order by e.starts)
      from events e where e.starts::date >= d), '[]'),
    'reports', case when us then (select count(*) from reports) else 0 end);
end $$;
-- The newest 60 in a room, or the 60 before a given moment. Oldest first.
create function public.room_messages(p_room uuid, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not community_member() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'body', body, 'at', created_at, 'me', author is not distinct from auth.uid(), 'mine', is_mine(profile, author), 'who', who(profile), 'by', case when profile_open(profile) then by_of(profile, author, by_name) else '' end) order by created_at) from
    (select * from messages where room = p_room and (p_before is null or created_at < p_before) order by created_at desc limit 60) m), '[]');
end $$;

-- Profiles
-- A couple's profile with a free place, for someone listed on the same home as the person already on it.
create function public.can_join(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select community_member() and my_profile() is null and exists (select 1 from profiles where id = p_profile and kind = 'couple' and not held)
    and (select count(*) from profile_members where profile = p_profile) = 1
    and exists (select homes_of(m.person) from profile_members m where m.profile = p_profile intersect select homes_of(auth.uid()))
$$;
create function public.save_profile(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid := my_profile();
begin
  if not community_member() then raise exception 'This is for owners here. Sign in again.'; end if;
  perform spend('profile', 20, 200);
  if mine is null then
    insert into profiles (name) values ('New') returning id into mine;
    insert into profile_members values (auth.uid(), mine);
  end if;
  perform 1 from profiles where id = mine for update;
  if p->>'kind' = 'couple' and trim(coalesce(p->>'first', '')) = '' then raise exception 'Please add your own first name.'; end if;
  if p->>'kind' = 'person' and (select count(*) from profile_members where profile = mine) > 1 then raise exception 'Your partner is on this profile too. Remove them first.'; end if;
  update profiles set kind = p->>'kind', name = trim(p->>'name'), photo = coalesce(p->>'photo', ''), place = trim(coalesce(p->>'place', '')), about = trim(coalesce(p->>'about', '')),
    interests = trim(coalesce(p->>'interests', '')), languages = trim(coalesce(p->>'languages', '')), since = (p->>'since')::int, contact = trim(coalesce(p->>'contact', '')),
    homes = array(select jsonb_array_elements_text(p->'homes')::uuid), share = array(select jsonb_array_elements_text(p->'share')), visible = coalesce((p->>'visible')::boolean, false)
  where id = mine;
  update profile_members set first = case when p->>'kind' = 'couple' then trim(p->>'first') else '' end where person = auth.uid();
end $$;
create function public.join_profile(p_id uuid, p_first text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from profiles where id = p_id for update;
  if not can_join(p_id) then raise exception 'Only a co-owner of the same home can join that profile.'; end if;
  if length(trim(coalesce(p_first, ''))) not between 1 and 40 then raise exception 'Please add your own first name.'; end if;
  insert into profile_members (person, profile, first) values (auth.uid(), p_id, trim(p_first));
end $$;
-- Leaves the profile, or with p_other takes the partner off it. Their posts stay with it. The last to leave deletes it with everything on it.
create function public.leave_profile(p_other boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid := my_profile();
begin
  if mine is null then raise exception 'You do not have a profile.'; end if;
  perform 1 from profiles where id = mine for update;
  if (select held from profiles where id = mine) then raise exception 'Our team has paused your profile. Please contact us.'; end if;
  delete from profile_members where profile = mine and (person <> auth.uid()) = p_other;
end $$;
create function public.hold_profile(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  perform need_team();
  update profiles set held = p_on where id = p_id and held <> p_on returning title_of(id) into n;
  if found then perform log_action(case when p_on then 'Paused' else 'Showed again' end, n); end if;
end $$;
-- Checked by our server before it stores a profile photo.
create function public.may_add_photo() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not community_member() then return false; end if;
  perform spend('photo', 5, 30);
  return true;
end $$;

-- In Cabo
create function public.add_visit(p_arrive date, p_leave date, p_shared boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare mine uuid := my_profile(); d date := cabo_now()::date; v uuid;
begin
  if mine is null then raise exception 'Set up your profile first.'; end if;
  if p_arrive is null or p_leave is null or p_leave <= p_arrive then raise exception 'Leaving must be after arriving.'; end if;
  if p_leave < d then raise exception 'Those dates are in the past.'; end if;
  if p_leave > d + 730 or p_leave > p_arrive + 366 then raise exception 'Those dates are too far ahead.'; end if;
  perform spend('visit', 10, 40);
  delete from visits where leave < d;
  insert into visits (profile, arrive, leave, shared) values (mine, p_arrive, p_leave, coalesce(p_shared, false)) returning id into v;
  return v;
end $$;
create function public.share_visit(p_id uuid, p_shared boolean) returns void
language plpgsql security definer set search_path = public as $$
begin update visits set shared = p_shared where id = p_id and profile = my_profile(); if not found then raise exception 'Those dates are no longer here.'; end if; end $$;
create function public.remove_visit(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin delete from visits where id = p_id and profile = my_profile(); if not found then raise exception 'Those dates are no longer here.'; end if; end $$;

-- Chat
create function public.post_message(p_room uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid := speaker(); words text := btrim(coalesce(p_body, ''), E' \t\r\n');
begin
  if length(words) not between 1 and 2000 then raise exception 'A message can be up to 2,000 characters.'; end if;
  if not exists (select 1 from rooms where id = p_room) then raise exception 'That room is no longer here.'; end if;
  perform spend('message', 8, 200);
  insert into messages (room, profile, author, by_name, body) values (p_room, mine, auth.uid(), my_first(), words);
end $$;
create function public.delete_message(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select g.body, g.profile, g.author, byline(g.profile, g.author, g.by_name) as name, r.name room into m from messages g join rooms r on r.id = g.room where g.id = p_id;
  if is_admin() and m.name is not null and not is_mine(m.profile, m.author) then perform log_action('Removed a message', m.name || ' in ' || m.room, m.body); end if;
  delete from messages where id = p_id and (is_admin() or is_mine(profile, author));
  if not found then raise exception 'Only the person who wrote it, or our team, can delete that.'; end if;
end $$;
create function public.add_room(p_name text, p_about text default '') returns void
language plpgsql security definer set search_path = public as $$
begin perform need_team(); insert into rooms (name, about) values (trim(p_name), trim(coalesce(p_about, ''))); perform log_action('Added a room', trim(p_name)); exception when unique_violation then raise exception 'There is already a room with that name.'; end $$;
create function public.remove_room(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n text; many int;
begin
  perform need_team();
  select count(*) into many from messages where room = p_id;
  delete from rooms where id = p_id returning name into n;
  if found then perform log_action('Removed a room', n || case many when 0 then '' when 1 then ', with 1 message' else ', with ' || many || ' messages' end); end if;
end $$;

-- Events
create function public.event_text(e public.events) returns text language sql immutable set search_path = public as $$ select concat_ws(E'\n', e.title, nullif(e.place, ''), nullif(e.details, '')) $$;
create function public.save_event(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid; e events; at timestamp := (p->>'starts')::timestamp; cap int := (p->>'most')::int;
begin
  if p_id is null or not is_admin() then mine := speaker(); end if;
  if p_id is not null then
    select * into e from events where id = p_id and (is_admin() or is_mine(profile, author)) for update;
    if e.id is null then raise exception 'Only the host or our team can change that event.'; end if;
    if e.cancelled then raise exception 'That event was cancelled.'; end if;
    if cap < (select coalesce(sum(people), 0) from rsvps where event = p_id) then raise exception 'More people than that are already going.'; end if;
  end if;
  if length(trim(coalesce(p->>'title', ''))) = 0 then raise exception 'Please add a title.'; end if;
  if at is null or at < cabo_now() then raise exception 'Choose a time that has not passed.'; end if;
  if at > cabo_now() + interval '1 year' then raise exception 'Choose a date within the next year.'; end if;
  perform spend('event', 5, 20);
  if e.id is not null and not is_mine(e.profile, e.author) then perform log_action('Changed an event', byline(e.profile, e.author, e.by_name), event_text(e)); end if;
  if p_id is null then insert into events (profile, author, by_name, title, starts) values (mine, auth.uid(), my_first(), trim(p->>'title'), at) returning id into p_id; end if;
  update events set title = trim(p->>'title'), starts = at, place = trim(coalesce(p->>'place', '')), details = trim(coalesce(p->>'details', '')), most = cap where id = p_id;
end $$;
-- Cancelling keeps the event on the page, marked, so people who were going find out.
create function public.cancel_event(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e events;
begin
  update events set cancelled = true where id = p_id and (is_admin() or is_mine(profile, author)) returning * into e;
  if e.id is not null and not is_mine(e.profile, e.author) then perform log_action('Cancelled an event', byline(e.profile, e.author, e.by_name), event_text(e)); end if;
  if e.id is null then raise exception 'Only the host or our team can cancel that event.'; end if;
end $$;
create function public.remove_event(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e events;
begin
  perform need_team();
  delete from events where id = p_id returning * into e;
  if e.id is not null and not is_mine(e.profile, e.author) then perform log_action('Removed an event', byline(e.profile, e.author, e.by_name), event_text(e)); end if;
end $$;
-- Zero people means not going.
create function public.rsvp(p_event uuid, p_people int) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid; e events;
begin
  if p_people = 0 then delete from rsvps where event = p_event and profile = my_profile(); return; end if;
  mine := speaker();
  if p_people is null or p_people not between 1 and 10 then raise exception 'You can bring up to 10 people.'; end if;
  select * into e from events where id = p_event for update;
  if e.id is null or e.cancelled or e.starts::date < cabo_now()::date then raise exception 'That event is no longer on.'; end if;
  if e.profile = mine then raise exception 'You are hosting this one.'; end if;
  if e.most < p_people + (select coalesce(sum(people), 0) from rsvps where event = p_event and profile <> mine) then raise exception 'There is not enough room left for that many.'; end if;
  perform spend('rsvp', 20, 200);
  insert into rsvps values (p_event, mine, p_people) on conflict (event, profile) do update set people = excluded.people;
end $$;

-- Reports
create function public.report_post(p_message uuid, p_event uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not community_member() then raise exception 'This is for owners here. Sign in again.'; end if;
  perform spend('report', 5, 20);
  insert into reports (person, message, event, reason) values (auth.uid(), p_message, p_event, trim(coalesce(p_reason, ''))) on conflict do nothing;
exception when foreign_key_violation then raise exception 'That was already removed.';
end $$;
create function public.clear_report(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r reports; w text;
begin
  perform need_team();
  delete from reports where id = p_id returning * into r;
  if r.id is null then return; end if;
  select coalesce((select body from messages where id = r.message), (select title from events where id = r.event)) into w;
  perform log_action('Closed a report, nothing wrong', '', coalesce(w, ''));
end $$;

-- Monitor, for Superadmins only. It never reads visits, and never returns the facts on a profile.
create function public.community_monitor() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform need_team();
  delete from community_actions where at < now() - interval '90 days';
  return jsonb_build_object(
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'message', r.message, 'event', r.event, 'reason', r.reason, 'at', r.created_at, 'text', coalesce(m.body, event_text(e)),
        'profile', p.id, 'name', title_of(p.id), 'by', by_of(p.id, coalesce(m.author, e.author), coalesce(m.by_name, e.by_name)), 'held', p.held, 'reporter', (select byline(w.profile, w.person, '') from profile_members w where w.person = r.person)) order by r.created_at)
      from reports r left join messages m on m.id = r.message left join events e on e.id = r.event join profiles p on p.id = coalesce(m.profile, e.profile)), '[]'),
    -- A profile its owner has hidden shows its name, homes and state, and nothing more.
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', title_of(p.id), 'state', case when p.held then 'paused' when p.visible then 'shown' else 'hidden' end,
        'homes', coalesce((select jsonb_agg(h.data->'home'->>'name' order by h.created_at) from homes h where h.id in (select homes_of(w.person) from profile_members w where w.profile = p.id)), '[]'),
        'joined', case when p.visible then p.created_at end, 'last', case when p.visible then a.last end, 'posts', case when p.visible then a.posts end) order by lower(title_of(p.id)))
      from profiles p left join lateral (select max(at) as last, count(*) filter (where at > now() - interval '30 days') as posts
        from (select created_at at from messages where profile = p.id union all select created_at from events where profile = p.id) x) a on true), '[]'),
    'log', coalesce((select jsonb_agg(to_jsonb(l) order by l.at desc) from (select id, by_name as by, action, about, copy, at from community_actions order by at desc limit 200) l), '[]'));
end $$;
-- Messages from every room and events, newest first, 30 at a time. p_events leaves out the messages.
create function public.community_feed(p_room uuid default null, p_profile uuid default null, p_words text default '', p_events boolean default false, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_team();
  return coalesce((select jsonb_agg(to_jsonb(f) order by f.at desc) from (
    select x.id, x.kind, x.room, x.room_name, x.text, x.at, x.starts, p.id as profile, title_of(p.id) as name, by_of(p.id, x.author, x.by_name) as by, p.held from (
      select m.id, 'message' as kind, r.id as room, r.name as room_name, m.body as text, m.created_at as at, null::timestamp as starts, m.profile, m.author, m.by_name from messages m join rooms r on r.id = m.room where not p_events
      union all select e.id, 'event', null, 'Events', event_text(e), e.created_at, e.starts, e.profile, e.author, e.by_name from events e where p_room is null) x join profiles p on p.id = x.profile
    where (p_room is null or x.room = p_room) and (p_profile is null or p.id = p_profile) and (p_before is null or x.at < p_before) and strpos(lower(x.text), lower(trim(coalesce(p_words, '')))) > 0
    order by x.at desc limit 30) f), '[]');
end $$;

-- Access. No rules are written for these tables, so even a grant added by mistake would show nothing.
alter table public.profiles enable row level security;
alter table public.profile_members enable row level security;
alter table public.visits enable row level security;
alter table public.rooms enable row level security;
alter table public.messages enable row level security;
alter table public.events enable row level security;
alter table public.rsvps enable row level security;
alter table public.reports enable row level security;
alter table public.community_actions enable row level security;
alter table public.community_log enable row level security;
revoke all on public.profiles, public.profile_members, public.visits, public.rooms, public.messages, public.events, public.rsvps, public.reports, public.community_actions, public.community_log from public, anon, authenticated;
grant select, insert, update, delete on public.profiles, public.profile_members, public.visits, public.rooms, public.messages, public.events, public.rsvps, public.reports, public.community_log to service_role;
revoke all on public.community_actions from service_role;
grant select on public.community_actions to service_role; -- nobody edits the log

revoke execute on function public.cabo_now(), public.community_member(), public.homes_of(uuid), public.my_profile(), public.on_team(uuid), public.title_of(uuid), public.by_of(uuid, uuid, text), public.byline(uuid, uuid, text), public.my_first(), public.is_mine(uuid, uuid), public.profile_left(), public.profile_open(uuid), public.who(uuid),
  public.profile_card(public.profiles), public.speaker(), public.need_team(), public.event_text(public.events), public.log_action(text, text, text), public.community_monitor(), public.community_feed(uuid, uuid, text, boolean, timestamptz), public.spend(text, int, int), public.community(), public.room_messages(uuid, timestamptz), public.can_join(uuid),
  public.save_profile(jsonb), public.join_profile(uuid, text), public.leave_profile(boolean), public.hold_profile(uuid, boolean), public.may_add_photo(), public.add_visit(date, date, boolean),
  public.share_visit(uuid, boolean), public.remove_visit(uuid), public.post_message(uuid, text), public.delete_message(uuid), public.add_room(text, text), public.remove_room(uuid),
  public.save_event(uuid, jsonb), public.cancel_event(uuid), public.remove_event(uuid), public.rsvp(uuid, int), public.report_post(uuid, uuid, text), public.clear_report(uuid)
  from public, anon, authenticated;
grant execute on function public.community(), public.room_messages(uuid, timestamptz), public.save_profile(jsonb), public.join_profile(uuid, text), public.leave_profile(boolean), public.hold_profile(uuid, boolean),
  public.may_add_photo(), public.add_visit(date, date, boolean), public.share_visit(uuid, boolean), public.remove_visit(uuid), public.post_message(uuid, text), public.delete_message(uuid),
  public.add_room(text, text), public.remove_room(uuid), public.save_event(uuid, jsonb), public.cancel_event(uuid), public.remove_event(uuid), public.rsvp(uuid, int),
  public.report_post(uuid, uuid, text), public.clear_report(uuid),
  public.community_monitor(), public.community_feed(uuid, uuid, text, boolean, timestamptz) to authenticated;
