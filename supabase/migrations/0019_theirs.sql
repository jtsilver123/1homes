-- We are software for owners, not their property manager. So: guests an owner brings are free, the people an owner hires get their own small page,
-- and an owner can send a guest a reply from here.

-- 1. A guest the owner brought costs them nothing with us.
alter table public.bookings add sent boolean not null default false; -- came through the owner's own link, was typed in by them, or is their guest coming back

create or replace function public.guard_booking() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.channel is not null and not exists (select 1 from channels c where c.id = new.channel and c.home = new.home) then raise exception 'That channel belongs to another home.'; end if;
  if tg_op = 'INSERT' then
    -- auth.uid() is empty when our server saves a guest's own booking.
    new.sent := auth.uid() is not null or (new.channel is null and new.email <> '' and exists (
      select 1 from bookings b where b.home = new.home and b.sent and b.channel is null and b.status = 'confirmed' and b.checkout <= cabo_now()::date and lower(b.email) = lower(new.email)));
    select case when new.channel is null and not new.sent then direct_pct else 0 end into new.our_pct from homes where id = new.home;
    if not is_us() then new.card_paid := 0; new.stripe_session := null; new.refunded_at := null; end if;
    return new;
  end if;
  if new.home <> old.home then raise exception 'A stay cannot move to another home.'; end if;
  if old.status = 'cancelled' and new.status = 'confirmed' and coalesce((to_jsonb(old)->>'withdrawn')::boolean, false) then raise exception 'The guest took this request back.'; end if;
  if not is_us() then new.card_paid := old.card_paid; new.stripe_session := old.stripe_session; new.refunded_at := old.refunded_at; new.our_pct := old.our_pct; new.sent := old.sent; end if;
  if new.channel is distinct from old.channel and old.card_paid > 0 then raise exception 'This stay was paid here, so its source cannot change.'; end if;
  if new.channel is distinct from old.channel or new.sent is distinct from old.sent then
    select case when new.channel is null and not new.sent then direct_pct else 0 end into new.our_pct from homes where id = new.home;
  end if;
  return new;
end $$;

-- As before, and the stay is marked as the owner's own guest. A link passed on by a guest counts when that guest was theirs.
create or replace function public.use_invite(p_key uuid, p_booking uuid default null, p_application uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare i invites;
begin
  select * into i from invites where key = p_key;
  if i.key is null then return; end if;
  if p_booking is not null and i.kind = 'guest' then
    update bookings set invite = i.key, sent = sent or i.from_stay is null or exists (select 1 from bookings f where f.id = i.from_stay and f.sent) where id = p_booking and home = i.home;
    if not found then return; end if;
  elsif p_application is not null and i.kind = 'owner' then
    update applications set invited_by = i.sender || ', ' || (select data->'home'->>'name' from homes where id = i.home),
      credit = i.credit, credit_home = i.home, credit_name = i.name where id = p_application and status <> 'approved';
  else return; end if;
  update invites set used_at = coalesce(used_at, now()) where key = p_key;
end $$;
-- The owner's general link to their home has no key of its own. Our server calls this when a guest came through it.
create function public.sent_by_owner(p_booking uuid) returns void
language sql security definer set search_path = public as $$ update bookings set sent = true where id = p_booking and channel is null and card_paid = 0 $$;

-- 2. Helpers: the cleaner or local manager an owner hires. They see jobs and dates, and nothing else.
create table public.helpers (
  home uuid not null references public.homes (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  created_at timestamptz not null default now(),
  primary key (home, email)
);
alter table public.helpers enable row level security;
revoke all on public.helpers from public, anon, authenticated;
create policy "see my helpers" on public.helpers for select to authenticated using (home in (select my_homes()));
create policy "remove my helpers" on public.helpers for delete to authenticated using (home in (select main_homes()));
grant select, delete on public.helpers to authenticated;
grant all on public.helpers to service_role;

-- Whose job is it? Writing to guests and booking the cleaner start as the owner's; work in the home starts as the helper's.
alter table public.tasks add helper boolean;
create function public.whose_job() returns trigger language plpgsql set search_path = public as $$
begin new.helper := coalesce(new.helper, new.name !~* '^(send|book|thank)'); return new; end $$;
create trigger whose_job before insert or update on public.tasks for each row execute function whose_job();
update public.tasks set helper = null;
alter table public.tasks alter helper set not null;

create function public.add_helper(p_home uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email));
begin
  perform 1 from homes where id = p_home for update;
  if exists (select 1 from owners where home = p_home and email = e) then raise exception 'That person is an owner of this home, so they already see everything.'; end if;
  if exists (select 1 from helpers where home = p_home and email = e) then raise exception 'That person is already on your list.'; end if;
  if (select count(*) from helpers where home = p_home) >= 6 then raise exception 'A home can have up to 6 helpers. Remove one first.'; end if;
  insert into helpers (home, email) values (p_home, e);
end $$;
-- An owner added later no longer needs the smaller page.
create function public.not_both() returns trigger language plpgsql security definer set search_path = public as $$
begin delete from helpers where home = new.home and email = new.email; return new; end $$;
create trigger not_both after insert on public.owners for each row execute function not_both();

create function public.helper_homes() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if assistant_client() is not null then return; end if;
  return query select h.home from helpers h join auth.users u on lower(u.email) = h.email where u.id = auth.uid() and u.email_confirmed_at is not null;
end $$;
-- Everything a helper may see. No names, contact details, messages, prices, door codes or where a stay was booked.
create function public.helper_board() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := cabo_now()::date; mine uuid[] := array(select helper_homes());
begin
  return jsonb_build_object('today', d,
    'homes', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.data->'home'->>'name') order by h.created_at) from homes h where h.id = any(mine)), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'home', t.home, 'name', t.name, 'anchor', t.anchor, 'days', t.days, 'sort', t.sort) order by t.sort) from tasks t where t.home = any(mine) and t.helper), '[]'),
    'done', coalesce((select jsonb_agg(jsonb_build_object('booking', x.booking, 'task', x.task)) from task_done x join tasks t on t.id = x.task join bookings b on b.id = x.booking where t.home = any(mine) and t.helper and b.checkout >= d - 14), '[]'),
    'stays', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'home', b.home, 'checkin', b.checkin, 'checkout', b.checkout, 'guests', case when b.status = 'confirmed' then b.guests end, 'owners', b.status = 'blocked') order by b.checkin, b.id)
      from bookings b where b.home = any(mine) and b.checkout >= d - 14 and b.checkin <= d + 90 and (b.status = 'confirmed' or (b.status = 'blocked' and b.name = 'Owner stay'))), '[]'));
