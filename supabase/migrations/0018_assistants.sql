-- An owner's own AI assistant (Claude, ChatGPT and the like), reached through /api/mcp.
-- It signs in as the owner, so Supabase would let it do anything the owner can. This file narrows that to four functions:
-- read one home without contact details, describe a change, then make exactly the change described.

-- Which assistant is asking, or null for a person using this site. Supabase puts client_id in every token it gives another app.
create function public.assistant_client() returns text
language sql stable set search_path = '' as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'client_id', '') $$;

-- To every other rule, an assistant is nobody.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$ select assistant_client() is null and exists (select 1 from admins where user_id = auth.uid()) $$;
create or replace function public.my_homes() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if assistant_client() is not null then return; end if;
  if is_admin() then return query select id from homes;
  else return query select o.home from owners o join auth.users u on lower(u.email) = o.email where u.id = auth.uid() and u.email_confirmed_at is not null;
  end if;
end $$;
create or replace function public.main_homes() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if assistant_client() is not null then return; end if;
  if is_admin() then return query select id from homes;
  else return query select o.home from owners o join auth.users u on lower(u.email) = o.email where o.main and u.id = auth.uid() and u.email_confirmed_at is not null;
  end if;
end $$;
-- And it is turned away before anything else runs.
create function public.only_assistant_tools() returns void
language plpgsql stable set search_path = public as $$
begin
  if assistant_client() is not null and coalesce(current_setting('request.path', true), '') !~ '/rpc/assistant_(homes|read|ask|do)$' then
    raise exception 'An assistant cannot open this.' using errcode = '42501';
  end if;
end $$;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'public.only_assistant_tools';
    notify pgrst, 'reload config';
  end if;
end $$;

-- The assistants each person connected. Removing one stops it at once.
create table public.assistants (
  person uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client text not null check (length(client) between 1 and 200),
  name text not null check (length(name) between 1 and 80),
  changes boolean not null default false, -- may it make changes, or only read?
  created_at timestamptz not null default now(),
  used_at timestamptz,
  primary key (person, client)
);
-- Every change an assistant described, and whether it was made.
create table public.assistant_asks (
  code uuid primary key default gen_random_uuid(),
  person uuid not null references auth.users (id) on delete cascade,
  client text not null,
  name text not null,
  home uuid not null references public.homes (id) on delete cascade,
  kind text not null check (kind in ('approve','decline','close','open','tick')),
  args jsonb not null,
  says text not null,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index on public.assistant_asks (home, done_at desc);
alter table public.assistants enable row level security;
alter table public.assistant_asks enable row level security;
revoke all on public.assistants, public.assistant_asks from public, anon, authenticated;
create policy "my assistants" on public.assistants for all to authenticated using (person = auth.uid() and assistant_client() is null) with check (person = auth.uid() and assistant_client() is null);
create policy "what assistants did at my home" on public.assistant_asks for select to authenticated using (done_at is not null and home in (select my_homes()));
grant select, insert (client, name, changes), update (client, name, changes), delete on public.assistants to authenticated;
grant select (code, home, name, says, done_at) on public.assistant_asks to authenticated;
grant all on public.assistants, public.assistant_asks to service_role;

-- Who is asking: a connected assistant, or the helper inside this site, which acts with the owner's own sign-in.
-- 28000 tells our server to ask the owner to connect again.
create function public.assistant_now() returns public.assistants
language plpgsql security definer set search_path = public as $$
declare a assistants;
begin
  if auth.uid() is not null and assistant_client() is null then a.person := auth.uid(); a.client := 'site'; a.name := 'Ask'; a.changes := true; return a; end if;
  update assistants set used_at = now() where person = auth.uid() and client = assistant_client() returning * into a;
  if a.person is null then raise exception 'This assistant is not connected.' using errcode = '28000'; end if;
  return a;
end $$;
-- In the site, the homes this person runs. For an assistant, the homes they are listed on. A Superadmin's assistant also gets homes nobody is listed on, and never another owner's.
create function public.assistant_reach() returns setof uuid
language sql stable security definer set search_path = public as $$
  select my_homes()
  union select homes_of(auth.uid())
  union select h.id from homes h where exists (select 1 from admins where user_id = auth.uid()) and not exists (select 1 from owners o where o.home = h.id)
$$;

create function public.assistant_homes() returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assistants := assistant_now();
begin
  return jsonb_build_object('changes', a.changes, 'homes', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.data->'home'->>'name', 'status', h.status) order by h.created_at) from homes h where h.id in (select assistant_reach())), '[]'));
