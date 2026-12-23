-- Checklist: the jobs every sold stay needs, whichever channel it came from.
-- Due dates follow the stay, so a moved or cancelled stay needs no clean-up here.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  anchor text not null check (anchor in ('checkin','checkout')),
  days int not null default 0 check (days between -60 and 60), -- before (-) or after (+) the anchor day
  sort int not null default 0,
  created_at timestamptz not null default now()
);
-- One row per finished job, so two people ticking at once cannot undo each other.
create table public.task_done (
  booking uuid not null references public.bookings (id) on delete cascade,
  task uuid not null references public.tasks (id) on delete cascade,
  done_at timestamptz not null default now(),
  primary key (booking, task)
);
alter table public.tasks enable row level security;
alter table public.task_done enable row level security;
revoke all on public.tasks, public.task_done from anon;
create policy "owners manage tasks" on public.tasks for all to authenticated using (is_admin()) with check (is_admin());
create policy "owners tick tasks" on public.task_done for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.tasks, public.task_done to authenticated, service_role;

insert into public.tasks (name, anchor, days, sort) values
  ('Send arrival details to the guest', 'checkin', -7, 1),
  ('Book the cleaner for departure day', 'checkin', -7, 2),
  ('Check the home, pool and air conditioning', 'checkin', -1, 3),
  ('Stock water, coffee and toiletries', 'checkin', -1, 4),
  ('Clean the home and change the linens', 'checkout', 0, 5),
  ('Check for damage and lost items', 'checkout', 0, 6),
  ('Thank the guest and ask for a review', 'checkout', 1, 7);
