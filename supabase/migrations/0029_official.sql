-- What the building itself asks for a home of the same size, typed in by the owner: the "official rate". It has its own table because guests can read a home's settings.
create table public.official_rates (
  id uuid primary key default gen_random_uuid(),
  home uuid not null references public.homes (id) on delete cascade,
  checkin date not null, checkout date not null,
  nightly numeric(10,2) not null check (nightly between 1 and 100000),
  seen_on date not null default ((now() at time zone 'America/Mazatlan')::date),
  created_at timestamptz not null default now(),
  check (checkout > checkin and checkout <= checkin + 60)
);
create index on public.official_rates (home, seen_on);
alter table public.official_rates enable row level security;
revoke all on public.official_rates from public, anon, authenticated;
create policy "official rates of my homes" on public.official_rates for all to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
grant select, delete on public.official_rates to authenticated;
grant insert (home, checkin, checkout, nightly) on public.official_rates to authenticated;
grant all on public.official_rates to service_role;