end $$;
create function public.helper_tick(p_booking uuid, p_task uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bookings b join tasks t on t.home = b.home where b.id = p_booking and t.id = p_task and t.helper and b.status = 'confirmed' and b.checkout >= cabo_now()::date - 14 and b.home in (select helper_homes())) then
    raise exception 'That job is no longer on your list.';
  end if;
  if p_on then insert into task_done (booking, task) values (p_booking, p_task) on conflict do nothing;
  else delete from task_done where booking = p_booking and task = p_task; end if;
end $$;

-- 3. Replies an owner sent a guest from here, so both owners can see what was said.
create table public.letters (
  id uuid primary key default gen_random_uuid(),
  booking uuid not null references public.bookings (id) on delete cascade,
  home uuid not null references public.homes (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  sent_at timestamptz -- empty when the email did not go
);
create index on public.letters (home, created_at);
create index on public.letters (booking);
alter table public.letters enable row level security;
revoke all on public.letters from public, anon, authenticated;
create policy "what we wrote" on public.letters for select to authenticated using (sent_at is not null and home in (select my_homes()));
grant select on public.letters to authenticated;
grant all on public.letters to service_role;
-- Saved before it is sent, so nothing goes out without a record and nobody can use this to send mail in bulk.
create function public.write_letter(p_booking uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid; k uuid;
begin
  select home into h from bookings where id = p_booking and email <> '' and channel is null and status not in ('blocked','expired','hold');
  if h is null then raise exception 'You can write from here only to a guest who booked direct and left an email.'; end if;
  perform 1 from homes where id = h for update;
  if length(trim(coalesce(p_body, ''))) not between 1 and 5000 then raise exception 'Please write something first, up to 5,000 letters.'; end if;
  if exists (select 1 from letters where booking = p_booking and body = trim(p_body) and created_at > now() - interval '10 minutes' and sent_at is not null) then raise exception 'You just sent them this.'; end if;
  if (select count(*) from letters where home = h and created_at > now() - interval '1 day') >= 40 then raise exception 'That is a lot of emails for one day. Please use your own email for now.'; end if;
  insert into letters (booking, home, body) values (p_booking, h, trim(p_body)) returning id into k;
  return k;
end $$;

revoke execute on function public.sent_by_owner(uuid), public.whose_job(), public.add_helper(uuid, text), public.not_both(), public.helper_homes(), public.helper_board(), public.helper_tick(uuid, uuid, boolean), public.write_letter(uuid, text) from public, anon, authenticated;
grant execute on function public.helper_board(), public.helper_tick(uuid, uuid, boolean) to authenticated;
grant execute on function public.sent_by_owner(uuid), public.add_helper(uuid, text), public.write_letter(uuid, text) to service_role;
