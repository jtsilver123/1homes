-- Ways to reach an owner outside the community: phone, email, Instagram and so on. Each is for nobody, friends or any owner, and starts as nobody.

create function public.links_ok(l jsonb) returns boolean language sql immutable set search_path = public as $$
  select jsonb_typeof(l) = 'array' and jsonb_array_length(l) <= 7
    and not exists (select 1 from jsonb_array_elements(l) x where jsonb_typeof(x) <> 'object' or coalesce(x->>'kind', '') not in ('phone','whatsapp','email','instagram','facebook','linkedin','website')
      or coalesce(x->>'to', '') not in ('me','friends','owners') or length(coalesce(x->>'value', '')) not between 1 and 160)
    and (select count(*) = count(distinct x->>'kind') from jsonb_array_elements(l) x)
$$;
alter table public.profiles add links jsonb not null default '[]' check (links_ok(links));

-- As before, with the links the reader may see. Must match cardOf() in phase2/lib/community.ts.
create or replace function public.profile_card(p public.profiles, p_friend boolean) returns jsonb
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
    'links', coalesce((select jsonb_agg(jsonb_build_object('kind', l->>'kind', 'value', l->>'value') order by n) from jsonb_array_elements(p.links) with ordinality x(l, n) where l->>'to' = 'owners' or (l->>'to' = 'friends' and p_friend)), '[]'),
    'team', on_team(p.id))
$$;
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
    open = coalesce((p->>'open')::boolean, false), findable = coalesce((p->>'findable')::boolean, true), unit_to = coalesce(p->>'unit_to', 'friends'), links = coalesce(p->'links', links)
  where id = mine;
  update profile_members set first = case when p->>'kind' = 'couple' then trim(p->>'first') else '' end where person = auth.uid();
  insert into home_units (home, property, unit)
    select distinct on (u.home) u.home, coalesce(u.property, ''), trim(coalesce(u.unit, '')) from jsonb_to_recordset(coalesce(p->'units', '[]')) u(home uuid, property text, unit text) where u.home in (select homes_of(auth.uid()))
    -- We checked the unit when we approved them, so only we change it after that.
    on conflict (home) do update set property = excluded.property, unit = excluded.unit where home_units.unit = '' or is_admin();
end $$;
revoke execute on function public.links_ok(jsonb) from public, anon, authenticated;