end $$;

-- Email addresses and phone numbers a guest typed into a message.
create function public.no_contacts(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(coalesce(p, ''), '[^\s@]+@[^\s@]+', '[email left out]', 'g'), '\+?\d[\d\s().-]{7,}\d', '[number left out]', 'g')
$$;

-- One home, without contact details, private notes, links, the welcome guide or bank details.
create function public.assistant_read(p_home uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assistants := assistant_now(); h homes;
begin
  select * into h from homes where id = p_home and id in (select assistant_reach());
  if h.id is null then raise exception 'That home was not found.'; end if;
  return jsonb_build_object(
    'home', jsonb_build_object('id', h.id, 'name', h.data->'home'->>'name', 'status', h.status, 'direct_pct', h.direct_pct, 'channel_pct', h.channel_pct),
    'settings', h.data - 'home' - 'contactEmail',
    'channels', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'live', c.live, 'fee', c.fee, 'linked', c.import_url <> '', 'last_sync', c.last_sync, 'last_error', c.last_error) order by c.sort) from channels c where c.home = h.id), '[]'),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) - 'created_at' order by t.sort) from tasks t where t.home = h.id), '[]'),
    'done', coalesce((select jsonb_agg(jsonb_build_object('booking', d.booking, 'task', d.task)) from task_done d join bookings b on b.id = d.booking where b.home = h.id and b.checkout > cabo_now()::date - 60), '[]'),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'home', b.home, 'status', b.status, 'checkin', b.checkin, 'checkout', b.checkout, 'guests', b.guests, 'name', no_contacts(b.name), 'message', no_contacts(b.message),
      'trip', (select coalesce(jsonb_object_agg(e.key, no_contacts(e.value)), '{}') from jsonb_each_text(b.trip) e), 'total', b.total, 'paid', b.paid, 'channel', b.channel, 'fee_pct', b.fee_pct, 'our_pct', b.our_pct, 'advisor_fee', b.advisor_fee,
      'gift', b.gift <> '{}', 'held', b.held, 'hold_until', b.hold_until, 'invite', case when b.invite is not null then md5(b.invite::text) end, 'theirs', b.uid is not null) order by b.checkin, b.id)
      from bookings b where b.home = h.id and b.checkout > cabo_now()::date - 400 and b.status not in ('expired')), '[]'));
end $$;

