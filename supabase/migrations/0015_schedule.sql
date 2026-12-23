-- An owner's private calendar link: when their home is open, theirs, or has a guest. Google or Apple Calendar reads it.
-- One link for each person, and it stops working by itself when they no longer have the home.
create table public.schedule_links (
  home uuid not null references public.homes (id) on delete cascade,
  person uuid not null references auth.users (id) on delete cascade,
  key uuid not null unique default gen_random_uuid(),
  primary key (home, person)
);
alter table public.schedule_links enable row level security;
revoke all on public.schedule_links from public, anon, authenticated;

-- My link for this home. `p_fresh` replaces it, so the old one stops.
create function public.my_schedule_link(p_home uuid, p_fresh boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare k uuid;
begin
  if p_home not in (select my_homes()) then raise exception 'That home was not found.'; end if;
  insert into schedule_links (home, person) values (p_home, auth.uid())
    on conflict (home, person) do update set key = case when p_fresh then gen_random_uuid() else schedule_links.key end returning key into k;
  return k;
end $$;

-- No names, amounts or notes: the link leaves our site, so it says only what kind of stay it is.
create function public.export_schedule(p_key uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', h.data->'home'->>'name', 'stays', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'start', b.checkin, 'end', b.checkout,
      'kind', case when b.status = 'blocked' then case when b.name = 'Owner stay' then 'us' else 'closed' end when b.status = 'hold' then 'held' when b.gift <> '{}' then 'gift' else 'guest' end, 'from', c.name) order by b.checkin)
    from bookings b left join channels c on c.id = b.channel where b.home = h.id and b.checkout >= current_date - 90
      and (b.status in ('confirmed','blocked') or (b.status = 'conflict' and b.channel is not null) or (b.status = 'hold' and b.hold_until > now()))), '[]'))
  from schedule_links l join homes h on h.id = l.home
  where l.key = p_key and (h.id in (select homes_of(l.person)) or exists (select 1 from admins where user_id = l.person))
$$;
revoke execute on function public.my_schedule_link(uuid, boolean), public.export_schedule(uuid) from public, anon, authenticated;
grant execute on function public.my_schedule_link(uuid, boolean) to authenticated;
grant execute on function public.export_schedule(uuid) to service_role;
