-- Owners who ask to list a home or join the community. Only our server writes them and only we read them.
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  place text not null default '' check (length(place) <= 200),
  wants text not null check (wants in ('rent','community','both')),
  note text not null default '' check (length(note) <= 2000),
  created_at timestamptz not null default now()
);
alter table public.applications enable row level security;
revoke all on public.applications from anon, authenticated;
create policy "we read applications" on public.applications for select to authenticated using (is_admin());
create policy "we clear applications" on public.applications for delete to authenticated using (is_admin());
grant select, delete on public.applications to authenticated;

create function public.apply(p_name text, p_email text, p_place text, p_wants text, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare i uuid;
begin
  if length(trim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'Please add your name.'; end if;
  if coalesce(p_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then raise exception 'Please add a valid email.'; end if;
  if coalesce(p_wants,'') not in ('rent','community','both') then raise exception 'Please choose what you would like to do.'; end if;
  if length(coalesce(p_place,'')) > 200 or length(coalesce(p_note,'')) > 2000 then raise exception 'That message is too long.'; end if;
  if (select count(*) from applications where created_at > now() - interval '1 day') >= 40
     or (select count(*) from applications where lower(email) = lower(trim(p_email)) and created_at > now() - interval '1 day') >= 3 then
    raise exception 'We already have your details. We will be in touch.';
  end if;
  insert into applications (name, email, place, wants, note) values (trim(p_name), lower(trim(p_email)), trim(coalesce(p_place,'')), p_wants, trim(coalesce(p_note,''))) returning id into i;
  return i;
end $$;
-- Our own addresses, for alerts about no particular home.
create function public.team_emails() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin return coalesce((select jsonb_agg(u.email) from auth.users u join admins a on a.user_id = u.id where u.email is not null), '[]'); end $$;
revoke execute on function public.apply(text, text, text, text, text), public.team_emails() from public, anon, authenticated;
grant execute on function public.apply(text, text, text, text, text), public.team_emails() to service_role;
