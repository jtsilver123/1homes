-- The community opens once someone owns a home other than our first, so nobody is welcomed into an empty room.
create function public.community_open() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from owners o join homes h on h.id = o.home where h.id <> (select id from homes order by created_at, id limit 1))
$$;
revoke execute on function public.community_open() from public, anon;
grant execute on function public.community_open() to authenticated;
