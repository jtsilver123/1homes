-- What the building adds to its own nightly price: `service`, its service charge, and `full_price`, what its guest pays a night in all, tax included.
-- Without them its price looks lower than it is.
alter table public.official_rates add column service numeric(10,2) not null default 0 check (service between 0 and 100000),
  add column full_price numeric(10,2) check (full_price between 1 and 200000);

create or replace function public.save_official(p_home uuid, p_rows jsonb) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from official_rates where home = p_home and auto and seen_on < (now() at time zone 'America/Mazatlan')::date - 60;
  insert into official_rates (home, checkin, checkout, nightly, service, full_price, auto)
    select p_home, (r->>'checkin')::date, (r->>'checkout')::date, (r->>'nightly')::numeric, coalesce((r->>'service')::numeric, 0), (r->>'full')::numeric, true from jsonb_array_elements(p_rows) r;
  get diagnostics n = row_count;
  return n;
end $$;

-- The home takes the site's name, unless its owners have already given it another.
update public.homes set slug = 'cabo-private-stays', data = jsonb_set(data, '{home,name}', '"Cabo Private Stays"')
where slug = 'medano-residence' and data->'home'->>'name' = 'Médano Residence';