-- Checks a change and puts it into words. Run when it is described and again when it is made, since things may have moved on.
create function public.assistant_check(p_home uuid, p_kind text, p jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare b bookings; t tasks; d date := cabo_now()::date; a date; z date; says text;
begin
  if p_kind = 'close' then
    a := (p->>'from')::date; z := (p->>'to')::date;
    if a is null or z is null or z <= a then raise exception 'The last day must be after the first.'; end if;
    if a < d then raise exception 'That day has passed.'; end if;
    if z - a > 180 then raise exception 'Close up to 180 nights at a time.'; end if;
    if exists (select 1 from bookings x where x.home = p_home and x.stay && daterange(a, z) and (x.status in ('confirmed','blocked') or (x.status = 'hold' and coalesce(x.hold_until, 'infinity') > now()))) then raise exception 'Some of those nights are already taken.'; end if;
    return format('Close %s to %s%s, so nobody can book those nights.', to_char(a, 'FMMonth FMDD'), to_char(z, 'FMMonth FMDD, YYYY'), case when (p->>'own')::boolean then ' for the owners’ own stay' else '' end);
  end if;
  select * into b from bookings where id = (p->>'stay')::uuid and home = p_home;
  if b.id is null then raise exception 'That stay was not found.'; end if;
  says := format('%s to %s', to_char(b.checkin, 'FMMonth FMDD'), to_char(b.checkout, 'FMMonth FMDD, YYYY'));
  if p_kind = 'open' then
    if b.status <> 'blocked' or b.uid is not null then raise exception 'Only nights the owners closed here can be opened again.'; end if;
    return format('Open %s again, so guests can book those nights.', says);
  elsif p_kind = 'tick' then
    select * into t from tasks where id = (p->>'job')::uuid and home = p_home;
    if t.id is null or b.status <> 'confirmed' then raise exception 'That job was not found.'; end if;
    return format('Mark “%s” as %s for %s, %s.', t.name, case when (p->>'done')::boolean then 'done' else 'not done' end, no_contacts(b.name), says);
  end if;
  if b.status <> 'request' then raise exception 'That request was already answered.'; end if;
  if b.checkin < d then raise exception 'That request is for dates that have passed.'; end if;
  if p_kind = 'approve' and exists (select 1 from bookings x where x.home = p_home and x.id <> b.id and x.stay && b.stay and not (x.held and x.invite is not null and x.invite is not distinct from b.invite)
    and (x.status in ('confirmed','blocked') or (x.status = 'conflict' and x.channel is not null) or (x.status = 'hold' and coalesce(x.hold_until, 'infinity') > now()))) then raise exception 'Those dates are now taken, so this request can only be declined.'; end if;
  return format('%s %s, %s, %s guests, $%s, and email them.', case p_kind when 'approve' then 'Approve' else 'Decline' end, no_contacts(b.name), says, coalesce(b.guests::text, '?'), to_char(b.total, 'FM999,999,990'));
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then raise exception 'That was not understood. Check the dates and the stay.';
end $$;

-- Step one: describe a change. Nothing happens yet.
create function public.assistant_ask(p_home uuid, p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assistants := assistant_now(); s text; k uuid;
begin
  if not a.changes then raise exception 'The owner lets this assistant read only. They can change that on this site, under Ask.'; end if;
  if p_home is null or p_home not in (select assistant_reach()) then raise exception 'That home was not found.'; end if;
  if p_kind is null or p_kind not in ('approve','decline','close','open','tick') then raise exception 'That change is made on the site itself.'; end if;
  if (select count(*) from assistant_asks where person = a.person and created_at > now() - interval '1 hour') >= 60 then raise exception 'That is a lot of changes. Please wait an hour, or make them on the site.'; end if;
  s := assistant_check(p_home, p_kind, p_args);
  delete from assistant_asks where person = a.person and done_at is null and created_at < now() - interval '1 day';
  insert into assistant_asks (person, client, name, home, kind, args, says) values (a.person, a.client, a.name, p_home, p_kind, p_args, s) returning code into k;
  return jsonb_build_object('code', k, 'says', s);
end $$;

-- Step two: make exactly that change, once, within 15 minutes.
create function public.assistant_do(p_code uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assistants := assistant_now(); q assistant_asks; n int; k uuid;
begin
  select * into q from assistant_asks where code = p_code and person = a.person and client = a.client for update;
  if q.code is null then raise exception 'That change was not found. Describe it again.'; end if;
  if q.done_at is not null then raise exception 'That change was already made.'; end if;
  if not a.changes then raise exception 'The owner lets this assistant read only. They can change that on this site, under Ask.'; end if;
  if q.created_at < now() - interval '15 minutes' then raise exception 'That was a while ago. Describe the change again.'; end if;
  if q.home not in (select assistant_reach()) then raise exception 'That home was not found.'; end if;
  if assistant_check(q.home, q.kind, q.args) <> q.says then raise exception 'That stay has changed since. Describe the change again.'; end if;
  k := (q.args->>'stay')::uuid;
  if q.kind = 'close' then
    insert into bookings (home, status, checkin, checkout, name) values (q.home, 'blocked', (q.args->>'from')::date, (q.args->>'to')::date, case when (q.args->>'own')::boolean then 'Owner stay' else '' end) returning id into k;
  elsif q.kind = 'tick' then
    if (q.args->>'done')::boolean then insert into task_done (booking, task) values (k, (q.args->>'job')::uuid) on conflict do nothing;
    else delete from task_done where booking = k and task = (q.args->>'job')::uuid; end if;
  else
    update bookings set status = case q.kind when 'approve' then 'confirmed' when 'decline' then 'declined' else 'cancelled' end where id = k and status = case q.kind when 'open' then 'blocked' else 'request' end;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'That stay has changed since. Describe the change again.'; end if;
  end if;
  update assistant_asks set done_at = now() where code = q.code;
  return jsonb_build_object('kind', q.kind, 'says', q.says, 'stay', k, 'home', q.home, 'name', q.name);
exception when exclusion_violation then raise exception 'Some of those nights are already taken.';
end $$;

revoke execute on function public.assistant_client(), public.only_assistant_tools(), public.assistant_now(), public.assistant_reach(), public.assistant_homes(), public.no_contacts(text), public.assistant_read(uuid),
  public.assistant_check(uuid, text, jsonb), public.assistant_ask(uuid, text, jsonb), public.assistant_do(uuid) from public, anon, authenticated;
grant execute on function public.assistant_client(), public.only_assistant_tools() to anon, authenticated, service_role; -- runs before every request, whoever asks
grant execute on function public.assistant_homes(), public.assistant_read(uuid), public.assistant_ask(uuid, text, jsonb), public.assistant_do(uuid) to authenticated;
