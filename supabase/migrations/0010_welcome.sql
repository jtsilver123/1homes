-- The guest's own page, the welcome guide behind it, invitations, and a main and second owner for each home.

-- What a guest tells the owners before they arrive.
alter table public.bookings add trip jsonb not null default '{}';

-- Private notes for guests, such as the address and how to get in. Kept apart from homes.data, which anyone may read.
create table public.guides (
  home uuid primary key references public.homes (id) on delete cascade,
  address text not null default '' check (length(address) <= 300),
  entry text not null default '' check (length(entry) <= 1000),
  wifi text not null default '' check (length(wifi) <= 200),
  help text not null default '' check (length(help) <= 300),
  tips text not null default '' check (length(tips) <= 2000)
);
alter table public.guides enable row level security;
revoke all on public.guides from anon, authenticated;
create policy "write my guide" on public.guides for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
grant select, insert, update on public.guides to authenticated;

-- Opened with the private key in a guest's link. Before a stay is confirmed it repeats nothing anyone typed.
create function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings; h homes; d date := cabo_now()::date; sure boolean;
begin
  select * into b from bookings where guest_key = p_key and status <> 'blocked';
  if b.id is null then return null; end if;
  select * into h from homes where id = b.home; sure := b.status = 'confirmed';
  return jsonb_build_object('status', b.status, 'checkin', b.checkin, 'checkout', b.checkout, 'guests', b.guests, 'today', d,
    'name', case when sure and b.uid is null then split_part(trim(b.name), ' ', 1) else '' end,
    'direct', b.channel is null, 'total', case when b.channel is null then b.total end, 'paid', case when b.channel is null then b.paid end,
    'trip', case when sure then b.trip else '{}'::jsonb end,
    'slug', case when h.status = 'live' then h.slug end, 'home', h.data->'home', 'email', h.data->>'contactEmail', 'cancellation', h.data->>'cancellation',
    'opens', b.checkin - 7,
    'guide', case when sure and d between b.checkin - 7 and b.checkout then (select to_jsonb(g) - 'home' from guides g where g.home = b.home) end);
end $$;
create function public.guest_note(p_key uuid, p_trip jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare t jsonb := jsonb_build_object('arriving', trim(coalesce(p_trip->>'arriving', '')), 'occasion', trim(coalesce(p_trip->>'occasion', '')), 'wishes', trim(coalesce(p_trip->>'wishes', '')));
begin
  if length(t->>'arriving') > 200 or length(t->>'occasion') > 200 or length(t->>'wishes') > 1000 then raise exception 'That is a little too long.'; end if;
  update bookings set trip = t where guest_key = p_key and status = 'confirmed' and checkout >= cabo_now()::date;
  if not found then raise exception 'This stay can no longer be changed here.'; end if;
end $$;

-- An invitation from an owner: a guest to book direct, or another owner to list. It opens a page and grants nothing.
create table public.invites (
  key uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('guest','owner')),
  home uuid not null references public.homes (id) on delete cascade,
  person uuid default auth.uid(),
  sender text not null check (length(trim(sender)) between 1 and 80),
  name text not null check (length(trim(name)) between 1 and 80),
  note text not null default '' check (length(note) <= 600),
  checkin date, checkout date,
  opened_at timestamptz, used_at timestamptz,
  created_at timestamptz not null default now(),
  check ((checkin is null) = (checkout is null) and (checkin is null or checkout > checkin))
);
create index on public.invites (home, created_at);
alter table public.invites enable row level security;
revoke all on public.invites from anon, authenticated;
create policy "see my invitations" on public.invites for select to authenticated using (home in (select my_homes()));
create policy "send my invitations" on public.invites for insert to authenticated with check (home in (select my_homes()) and person = auth.uid());
create policy "withdraw my invitations" on public.invites for delete to authenticated using (home in (select my_homes()));
grant select, delete, insert (kind, home, sender, name, note, checkin, checkout) on public.invites to authenticated;
grant select, update on public.invites to service_role;
create function public.limit_invites() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from invites where home = new.home and created_at > now() - interval '1 day') >= 30 then raise exception 'That is plenty of invitations for one day. Please try again tomorrow.'; end if;
  if new.kind = 'guest' and not exists (select 1 from homes where id = new.home and status = 'live') then raise exception 'Guests can be invited once this home is live.'; end if;
  return new;
end $$;
create trigger limit_invites before insert on public.invites for each row execute function limit_invites();

alter table public.bookings add invite uuid references public.invites (key) on delete set null;
alter table public.applications add invited_by text not null default '';

