-- Friends among owners (phase2/community/plan.md). A private profile is for friends only, a public one for any owner here.
-- As in 0007, nobody reads these tables directly, except a home's own property and unit.
alter table public.profiles
  add open boolean not null default false,    -- false: friends only. true: any owner here
  add findable boolean not null default true, -- an owner who gives their property and exact unit gets their name
  add unit_to text not null default 'friends' check (unit_to in ('friends','owners','nobody'));
update public.profiles set open = visible;
alter table public.profiles drop column visible;
alter table public.visits add seen text not null default 'me' check (seen in ('me','friends','owners'));
update public.visits set seen = 'owners' where shared;
alter table public.visits drop column shared;

-- Kept apart from homes.data, which guests may read. No function a guest can call may touch it.
create table public.home_units (
  home uuid primary key references public.homes (id) on delete cascade,
  property text not null default '' check (property = '' or property ~ '^[a-z0-9-]{1,30}$'), -- an id from lib/properties.ts
  unit text not null default '' check (length(unit) <= 20)
);
-- One row for each direction. A declined request stays, so the same profile cannot get through again for 90 days. Whoever
-- asked is never told: to them it looks unanswered, and like any request it lapses 90 days after they asked.
create table public.friendships (
  asker uuid not null references public.profiles (id) on delete cascade,
  asked uuid not null references public.profiles (id) on delete cascade check (asked <> asker),
  friends boolean not null default false,
  asked_at timestamptz not null default now(),
  declined_at timestamptz,
  withdrawn boolean not null default false,
  primary key (asker, asked)
);
create index on public.friendships (asked);
create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade check (blocked <> blocker),
  name text not null, -- as it was then, so blocking never shows a newer one
  primary key (blocker, blocked)
);
create index on public.blocks (blocked);

alter table public.home_units enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
revoke all on public.home_units, public.friendships, public.blocks from public, anon, authenticated;
create policy "read my property and unit" on public.home_units for select to authenticated using (home in (select my_homes()));
grant select on public.home_units to authenticated;

-- What the owner chose, or what the home already says.
create function public.property_of(p_home uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif((select property from home_units where home = p_home), ''), (select data->'home'->>'property' from homes where id = p_home), '')
$$;
-- Who may see whom. None of these can be called from outside.
create function public.is_friend(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where friends and (asker, asked) in ((my_profile(), p_profile), (p_profile, my_profile())))
$$;
create function public.is_blocked(p_profile uuid) returns boolean -- by either of them
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker, blocked) in ((my_profile(), p_profile), (p_profile, my_profile())))
$$;
-- Not paused, and still an owner here or a Superadmin.
create function public.profile_live(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = p_profile and not p.held
    and (on_team(p.id) or exists (select 1 from profile_members m, homes_of(m.person) where m.profile = p.id)))
