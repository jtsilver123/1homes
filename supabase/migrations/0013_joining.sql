-- Owners join in their own account: who they are, their home, and proof that it is theirs. We approve each one.
-- Until then they see only their own application. Approval adds a draft home with them as its main owner, which is what opens the admin and the community.
alter table public.applications
  add person uuid unique references auth.users (id) on delete cascade, -- empty on short notes from /owners
  add status text not null default 'note' check (status in ('note','draft','sent','more','approved','declined')),
  add partner text not null default '' check (length(partner) <= 120), -- a couple gives both names
  add property text not null default '' check (property = '' or property ~ '^[a-z0-9-]{1,30}$'), -- an id from lib/properties.ts
  add unit text not null default '' check (length(unit) <= 20),        -- private: for us, then for the home's own owners
  add reply text not null default '' check (length(reply) <= 1000),    -- our note, which they read
  add home uuid references public.homes (id) on delete set null,
  add sent_at timestamptz,
  add updated_at timestamptz not null default now(),
  add decided_by text, add decided_at timestamptz,
  add seen_by text, add seen_at timestamptz,                           -- who opened the proof, which outlives the file
  add greeted boolean not null default false,
  add uploads int not null default 0,
  drop constraint applications_wants_check,
  add constraint applications_wants_check check (wants in ('rent','community','both') or (wants = '' and status = 'draft')),
  add check ((person is null) = (status = 'note'));
-- What someone has not sent yet is theirs alone.
drop policy "we read applications" on public.applications;
create policy "we read applications" on public.applications for select to authenticated using (is_admin() and status <> 'draft');

-- One row for each file in the private bucket. The row goes only after the file has.
create table public.proofs (
  id uuid primary key default gen_random_uuid(),                       -- also the file's name in the bucket
  application uuid references public.applications (id) on delete set null,
  name text not null check (length(name) between 1 and 120),
  type text not null check (type in ('application/pdf','image/jpeg','image/png')),
  size int not null check (size between 1 and 10485760),
  ready boolean not null default false,                                -- the file has arrived
  gone boolean not null default false,                                 -- they took it back
  created_at timestamptz not null default now()
);
create index on public.proofs (application);
alter table public.proofs enable row level security;
revoke all on public.proofs from anon, authenticated;
create policy "we see what was sent" on public.proofs for select to authenticated
  using (is_admin() and ready and not gone and application in (select id from applications));
grant select on public.proofs to authenticated;

-- The signed-in person's confirmed email, or a refusal.
-- Which assistant is asking, or null for a person using this site. Supabase puts client_id in every token it gives another app.
create function public.assistant_client() returns text
language sql stable set search_path = '' as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'client_id', '') $$;

create function public.confirmed_email() returns text
language plpgsql stable security definer set search_path = public as $$
declare e text := (select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null);
begin
  if e is null or assistant_client() is not null then raise exception 'Please sign in with a confirmed email first.'; end if;
  return e;
end $$;
-- Their application while they may still change it, locked so that a decision and an edit cannot cross.
create function public.my_open_application() returns public.applications
language plpgsql security definer set search_path = public as $$
declare a applications;
begin
  perform confirmed_email();
  select * into a from applications where person = auth.uid() for update;
  if a.id is null then raise exception 'Please start with your name.'; end if;
  if a.status = 'sent' then raise exception 'Your application is with us now, so it cannot be changed. We will ask if we need anything more.'; end if;
  if a.status not in ('draft','more') then raise exception 'This application has already been decided.'; end if;
  return a;
end $$;

-- Everything their page needs. Who opened the proof or made the decision stays with us.
create function public.my_application() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a applications;
begin
  if auth.uid() is null or assistant_client() is not null then return null; end if;
  select * into a from applications where person = auth.uid();
  return jsonb_build_object('owner', is_admin() or exists (select 1 from homes_of(auth.uid())),
    'application', case when a.id is not null then jsonb_build_object('status', a.status, 'name', a.name, 'partner', a.partner, 'property', a.property, 'unit', a.unit,
      'wants', a.wants, 'note', a.note, 'reply', a.reply, 'home', a.home, 'greeted', a.greeted, 'seen', a.seen_at is not null,
      'proofs', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'type', p.type, 'size', p.size) order by p.created_at) from proofs p where p.application = a.id and p.ready and not p.gone), '[]')) end);
end $$;

