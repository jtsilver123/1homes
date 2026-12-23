-- Email alerts. alerted_at stops the same news being sent twice.
alter table public.bookings add alerted_at timestamptz;
alter table public.channels add alerted_at timestamptz;

-- Where alerts go: each owner's sign-in email.
create function public.owner_emails() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select jsonb_agg(u.email) from auth.users u join admins a on a.user_id = u.id where u.email is not null), '[]');
end $$;
revoke execute on function public.owner_emails() from public, anon, authenticated;
grant execute on function public.owner_emails() to service_role;
