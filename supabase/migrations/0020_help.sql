-- Four things that help owners and guests: people other owners recommend, photos of the home, reviews from real guests, and costs for the yearly summary.

-- 1. Local help: cleaners, repairs, chefs and drivers that owners here use themselves. Members only, like the rest of the community.
create table public.locals (
  id uuid primary key default gen_random_uuid(),
  profile uuid not null references public.profiles (id) on delete cascade,
  author uuid references auth.users (id) on delete set null,
  by_name text not null default '',
  work text not null check (work in ('clean','repair','chef','driver','other')),
  name text not null check (length(name) between 1 and 80 and name = trim(name)),
  phone text not null default '' check (phone ~ '^(\+?[0-9 ().-]{7,30})?$'),
  site text not null default '' check (length(site) <= 200 and site ~* '^([a-z0-9][a-z0-9.-]*\.[a-z]{2,}(:[0-9]+)?([/?][^\s<>"]*)?)?$'),
  words text not null default '' check (length(words) <= 300),
  created_at timestamptz not null default now(),
  check (phone <> '' or site <> '')
);
create table public.local_uses (
  local uuid not null references public.locals (id) on delete cascade,
  profile uuid not null references public.profiles (id) on delete cascade,
  primary key (local, profile)
);
alter table public.locals enable row level security;
alter table public.local_uses enable row level security;
revoke all on public.locals, public.local_uses from public, anon, authenticated;
grant all on public.locals, public.local_uses to service_role;

create function public.local_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare mine uuid := my_profile();
begin
  if not community_member() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'work', l.work, 'name', l.name, 'phone', l.phone, 'site', l.site, 'words', l.words,
      'who', who(l.profile, l.author, l.by_name), 'by', case when profile_open(l.profile) then by_of(l.profile, l.author, l.by_name) else '' end, 'mine', is_mine(l.profile, l.author),
      'uses', (select count(*) from local_uses u where u.local = l.id and profile_live(u.profile)), 'used', exists (select 1 from local_uses u where u.local = l.id and u.profile = mine)) order by l.name, l.id)
    from locals l where l.profile = mine or (profile_live(l.profile) and not is_blocked(l.profile))), '[]');
