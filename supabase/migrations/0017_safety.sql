-- Every card payment we have been told about, so none is counted twice and a second one on the same stay is noticed.
create table public.payments (session text primary key, booking uuid not null, amount numeric(12,2) not null, created_at timestamptz not null default now());
create table public.application_sends (person uuid not null, at timestamptz not null default now());
alter table public.payments enable row level security;
alter table public.application_sends enable row level security;
revoke all on public.payments, public.application_sends from public, anon, authenticated;
insert into public.payments (session, booking, amount) select stripe_session, id, card_paid from public.bookings where stripe_session is not null and card_paid > 0 on conflict do nothing;

-- The payment page a guest has open, so pressing Pay again returns to it.
alter table public.bookings add open_session text;
create function public.guard_session() returns trigger language plpgsql security definer set search_path = public as $$
begin if not is_us() then new.open_session := case when tg_op = 'UPDATE' then old.open_session end; end if; return new; end $$;
create trigger guard_session before insert or update on public.bookings for each row execute function guard_session();

-- A stay is cancelled, never deleted, so money is never left without a record.
revoke delete on public.bookings from authenticated;
revoke all on public.bookings, public.admins from anon;
revoke all on public.admins from authenticated;

-- New Supabase projects give our server nothing by default, so what it reads is said here.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
revoke all on public.community_actions from service_role; -- the record of what we removed is never edited
grant usage on all sequences in schema public to service_role;
grant execute on function public.guest_stay(uuid) to service_role;
revoke execute on function public.guard_session() from public, anon, authenticated;
