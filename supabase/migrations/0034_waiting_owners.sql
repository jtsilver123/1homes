-- Who has been added to a home but has not signed in yet, so the list can say so and the email can be sent again.
-- An address counts as signed in once Google or an emailed link has confirmed it.
create function public.waiting_owners() returns table (home uuid, email text) language sql stable security definer set search_path = public as $$
  select o.home, o.email from owners o where o.home in (select my_homes())
    and not exists (select 1 from auth.users u where lower(u.email) = o.email and u.email_confirmed_at is not null)
$$;
revoke all on function public.waiting_owners() from public, anon;
grant execute on function public.waiting_owners() to authenticated;
