-- Our fee when a guest finds a home here is 10%. New homes start at it, and we can still change it for one home under Setup.
alter table public.homes alter column direct_pct set default 10;
update public.homes set direct_pct = 10 where direct_pct = 0;