$$;
-- May the caller see this card?
create or replace function public.profile_open(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select profile_live(p_profile) and (coalesce(p_profile = my_profile(), false)
    or (not is_blocked(p_profile) and (is_friend(p_profile) or exists (select 1 from profiles where id = p_profile and open))))
$$;
create function public.may_ask(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select profile_live(p_profile) and not is_blocked(p_profile) and p_profile is distinct from my_profile() and exists (select 1 from profiles where id = p_profile and (open or findable))
$$;
-- 'friends', 'waiting' (they asked), 'asked' (the caller did) or 'none'. A declined request still says 'asked'.
create function public.friend_state(p_profile uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when is_friend(p_profile) then 'friends'
    when exists (select 1 from friendships where asker = p_profile and asked = my_profile() and not friends and declined_at is null and asked_at > now() - interval '90 days') then 'waiting'
    when exists (select 1 from friendships where asker = my_profile() and asked = p_profile and not friends and not withdrawn and asked_at > now() - interval '90 days') then 'asked' else 'none' end
$$;
-- How a person appears beside a post, an answer or a trip: their card's name and photo to those who may see the card, and
-- only a first name, with no id, to everyone else. Must match firstOf() in phase2/lib/community.ts.
drop function public.who(uuid);
create function public.who(p_profile uuid, p_author uuid default null, p_then text default '') returns jsonb
language sql stable security definer set search_path = public as $$
  select case when profile_open(p.id) then jsonb_build_object('id', p.id, 'name', title_of(p.id), 'kind', p.kind, 'photo', case when 'photo' = any(p.share) then p.photo else '' end)
    else jsonb_build_object('id', null, 'photo', '', 'kind', case when p_author is null then p.kind else 'person' end,
      'name', coalesce(nullif(by_of(p.id, p_author, p_then), ''), (select nullif(string_agg(nullif(m.first, ''), ' & ' order by m.joined, m.person), '') from profile_members m where m.profile = p.id and p.kind = 'couple'), split_part(p.name, ' ', 1))) end
  from profiles p where p.id = p_profile and profile_live(p.id)
$$;
-- What people see of a profile. Must match cardOf() in phase2/lib/community.ts; phase2/test/community.test.js compares the two.
drop function public.profile_card(public.profiles);
create function public.profile_card(p public.profiles, p_friend boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'kind', p.kind, 'name', title_of(p.id),
    'photo', case when 'photo' = any(p.share) then p.photo else '' end, 'place', case when 'place' = any(p.share) then p.place else '' end,
    'about', case when 'about' = any(p.share) then p.about else '' end, 'interests', case when 'interests' = any(p.share) then p.interests else '' end,
    'languages', case when 'languages' = any(p.share) then p.languages else '' end, 'since', case when 'since' = any(p.share) then p.since end,
    'contact', case when 'contact' = any(p.share) then p.contact else '' end, 'rents', 'rents' = any(p.share),
    'homes', coalesce((select jsonb_agg(h.data->'home'->>'name' order by h.created_at) from homes h where h.id = any(p.homes)
      and h.id in (select homes_of(m.person) from profile_members m where m.profile = p.id)), '[]'),
    'units', coalesce((select jsonb_agg(jsonb_build_object('property', property_of(h.id), 'unit', case when p.unit_to = 'owners' or (p.unit_to = 'friends' and p_friend) then coalesce(u.unit, '') else '' end) order by h.created_at)
      from homes h left join home_units u on u.home = h.id where property_of(h.id) <> '' and h.id in (select homes_of(m.person) from profile_members m where m.profile = p.id)), '[]'),
    'team', on_team(p.id))
$$;
-- The profile a person acts as. Nobody posts without one.
create or replace function public.speaker() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare p profiles;
begin
  if not community_member() then raise exception 'This is for owners here. Sign in again.'; end if;
  select * into p from profiles where id = my_profile();
  if p.id is null then raise exception 'Set up your profile first, so people know who you are.'; end if;
  if p.held then raise exception 'Our team has paused your profile. Please contact us.'; end if;
  return p.id;
end $$;

create or replace function public.community() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare mine uuid := my_profile(); d date := cabo_now()::date;
begin
  if not community_member() then return null; end if;
  return jsonb_build_object(
    'profile', (select to_jsonb(p) - 'created_at' || jsonb_build_object('first', (select first from profile_members where person = auth.uid()),
      'partner', (select jsonb_build_object('first', b.first, 'leads', (b.joined, b.person) < (a.joined, a.person)) from profile_members a join profile_members b on b.profile = a.profile and b.person <> a.person where a.person = auth.uid())) from profiles p where p.id = mine),
    -- A partner's other home is on the shared card too, but its unit number only if the card shows it to someone.
    'homes', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.data->'home'->>'name', 'own', h.own, 'property', property_of(h.id),
        'unit', case when h.own or exists (select 1 from profiles where id = mine and unit_to <> 'nobody') then coalesce(u.unit, '') else '' end) order by h.created_at)
      from (select x.*, x.id in (select homes_of(auth.uid())) as own from homes x) h left join home_units u on u.home = h.id where h.own or h.id in (select homes_of(m.person) from profile_members m where m.profile = mine)), '[]'),
    'offers', case when mine is not null then '[]' else coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', title_of(p.id))) from profiles p where can_join(p.id)), '[]') end,
    'people', coalesce((select jsonb_agg(profile_card(p, coalesce(p.id = mine, false) or is_friend(p.id)) order by p.created_at) from profiles p where profile_open(p.id)), '[]'),
    'circle', jsonb_build_object(
      'friends', coalesce((select jsonb_agg(p.id) from profiles p where is_friend(p.id) and profile_open(p.id)), '[]'),
      'waiting', coalesce((select jsonb_agg(jsonb_build_object('id', f.asker, 'name', title_of(f.asker)) order by f.asked_at) from friendships f where f.asked = mine and friend_state(f.asker) = 'waiting' and profile_live(f.asker) and not is_blocked(f.asker)), '[]'),
      'asked', coalesce((select jsonb_agg(jsonb_build_object('id', f.asked, 'name', title_of(f.asked)) order by f.asked_at) from friendships f where f.asker = mine and friend_state(f.asked) = 'asked' and profile_live(f.asked)), '[]'),
      'blocked', coalesce((select jsonb_agg(jsonb_build_object('id', b.blocked, 'name', b.name) order by b.name) from blocks b where b.blocker = mine), '[]')),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'profile', case when profile_open(v.profile) then v.profile end, 'who', who(v.profile), 'arrive', v.arrive, 'leave', v.leave, 'shared', v.seen <> 'me')
        || case when v.profile = mine then jsonb_build_object('profile', mine, 'to', v.seen) else '{}' end order by v.arrive, v.leave) from visits v
      where v.leave >= d and (v.profile = mine or (profile_live(v.profile) and not is_blocked(v.profile) and (v.seen = 'owners' or (v.seen = 'friends' and is_friend(v.profile)))))), '[]'),
    'rooms', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'about', r.about, 'last', (select max(created_at) from messages where room = r.id)) order by r.sort, r.name) from rooms r), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts', e.starts, 'place', e.place, 'details', e.details, 'most', e.most, 'cancelled', e.cancelled,
        'host', who(e.profile, e.author, e.by_name), 'by', case when profile_open(e.profile) then by_of(e.profile, e.author, e.by_name) else '' end, 'me', e.author is not distinct from auth.uid(), 'mine', is_mine(e.profile, e.author), 'count', (select coalesce(sum(people), 0) from rsvps where event = e.id),
        'coming', coalesce((select r.people from rsvps r where r.event = e.id and r.profile = mine), 0),
        'going', coalesce((select jsonb_agg(who(r.profile) || jsonb_build_object('people', r.people)) from rsvps r where r.event = e.id and profile_live(r.profile)), '[]')) order by e.starts)
      from events e where e.starts::date >= d), '[]'),
    'reports', case when is_admin() then (select count(*) from reports) else 0 end);