end $$;
create function public.save_local(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid := speaker(); num text := right(regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'), 10); twin text;
begin
  if p_id is not null and not exists (select 1 from locals where id = p_id and is_mine(profile, author)) then raise exception 'Only the owner who added them can change that.'; end if;
  if length(trim(coalesce(p->>'name', ''))) = 0 then raise exception 'Please add their name.'; end if;
  if trim(coalesce(p->>'phone', '')) = '' and trim(coalesce(p->>'site', '')) = '' then raise exception 'Please add a phone number or a website, so others can reach them.'; end if;
  if trim(coalesce(p->>'phone', '')) <> '' and length(regexp_replace(p->>'phone', '\D', '', 'g')) not between 7 and 15 then raise exception 'That phone number does not look right. Add the country code, such as +52.'; end if;
  perform spend('local', 5, 20);
  if num <> '' then select name into twin from locals l where l.id is distinct from p_id and right(regexp_replace(l.phone, '\D', '', 'g'), 10) = num and (l.profile = mine or (profile_live(l.profile) and not is_blocked(l.profile))) limit 1; end if;
  if twin is not null then raise exception '% is already on the list with that number. You can say you use them too.', twin; end if;
  if p_id is null then
    insert into locals (profile, author, by_name, work, name, phone, site, words) values (mine, auth.uid(), my_first(), p->>'work', trim(p->>'name'), trim(coalesce(p->>'phone', '')), trim(coalesce(p->>'site', '')), trim(coalesce(p->>'words', '')));
  else
    update locals set work = p->>'work', name = trim(p->>'name'), phone = trim(coalesce(p->>'phone', '')), site = trim(coalesce(p->>'site', '')), words = trim(coalesce(p->>'words', '')) where id = p_id;
  end if;
end $$;
create function public.remove_local(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l locals;
begin
  delete from locals where id = p_id and (is_admin() or is_mine(profile, author)) returning * into l;
  if l.id is null then raise exception 'Only the owner who added them, or our team, can remove that.'; end if;
  if not is_mine(l.profile, l.author) then perform log_action('Removed local help', byline(l.profile, l.author, l.by_name), concat_ws(E'\n', l.name, nullif(l.words, ''))); end if;
end $$;
create function public.use_local(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare mine uuid := speaker();
begin
  if not p_on then delete from local_uses where local = p_id and profile = mine; return; end if;
  if not exists (select 1 from locals where id = p_id and profile <> mine) then raise exception 'That is no longer on the list.'; end if;
  perform spend('use', 20, 200);
  insert into local_uses values (p_id, mine) on conflict do nothing;
end $$;

-- Reports can be about someone on the list too.
alter table public.reports add local uuid references public.locals (id) on delete cascade;
alter table public.reports drop constraint reports_check, drop constraint reports_person_message_event_key;
alter table public.reports add constraint one_thing check (num_nonnulls(message, event, local) = 1), add constraint once_each unique nulls not distinct (person, message, event, local);
create function public.report_local(p_local uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not community_member() then raise exception 'This is for owners here. Sign in again.'; end if;
  perform spend('report', 5, 20);
  insert into reports (person, local, reason) values (auth.uid(), p_local, trim(coalesce(p_reason, ''))) on conflict do nothing;
exception when foreign_key_violation then raise exception 'That was already removed.';
end $$;
create or replace function public.clear_report(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r reports; w text;
begin
  perform need_team();
  delete from reports where id = p_id returning * into r;
  if r.id is null then return; end if;
  select coalesce((select body from messages where id = r.message), (select title from events where id = r.event), (select name from locals where id = r.local)) into w;
  perform log_action('Closed a report, nothing wrong', '', coalesce(w, ''));
end $$;
create or replace function public.community_monitor() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform need_team();
  delete from community_actions where at < now() - interval '90 days';
  return jsonb_build_object(
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'message', r.message, 'event', r.event, 'local', r.local, 'reason', r.reason, 'at', r.created_at, 'text', case when r.local is null then coalesce(m.body, event_text(e)) else concat_ws(E'\n', l.name, nullif(l.words, '')) end,
        'profile', p.id, 'name', title_of(p.id), 'by', by_of(p.id, coalesce(m.author, e.author, l.author), coalesce(m.by_name, e.by_name, l.by_name)), 'held', p.held, 'reporter', (select byline(w.profile, w.person, '') from profile_members w where w.person = r.person)) order by r.created_at)
      from reports r left join messages m on m.id = r.message left join events e on e.id = r.event left join locals l on l.id = r.local join profiles p on p.id = coalesce(m.profile, e.profile, l.profile)), '[]'),
    -- A private profile shows its name, homes and state, and nothing more.
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', title_of(p.id), 'state', case when p.held then 'paused' when p.open then 'public' else 'private' end,
        'homes', coalesce((select jsonb_agg(h.data->'home'->>'name' order by h.created_at) from homes h where h.id in (select homes_of(w.person) from profile_members w where w.profile = p.id)), '[]'),
        'joined', case when p.open then p.created_at end, 'last', case when p.open then a.last end, 'posts', case when p.open then a.posts end) order by lower(title_of(p.id)))
      from profiles p left join lateral (select max(at) as last, count(*) filter (where at > now() - interval '30 days') as posts
        from (select created_at at from messages where profile = p.id union all select created_at from events where profile = p.id) x) a on true), '[]'),
    'log', coalesce((select jsonb_agg(to_jsonb(l) order by l.at desc) from (select id, by_name as by, action, about, copy, at from community_actions order by at desc limit 200) l), '[]'));
end $$;

-- 2. Photos that show an owner their home is fine. A cleaner or local manager adds them, or an owner does.
create table public.checks (
  id uuid primary key default gen_random_uuid(),
  home uuid not null references public.homes (id) on delete restrict, -- the photos have to be deleted first
  person uuid references auth.users (id) on delete set null,
  email text not null,
  note text not null default '' check (length(note) <= 1000),
  wrong boolean not null default false,
  created_at timestamptz not null default now(),
  sent_at timestamptz,     -- empty until they press Send
  settled_at timestamptz,  -- an owner has dealt with what was wrong
  dropped boolean not null default false
);
create index on public.checks (home, sent_at);
create table public.check_photos (
  id uuid primary key default gen_random_uuid(),
  check_id uuid not null references public.checks (id) on delete restrict,
  size int not null check (size between 1 and 8000000),
  ready boolean not null default false, -- true once the file is stored
  created_at timestamptz not null default clock_timestamp()
);
create index on public.check_photos (check_id);
alter table public.checks enable row level security;
alter table public.check_photos enable row level security;
revoke all on public.checks, public.check_photos from public, anon, authenticated;
grant all on public.checks, public.check_photos to service_role;