-- Saves as they go, so they can leave and come back.
create function public.save_application(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e text := confirmed_email(); a applications;
begin
  if is_admin() or exists (select 1 from homes_of(auth.uid())) then raise exception 'You already have a home here. Ask our team to add another.'; end if;
  if length(trim(coalesce(p->>'name', ''))) not between 1 and 120 then raise exception 'Please add your name.'; end if;
  if length(coalesce(p->>'partner', '')) > 120 or length(coalesce(p->>'unit', '')) > 20 or length(coalesce(p->>'note', '')) > 2000 then raise exception 'Something there is too long.'; end if;
  if coalesce(p->>'property', '') !~ '^[a-z0-9-]{0,30}$' or coalesce(p->>'wants', '') not in ('','rent','community','both') then raise exception 'Please choose one of the answers shown.'; end if;
  if not exists (select 1 from applications where person = auth.uid()) then
    if (select count(*) from applications where person is not null and created_at > now() - interval '1 day') >= 100 then raise exception 'We cannot take more applications today. Please come back tomorrow.'; end if;
    insert into applications (person, status, name, email, wants) values (auth.uid(), 'draft', trim(p->>'name'), e, '') on conflict (person) do nothing;
  end if;
  a := my_open_application();
  if a.status = 'more' and coalesce(p->>'wants', '') = '' then raise exception 'Please choose what you would like.'; end if;
  update applications set name = trim(p->>'name'), partner = trim(coalesce(p->>'partner', '')), email = e, property = coalesce(p->>'property', ''), unit = trim(coalesce(p->>'unit', '')),
    wants = coalesce(p->>'wants', ''), note = trim(coalesce(p->>'note', '')), updated_at = now() where id = a.id;
end $$;

-- A place for one more file. The server saves the file under this id, then calls keep_proof.
create function public.add_proof(p_name text, p_type text, p_size int) returns uuid
language plpgsql security definer set search_path = public as $$
declare a applications := my_open_application(); i uuid;
begin
  if (select count(*) from proofs where application = a.id and not gone and (ready or created_at > now() - interval '10 minutes')) >= 4 then raise exception 'That is four files already. Remove one first.'; end if;
  if a.uploads >= 30 then raise exception 'That is a lot of files. Please email us instead.'; end if;
  insert into proofs (application, name, type, size) values (a.id, coalesce(nullif(trim(left(p_name, 120)), ''), 'Document'), p_type, p_size) returning id into i;
  update applications set uploads = uploads + 1, updated_at = now() where id = a.id;
  return i;
end $$;
-- False when the application was sent, decided or withdrawn while the file was on its way, so the server deletes the file.
create function public.keep_proof(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare a applications;
begin
  select x.* into a from applications x join proofs p on p.application = x.id where p.id = p_id for update of x;
  if a.id is null or a.status not in ('draft','more') then return false; end if;
  update proofs set ready = true where id = p_id and not gone;
  if not found then return false; end if;
  update applications set seen_by = null, seen_at = null where id = a.id; -- a new file has not been seen yet
  return true;
end $$;
create function public.drop_proof(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a applications := my_open_application();
begin
  update proofs set gone = true where id = p_id and application = a.id;
  if not found then raise exception 'That file is not here any more.'; end if;
end $$;
-- Only the person who added it, or a Superadmin once it is sent, whose opening it is noted.
create function public.open_proof(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p proofs; a applications;
begin
  select * into p from proofs where id = p_id and ready and not gone;
  select * into a from applications where id = p.application;
  if a.id is null or a.status not in ('draft','sent','more') or assistant_client() is not null then return null; end if;
  if a.person is distinct from auth.uid() then
    if not is_admin() or a.status = 'draft' then return null; end if;
    update applications set seen_by = (select lower(email) from auth.users where id = auth.uid()), seen_at = now() where id = a.id;
  end if;
  return jsonb_build_object('name', p.name, 'type', p.type);
end $$;

-- Returns the application's id, for the alert to us.
create function public.send_application() returns uuid
language plpgsql security definer set search_path = public as $$
declare a applications := my_open_application();
begin
  if a.property = '' or a.unit = '' then raise exception 'Please tell us which home is yours.'; end if;
  if a.wants = '' then raise exception 'Please choose what you would like.'; end if;
  if not exists (select 1 from proofs where application = a.id and ready and not gone) then raise exception 'Please add a document that shows the home is yours.'; end if;
  -- Counted apart from the application, so starting again does not reset it.
  if (select count(*) from application_sends where person = auth.uid() and at > now() - interval '1 day') >= 5 then raise exception 'That is enough for today. Please try again tomorrow.'; end if;
  insert into application_sends (person) values (auth.uid());
  update applications set status = 'sent', sent_at = now(), updated_at = now() where id = a.id;
  return a.id;
end $$;
create function public.withdraw_application() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from applications where person = auth.uid() and status in ('draft','sent','more') and assistant_client() is null;
  if not found then raise exception 'This application has already been decided.'; end if;
end $$;
create function public.greet() returns void
language sql security definer set search_path = public as $$ update applications set greeted = true where person = auth.uid() and status = 'approved' and assistant_client() is null $$;

-- Our answer. Approving adds the draft home and its main owner in the same step, so there is never one without the other. Guests see nothing until we make the home live.
create function public.decide(p_id uuid, p_what text, p_note text default '', p_name text default '', p_slug text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare a applications; e text; h uuid; s text := p_slug; n int := 1; us text := (select lower(email) from auth.users where id = auth.uid());
begin
  if not is_admin() then raise exception 'Only our team can answer an application.'; end if;
  select * into a from applications where id = p_id for update;
  if a.id is null or a.status in ('note','draft') then raise exception 'That application is not here any more.'; end if;
  if a.person = auth.uid() then raise exception 'Someone else on our team has to answer your own application.'; end if;
  if a.status in ('approved','declined') then raise exception 'This application has already been decided.'; end if;
  if length(coalesce(p_note, '')) > 1000 then raise exception 'That note is too long.'; end if;
  if p_what = 'more' then
    if trim(coalesce(p_note, '')) = '' then raise exception 'Please say what you need from them.'; end if;
    update applications set status = 'more', reply = trim(p_note), updated_at = now() where id = a.id;
  elsif p_what = 'decline' then
    update applications set status = 'declined', reply = trim(coalesce(p_note, '')), decided_by = us, decided_at = now() where id = a.id;
  elsif p_what = 'approve' then
    if a.status <> 'sent' then raise exception 'They are still adding what you asked for.'; end if;
    if a.seen_at is null then raise exception 'Open their document first.'; end if;
    select lower(email) into e from auth.users where id = a.person and email_confirmed_at is not null;
    if e is null then raise exception 'Their email is not confirmed, so they cannot be given a home yet.'; end if;
    while exists (select 1 from homes where slug = s) loop n := n + 1; s := rtrim(left(p_slug, 55), '-') || '-' || n; end loop;
    h := add_home(p_name, s);
    update homes set data = jsonb_set(data, '{home,property}', to_jsonb(a.property)) || case when a.wants = 'community' then '{"stayOnly": true}'::jsonb else '{}' end where id = h;
    insert into home_units (home, property, unit) values (h, a.property, a.unit) on conflict (home) do update set property = excluded.property, unit = excluded.unit;
    insert into owners (home, email) values (h, e);
    update applications set status = 'approved', home = h, email = e, reply = trim(coalesce(p_note, '')), decided_by = us, decided_at = now() where id = a.id;
  else raise exception 'Choose approve, ask or decline.'; end if;
  return h;
end $$;

-- Files to delete now: decided, withdrawn, taken back, never finished, or left untouched for 60 days.
create function public.proofs_due() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from proofs p left join applications a on a.id = p.application
  where a.id is null or p.gone or a.status in ('approved','declined') or (not p.ready and p.created_at < now() - interval '1 hour')
    or (a.status in ('draft','more') and a.updated_at < now() - interval '60 days') limit 200
$$;
create function public.proof_gone(p_id uuid) returns void
language sql security definer set search_path = public as $$ delete from proofs where id = p_id $$;

revoke execute on function public.confirmed_email(), public.my_open_application(), public.my_application(), public.save_application(jsonb), public.add_proof(text, text, int), public.keep_proof(uuid), public.drop_proof(uuid),
  public.open_proof(uuid), public.send_application(), public.withdraw_application(), public.greet(), public.decide(uuid, text, text, text, text), public.proofs_due(), public.proof_gone(uuid) from public, anon, authenticated;
-- add_proof, send_application and decide are asked by our server with the person's own sign-in: it checks files and sends the emails that go with these.
grant execute on function public.my_application(), public.save_application(jsonb), public.add_proof(text, text, int), public.drop_proof(uuid), public.open_proof(uuid), public.send_application(), public.withdraw_application(),
  public.greet(), public.decide(uuid, text, text, text, text) to authenticated;
grant execute on function public.keep_proof(uuid), public.proofs_due(), public.proof_gone(uuid) to service_role;