end $$;
create or replace function public.room_messages(p_room uuid, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not community_member() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'body', body, 'at', created_at, 'me', author is not distinct from auth.uid(), 'mine', is_mine(profile, author), 'who', who(profile, author, by_name), 'by', case when profile_open(profile) then by_of(profile, author, by_name) else '' end) order by created_at) from
    (select * from messages where room = p_room and (p_before is null or created_at < p_before) order by created_at desc limit 60) m), '[]');
end $$;

create or replace function public.save_profile(p jsonb) returns void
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
    homes = array(select jsonb_array_elements_text(p->'homes')::uuid), share = array(select jsonb_array_elements_text(p->'share')),
    open = coalesce((p->>'open')::boolean, false), findable = coalesce((p->>'findable')::boolean, true), unit_to = coalesce(p->>'unit_to', 'friends')
  where id = mine;
  update profile_members set first = case when p->>'kind' = 'couple' then trim(p->>'first') else '' end where person = auth.uid();
  insert into home_units (home, property, unit)
    select distinct on (u.home) u.home, coalesce(u.property, ''), trim(coalesce(u.unit, '')) from jsonb_to_recordset(coalesce(p->'units', '[]')) u(home uuid, property text, unit text) where u.home in (select homes_of(auth.uid()))
    on conflict (home) do update set property = excluded.property, unit = excluded.unit;