create function public.my_draft_check(p_id uuid) returns public.checks
language plpgsql security definer set search_path = public as $$
declare c checks;
begin
  select * into c from checks where id = p_id and person = auth.uid() and sent_at is null and not dropped and (home in (select my_homes()) or home in (select helper_homes())) for update;
  if c.id is null then raise exception 'These photos were already sent, or this home is no longer on your list. Refresh the page.'; end if;
  return c;
end $$;
create function public.start_check(p_home uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare i uuid;
begin
  if p_home is null or not (p_home in (select my_homes()) or p_home in (select helper_homes())) then raise exception 'That home is no longer on your list.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('check' || auth.uid()::text, 0));
  if (select count(*) from checks where person = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'That is a lot for one day. Please try again tomorrow.'; end if;
  insert into checks (home, person, email) values (p_home, auth.uid(), confirmed_email()) returning id into i;
  return i;
end $$;
create function public.add_check_photo(p_check uuid, p_size int) returns uuid
language plpgsql security definer set search_path = public as $$
declare c checks := my_draft_check(p_check); i uuid;
begin
  if (select count(*) from check_photos where check_id = c.id and (ready or created_at > now() - interval '10 minutes')) >= 8 then raise exception 'That is eight photos already.'; end if;
  if (select count(*) from check_photos where check_id = c.id) >= 30 then raise exception 'Too many tries. Please start again.'; end if;
  insert into check_photos (check_id, size) values (c.id, p_size) returning id into i;
  return i;
end $$;
create function public.keep_check_photo(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update check_photos p set ready = true from checks c where p.id = p_id and c.id = p.check_id and c.sent_at is null and not c.dropped;
  return found;
end $$;
create function public.send_check(p_id uuid, p_note text, p_wrong boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare c checks := my_draft_check(p_id); n text := trim(coalesce(p_note, ''));
begin
  if coalesce(p_wrong, false) and n = '' then raise exception 'Please say what is wrong.'; end if;
  if n = '' and not exists (select 1 from check_photos where check_id = c.id and ready) then raise exception 'Please add a photo or a note first.'; end if;
  update checks set note = n, wrong = coalesce(p_wrong, false), sent_at = now() where id = c.id;
  return c.id;
end $$;
create function public.check_card(c public.checks) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'home', c.home, 'by', c.email, 'me', c.person is not distinct from auth.uid(), 'note', c.note, 'wrong', c.wrong, 'at', c.sent_at, 'settled', c.settled_at is not null,
    'photos', coalesce((select jsonb_agg(p.id order by p.created_at, p.id) from check_photos p where p.check_id = c.id and p.ready), '[]'))
$$;
-- For the people who run the home.
create function public.home_checks(p_home uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(check_card(c) order by c.sent_at desc), '[]') from checks c where c.home = p_home and p_home in (select my_homes()) and c.sent_at is not null and not c.dropped
$$;
-- A helper sees only what they sent themselves, and only while they work there.
create function public.my_checks() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(check_card(c) order by c.sent_at desc), '[]') from checks c where c.person = auth.uid() and c.home in (select helper_homes()) and c.sent_at > now() - interval '30 days' and not c.dropped
$$;
create function public.open_check_photo(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from check_photos p join checks c on c.id = p.check_id where p.id = p_id and p.ready and not c.dropped and ((c.sent_at is not null and c.home in (select my_homes())) or (c.person = auth.uid() and c.home in (select helper_homes()))))
$$;
create function public.settle_check(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update checks set settled_at = case when p_on then now() end where id = p_id and sent_at is not null and not dropped and home in (select my_homes());
  if not found then raise exception 'That is no longer here.'; end if;
end $$;
create function public.drop_check(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update checks set dropped = true where id = p_id and (home in (select my_homes()) or (person = auth.uid() and home in (select helper_homes())));
  if not found then raise exception 'That is no longer here.'; end if;
end $$;
-- Photos to delete: taken back, never sent, or 90 days old. A problem nobody has dealt with is kept until they do.
create function public.checks_due() returns setof uuid
language plpgsql security definer set search_path = public as $$
begin
  delete from checks c where not exists (select 1 from check_photos where check_id = c.id) and (c.dropped or (c.sent_at is null and c.created_at < now() - interval '1 day') or (c.sent_at < now() - interval '90 days' and (not c.wrong or c.settled_at is not null)));
  return query select p.id from check_photos p join checks c on c.id = p.check_id
    where c.dropped or (not p.ready and p.created_at < now() - interval '1 hour') or (c.sent_at is null and c.created_at < now() - interval '1 day') or (c.sent_at < now() - interval '90 days' and (not c.wrong or c.settled_at is not null)) limit 200;
end $$;
create function public.check_photo_gone(p_id uuid) returns void
language sql security definer set search_path = public as $$ delete from check_photos where id = p_id $$;

-- 3. Reviews. Only a guest who asked for their stay on this site and has left can write one, from their own private page.
alter table public.bookings add typed boolean not null default false; -- typed in by an owner or read from a booking site, so no guest here can vouch for it
create function public.mark_typed() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.typed := case when tg_op = 'INSERT' then auth.uid() is not null or new.channel is not null else old.typed end; return new; end $$;
create trigger mark_typed before insert or update on public.bookings for each row execute function mark_typed();
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking uuid not null unique references public.bookings (id) on delete cascade,
  home uuid not null references public.homes (id) on delete cascade,
  first text not null check (length(first) between 1 and 40 and first = trim(first)),
  stayed date not null,
  words text not null check (length(words) between 10 and 1500 and words = trim(words)),
  reply text not null default '' check (length(reply) <= 1000),
  created_at timestamptz not null default now(),
  reported_at timestamptz,
  reported_why text not null default '' check (length(reported_why) <= 300),
  removed_at timestamptz, -- by us, only for breaking the rules, never for being unkind about the home
  removed_why text not null default '' check (length(removed_why) <= 300)
);
create index on public.reviews (home, stayed);
alter table public.reviews enable row level security;
revoke all on public.reviews from public, anon, authenticated;
create policy "reviews of my homes" on public.reviews for select to authenticated using (home in (select my_homes()));
grant select on public.reviews to authenticated;
grant all on public.reviews to service_role;
-- Owners hold the link to a guest's page, so taking a review down needs a second key, which only the guest is emailed.
create table public.review_keys (review uuid primary key references public.reviews (id) on delete cascade, key uuid not null unique default gen_random_uuid());
alter table public.review_keys enable row level security;
revoke all on public.review_keys from public, anon, authenticated;
grant all on public.review_keys to service_role;

create function public.may_review(b public.bookings) returns boolean
language sql stable security definer set search_path = public as $$
  select b.status = 'confirmed' and b.channel is null and not b.typed and coalesce(b.gift, '{}') = '{}' and coalesce(b.advisor, '{}') = '{}' and b.checkout between cabo_now()::date - 365 and cabo_now()::date
$$;
-- What the guest's page shows. Null when there is nothing to write and nothing was written.
create function public.my_review(p_key uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when r.id is not null then jsonb_build_object('first', r.first, 'words', r.words, 'reply', r.reply, 'removed', r.removed_why)
    when may_review(b) then jsonb_build_object('first', split_part(trim(b.name), ' ', 1), 'words', '', 'reply', '', 'removed', '') end
  from bookings b left join reviews r on r.booking = b.id where b.guest_key = p_key
$$;
create function public.leave_review(p_key uuid, p_first text, p_words text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; r uuid; k uuid;
begin
  select * into b from bookings where guest_key = p_key for update;
  if b.id is null or not may_review(b) then raise exception 'Only a guest who booked here and has left can write about their stay, within a year.'; end if;
  if exists (select 1 from reviews where booking = b.id) then raise exception 'You have already written about this stay. Refresh the page to see it.'; end if;
  if length(trim(coalesce(p_first, ''))) not between 1 and 40 then raise exception 'Please add your first name.'; end if;
  if length(trim(coalesce(p_words, ''))) not between 10 and 1500 then raise exception 'Please write a sentence or two, up to 1,500 letters.'; end if;
  insert into reviews (booking, home, first, stayed, words) values (b.id, b.home, trim(p_first), b.checkin, trim(p_words)) returning id into r;
  insert into review_keys (review) values (r) returning key into k;
  return jsonb_build_object('booking', b.id, 'key', k);
end $$;
create function public.drop_review(p_key uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from reviews r using review_keys k where k.review = r.id and k.key = p_key and r.removed_at is null;
  if not found then raise exception 'There is nothing here to take down.'; end if;
end $$;
create function public.reply_review(p_id uuid, p_reply text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if length(trim(coalesce(p_reply, ''))) > 1000 then raise exception 'Please keep it under 1,000 letters.'; end if;
  update reviews set reply = trim(coalesce(p_reply, '')) where id = p_id and removed_at is null and home in (select my_homes());
  if not found then raise exception 'That review is no longer here.'; end if;
end $$;
create function public.report_review(p_id uuid, p_why text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if length(trim(coalesce(p_why, ''))) not between 1 and 300 then raise exception 'Please tell us what is wrong with it.'; end if;
  update reviews set reported_at = now(), reported_why = trim(p_why) where id = p_id and removed_at is null and home in (select my_homes());
  if not found then raise exception 'That review is no longer here.'; end if;
end $$;
-- Ours: take one down and say why, or keep it and close the report.
create function public.judge_review(p_id uuid, p_remove boolean, p_why text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  perform need_team();
  if p_remove and length(trim(coalesce(p_why, ''))) not between 1 and 300 then raise exception 'Please say which rule it breaks. The owner and the guest can see this.'; end if;
  update reviews set reported_at = null, reported_why = '', removed_at = case when p_remove then now() end, removed_why = case when p_remove then trim(p_why) else '' end where id = p_id;
  if not found then raise exception 'That review is no longer here.'; end if;
end $$;
create or replace function public.public_home(h public.homes) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', h.id, 'slug', h.slug, 'settings', h.data,
    'blocks', coalesce((select jsonb_agg(jsonb_build_object('start', checkin, 'end', checkout) order by checkin) from bookings
      where home = h.id and checkout >= current_date - 1 and (status in ('confirmed','blocked') or (status = 'conflict' and channel is not null) or (status = 'hold' and hold_until > now()))), '[]'),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('first', r.first, 'month', to_char(r.stayed, 'YYYY-MM'), 'words', r.words, 'reply', r.reply) order by r.stayed desc, r.id)
      from (select * from reviews where home = h.id and removed_at is null order by stayed desc, id limit 30) r), '[]'))
$$;

-- 4. What a home costs to run, typed in by its owners for the yearly summary.
create table public.costs (
  id uuid primary key default gen_random_uuid(),
  home uuid not null references public.homes (id) on delete cascade,
  paid_on date not null check (paid_on between '2000-01-01' and '2100-01-01'),
  kind text not null check (length(kind) between 1 and 40),
  what text not null default '' check (length(what) <= 200),
  amount numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index on public.costs (home, paid_on);
alter table public.costs enable row level security;
revoke all on public.costs from public, anon, authenticated;
create policy "costs of my homes" on public.costs for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
grant select, insert, delete on public.costs to authenticated;
grant all on public.costs to service_role;

revoke execute on function public.local_list(), public.save_local(uuid, jsonb), public.remove_local(uuid), public.use_local(uuid, boolean), public.report_local(uuid, text),
  public.my_draft_check(uuid), public.start_check(uuid), public.add_check_photo(uuid, int), public.keep_check_photo(uuid), public.send_check(uuid, text, boolean), public.check_card(public.checks), public.home_checks(uuid), public.my_checks(),
  public.open_check_photo(uuid), public.settle_check(uuid, boolean), public.drop_check(uuid), public.checks_due(), public.check_photo_gone(uuid),
  public.mark_typed(), public.may_review(public.bookings), public.my_review(uuid), public.leave_review(uuid, text, text), public.drop_review(uuid), public.reply_review(uuid, text), public.report_review(uuid, text), public.judge_review(uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.local_list(), public.save_local(uuid, jsonb), public.remove_local(uuid), public.use_local(uuid, boolean), public.report_local(uuid, text),
  public.start_check(uuid), public.add_check_photo(uuid, int), public.send_check(uuid, text, boolean), public.home_checks(uuid), public.my_checks(), public.open_check_photo(uuid), public.settle_check(uuid, boolean), public.drop_check(uuid),
  public.reply_review(uuid, text), public.report_review(uuid, text), public.judge_review(uuid, boolean, text) to authenticated;
grant execute on function public.my_review(uuid), public.drop_review(uuid) to anon, authenticated;
grant execute on function public.keep_check_photo(uuid), public.checks_due(), public.check_photo_gone(uuid), public.leave_review(uuid, text, text) to service_role;