create function public.open_invite(p_key uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i invites; h homes;
begin
  update invites set opened_at = coalesce(opened_at, now()) where key = p_key and created_at > now() - interval '180 days' returning * into i;
  if i.key is null then return null; end if;
  select * into h from homes where id = i.home;
  if i.kind = 'guest' and h.status <> 'live' then return null; end if;
  return jsonb_build_object('kind', i.kind, 'sender', i.sender, 'name', i.name, 'note', i.note, 'checkin', i.checkin, 'checkout', i.checkout, 'slug', h.slug,
    'home', case when h.status = 'live' then jsonb_build_object('name', h.data->'home'->>'name', 'photo', h.data->'home'->'photos'->0->>'src') end);
end $$;
-- Our server calls this after a request or application arrives through an invitation.
create function public.use_invite(p_key uuid, p_booking uuid default null, p_application uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare i invites;
begin
  select * into i from invites where key = p_key;
  if i.key is null then return; end if;
  if p_booking is not null and i.kind = 'guest' then update bookings set invite = i.key where id = p_booking and home = i.home; if not found then return; end if;
  elsif p_application is not null and i.kind = 'owner' then
    update applications set invited_by = i.sender || ', ' || (select data->'home'->>'name' from homes where id = i.home) where id = p_application;
  else return; end if;
  update invites set used_at = coalesce(used_at, now()) where key = p_key;
end $$;

-- Every home with owners has exactly one main owner, who cannot be removed until someone else takes over. The second owner, often their partner, runs the home too; the main owner looks after the bank and who has access.
alter table public.owners add main boolean not null default false;
update public.owners o set main = true where (home, email) in (select distinct on (home) home, email from public.owners order by home, created_at, email);
create unique index one_main_owner on public.owners (home) where main;
create function public.first_is_main() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.main := not exists (select 1 from owners where home = new.home and main); return new; end $$;
create trigger first_is_main before insert on public.owners for each row execute function first_is_main();

-- The homes whose bank and access this person looks after.
create function public.main_homes() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if is_admin() then return query select id from homes;
  else return query select o.home from owners o join auth.users u on lower(u.email) = o.email where o.main and u.id = auth.uid() and u.email_confirmed_at is not null;
  end if;
end $$;
-- Superadmins may add anyone. A main owner may add one other person. Called by our server, which checks who is asking.
create function public.add_owner(p_home uuid, p_email text, p_team boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from homes where id = p_home for update;
  if not p_team and (select count(*) from owners where home = p_home) >= 2 then raise exception 'This home already has two owners. Remove the second one first, or ask a Superadmin.'; end if;
  insert into owners (home, email) values (p_home, lower(trim(p_email)));
end $$;
create function public.make_main(p_home uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_home not in (select main_homes()) then raise exception 'Only the main owner or a Superadmin can change that.'; end if;
  if not exists (select 1 from owners where home = p_home and email = p_email) then raise exception 'That person is not an owner of this home.'; end if;
  if not exists (select 1 from owners where home = p_home and email = p_email and main) then
    -- Payouts must never keep going to the last main owner's bank.
    perform set_config('app.new_main', 'on', true);
    update homes set stripe_account = null, payouts_on = false where id = p_home;
    perform set_config('app.new_main', '', true);
  end if;
  update owners set main = false where home = p_home and main;
  update owners set main = true where home = p_home and email = p_email;
end $$;
drop policy "superadmins manage owners" on public.owners;
create policy "superadmins add owners" on public.owners for insert to authenticated with check (is_admin());
create policy "remove an owner" on public.owners for delete to authenticated using (not main and home in (select main_homes()));
-- After an owner leaves, a profile shared with a co-owner of that home is no longer shared.
create function public.owner_left() returns trigger
language plpgsql security definer set search_path = public as $$
declare gone uuid := (select id from auth.users where lower(email) = old.email limit 1); shared uuid;
begin
  if gone is not null and not exists (select 1 from admins where user_id = gone) then
    select profile into shared from profile_members where person = gone;
    if exists (select 1 from profile_members where profile = shared and person <> gone)
      and not exists (select 1 from profile_members m, homes_of(m.person) h where m.profile = shared and m.person <> gone and h in (select homes_of(gone))) then
      delete from profile_members where person = gone;
    end if;
  end if;
  return null;
end $$;
create trigger owner_left after delete on public.owners for each row execute function owner_left();

revoke execute on function public.guest_stay(uuid), public.guest_note(uuid, jsonb), public.open_invite(uuid), public.use_invite(uuid, uuid, uuid), public.limit_invites(), public.first_is_main(),
  public.main_homes(), public.add_owner(uuid, text, boolean), public.make_main(uuid, text), public.owner_left() from public, anon, authenticated;
grant execute on function public.guest_stay(uuid), public.guest_note(uuid, jsonb), public.open_invite(uuid) to anon, authenticated;
grant execute on function public.main_homes(), public.make_main(uuid, text) to authenticated;
grant execute on function public.use_invite(uuid, uuid, uuid), public.add_owner(uuid, text, boolean) to service_role;