end $$;

-- In Cabo
drop function public.add_visit(date, date, boolean);
create function public.add_visit(p_arrive date, p_leave date, p_to text default 'me') returns uuid
language plpgsql security definer set search_path = public as $$
declare mine uuid := my_profile(); d date := cabo_now()::date; v uuid;
begin
  if mine is null then raise exception 'Set up your profile first.'; end if;
  if p_arrive is null or p_leave is null or p_leave <= p_arrive then raise exception 'Leaving must be after arriving.'; end if;
  if p_leave < d then raise exception 'Those dates are in the past.'; end if;
  if p_leave > d + 730 or p_leave > p_arrive + 366 then raise exception 'Those dates are too far ahead.'; end if;
  perform spend('visit', 10, 40);
  delete from visits where leave < d;
  insert into visits (profile, arrive, leave, seen) values (mine, p_arrive, p_leave, coalesce(p_to, 'me')) returning id into v;
  return v;
end $$;
drop function public.share_visit(uuid, boolean);
create function public.share_visit(p_id uuid, p_to text) returns void
language plpgsql security definer set search_path = public as $$
begin update visits set seen = coalesce(p_to, 'me') where id = p_id and profile = my_profile(); if not found then raise exception 'Those dates are no longer here.'; end if; end $$;

-- Friends. A couple has one list, and either of them can use all of this.
create function public.friend_lock(p_other uuid) returns void -- one change at a time between two profiles
language sql security definer set search_path = public as $$ select pg_advisory_xact_lock(hashtextextended('friends' || least(my_profile(), p_other)::text || greatest(my_profile(), p_other)::text, 0)) $$;
create function public.answer_friend(p_id uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid := case when p_yes then speaker() else my_profile() end;
begin
  perform friend_lock(p_id);
  if friend_state(p_id) <> 'waiting' or is_blocked(p_id) or not profile_live(p_id) then raise exception 'That request is no longer here.'; end if;
  if p_yes then
    update friendships set friends = true where asker = p_id and asked = mine;
    delete from friendships where asker = mine and asked = p_id;
  else update friendships set declined_at = now() where asker = p_id and asked = mine; end if;
end $$;
-- After a decline this looks the same to whoever asks, and reaches nobody.
create function public.ask_friend(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid := speaker();
begin
  perform friend_lock(p_id);
  if not may_ask(p_id) then raise exception 'That profile is not available.'; end if;
  perform spend('friend', 5, 20);
  if is_friend(p_id) then return; end if;
  if friend_state(p_id) = 'waiting' then perform answer_friend(p_id, true); return; end if;
  insert into friendships (asker, asked) values (mine, p_id) on conflict (asker, asked) do update set asked_at = now(), withdrawn = false,
    declined_at = case when friendships.declined_at > now() - interval '90 days' then friendships.declined_at end;
end $$;
create function public.withdraw_friend(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform friend_lock(p_id);
  delete from friendships where asker = my_profile() and asked = p_id and not friends and declined_at is null;
  update friendships set withdrawn = true where asker = my_profile() and asked = p_id and not friends;
end $$;
create function public.end_friend(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin perform friend_lock(p_id); delete from friendships where friends and (asker, asked) in ((my_profile(), p_id), (p_id, my_profile())); end $$;
create function public.block_profile(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid := my_profile();
begin
  perform friend_lock(p_id);
  if mine is null or p_id is null or p_id = mine or not (profile_open(p_id) or may_ask(p_id) or friend_state(p_id) = 'waiting') then raise exception 'That profile is not available.'; end if;
  insert into blocks values (mine, p_id, title_of(p_id)) on conflict do nothing;
  perform end_friend(p_id); perform withdraw_friend(p_id);
  update friendships set declined_at = now() where asker = p_id and asked = mine; -- to them it still looks unanswered
end $$;
create function public.unblock_profile(p_id uuid) returns void
language sql security definer set search_path = public as $$ delete from blocks where blocker = my_profile() and blocked = p_id $$;

-- Letters and numbers only, so "Unit #12-B" typed as "unit 12b" still matches.
create function public.plain(t text) returns text language sql immutable as $$ select regexp_replace(translate(lower(coalesce(t, '')), 'áéíóúüñàèç', 'aeiouunaec'), '[^a-z0-9]', '', 'g') $$;
-- A name and nothing else, and only for the property and exact unit. No match, switched off and blocked all look the same,
-- and every try counts, so nobody can walk through the units.
create function public.find_unit(p_property text, p_unit text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mine uuid := speaker();
begin
  if coalesce(p_property, '') = '' or plain(p_unit) = '' then raise exception 'Please give both the property and the unit.'; end if;
  perform spend('find', 4, 10);
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', title_of(p.id), 'state', friend_state(p.id))) from profiles p
    where p.findable and may_ask(p.id) and exists (select 1 from home_units u where property_of(u.home) = p_property and plain(u.unit) = plain(p_unit) and u.home in (select homes_of(m.person) from profile_members m where m.profile = p.id))), '[]');
end $$;

-- Monitor never reads visits, friendships, blocks or units, and never returns the facts on a profile.
create or replace function public.community_monitor() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform need_team();
  delete from community_actions where at < now() - interval '90 days';
  return jsonb_build_object(
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'message', r.message, 'event', r.event, 'reason', r.reason, 'at', r.created_at, 'text', coalesce(m.body, event_text(e)),
        'profile', p.id, 'name', title_of(p.id), 'by', by_of(p.id, coalesce(m.author, e.author), coalesce(m.by_name, e.by_name)), 'held', p.held, 'reporter', (select byline(w.profile, w.person, '') from profile_members w where w.person = r.person)) order by r.created_at)
      from reports r left join messages m on m.id = r.message left join events e on e.id = r.event join profiles p on p.id = coalesce(m.profile, e.profile)), '[]'),
    -- A private profile shows its name, homes and state, and nothing more.
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', title_of(p.id), 'state', case when p.held then 'paused' when p.open then 'public' else 'private' end,
        'homes', coalesce((select jsonb_agg(h.data->'home'->>'name' order by h.created_at) from homes h where h.id in (select homes_of(w.person) from profile_members w where w.profile = p.id)), '[]'),
        'joined', case when p.open then p.created_at end, 'last', case when p.open then a.last end, 'posts', case when p.open then a.posts end) order by lower(title_of(p.id)))
      from profiles p left join lateral (select max(at) as last, count(*) filter (where at > now() - interval '30 days') as posts
        from (select created_at at from messages where profile = p.id union all select created_at from events where profile = p.id) x) a on true), '[]'),
    'log', coalesce((select jsonb_agg(to_jsonb(l) order by l.at desc) from (select id, by_name as by, action, about, copy, at from community_actions order by at desc limit 200) l), '[]'));
end $$;

revoke execute on function public.property_of(uuid), public.is_friend(uuid), public.is_blocked(uuid), public.profile_live(uuid), public.may_ask(uuid), public.friend_state(uuid), public.who(uuid, uuid, text), public.profile_card(public.profiles, boolean),
  public.friend_lock(uuid), public.plain(text), public.add_visit(date, date, text), public.share_visit(uuid, text), public.answer_friend(uuid, boolean), public.ask_friend(uuid), public.withdraw_friend(uuid), public.end_friend(uuid),
  public.block_profile(uuid), public.unblock_profile(uuid), public.find_unit(text, text) from public, anon, authenticated;
grant execute on function public.add_visit(date, date, text), public.share_visit(uuid, text), public.answer_friend(uuid, boolean), public.ask_friend(uuid), public.withdraw_friend(uuid), public.end_friend(uuid),
  public.block_profile(uuid), public.unblock_profile(uuid), public.find_unit(text, text) to authenticated;
