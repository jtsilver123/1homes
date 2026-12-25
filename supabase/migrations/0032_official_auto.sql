-- The building's own price, now looked up by itself once a week. `auto` marks those; the owner can still type one in.
alter table public.official_rates add column auto boolean not null default false;

-- Saves what our server found, and clears its own old ones.
create function public.save_official(p_home uuid, p_rows jsonb) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from official_rates where home = p_home and auto and seen_on < (now() at time zone 'America/Mazatlan')::date - 60;
  insert into official_rates (home, checkin, checkout, nightly, auto)
    select p_home, (r->>'checkin')::date, (r->>'checkout')::date, (r->>'nightly')::numeric, true from jsonb_array_elements(p_rows) r;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.save_official(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_official(uuid, jsonb) to service_role;

-- More sample seasons and holidays for the first home, only while its prices are still samples and its seasons are the ones we started with.
-- On days two seasons share, the one listed first counts, so holidays come first.
update public.homes set data = data || '{"seasons": [
  {"name": "Christmas and New Year", "from": "12-20", "to": "01-04", "rate": 3200, "minNights": 7},
  {"name": "Presidents’ week", "from": "02-12", "to": "02-22", "rate": 2250, "minNights": 4},
  {"name": "Spring break and Easter", "from": "03-08", "to": "04-20", "rate": 2250, "minNights": 4},
  {"name": "Thanksgiving week", "from": "11-20", "to": "11-30", "rate": 2000, "minNights": 4},
  {"name": "High season", "from": "01-05", "to": "04-30", "rate": 1950, "minNights": 4},
  {"name": "Early December", "from": "12-01", "to": "12-19", "rate": 1650, "minNights": 4},
  {"name": "Summer", "from": "06-01", "to": "08-14", "rate": 1350, "minNights": 4},
  {"name": "Late summer", "from": "08-15", "to": "10-10", "rate": 1200, "minNights": 4}
]}'::jsonb
where data->'sample' = 'true' and data->'seasons' = '[
  {"name": "Festive", "from": "12-20", "to": "01-04", "rate": 3200, "minNights": 7},
  {"name": "High season", "from": "01-05", "to": "04-30", "rate": 1950, "minNights": 4}
]'::jsonb;

-- The third bedroom has two queens.
update public.homes set data = replace(replace(data::text, 'Two king rooms and a third with two doubles.', 'Two king rooms and a third with two queens.'), 'Two double beds, for kids or for friends.', 'Two queen beds, for kids or for friends.')::jsonb
where data->'home'->>'plan' = 'medano-residence';
