-- A credit with us for an owner who brings another owner in. It is promised with the invitation, earned when the new home's first stay is paid out,
-- and then comes off our fee, stay by stay, until it is used up. It is never paid out as money.
create table public.credit_terms (
  one boolean primary key default true check (one),
  amount numeric(10,2) check (amount between 1 and 100000) -- empty: we give no credit
);
insert into public.credit_terms default values;
create table public.credits (
  id uuid primary key default gen_random_uuid(),
  home uuid not null references public.homes (id) on delete cascade,        -- whose credit it is
  amount numeric(10,2) not null check (amount <> 0),                        -- above zero: given. Below: taken off our fee on a stay
  name text not null default '',                                            -- who they invited, as they wrote it
  from_home uuid unique references public.homes (id) on delete set null,    -- the home that joined: one credit each
  booking uuid unique references public.bookings (id) on delete cascade,    -- the stay whose fee it covered
  earned_at timestamptz,                                                    -- empty until the new home's first stay is paid out
  created_at timestamptz not null default now(),
  check ((amount > 0 and booking is null) or (amount < 0 and booking is not null and earned_at is not null))
);
create index on public.credits (home);
alter table public.credit_terms enable row level security;
alter table public.credits enable row level security;
revoke all on public.credit_terms, public.credits from public, anon, authenticated;
create policy "owners see the terms" on public.credit_terms for select to authenticated using (exists (select 1 from my_homes()));
create policy "we set the terms" on public.credit_terms for update to authenticated using (is_admin()) with check (is_admin());
create policy "see my credit" on public.credits for select to authenticated using (home in (select my_homes()));
grant select, update (amount) on public.credit_terms to authenticated;
grant select on public.credits to authenticated;

-- What was promised when the invitation was made still holds if we change the amount later.
alter table public.invites add credit numeric(10,2);
alter table public.applications add credit numeric(10,2), add credit_home uuid references public.homes (id) on delete set null, add credit_name text not null default '';
create function public.promise_credit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.credit := case when new.kind = 'owner' then (select amount from credit_terms) end;
  return new;
end $$;
create trigger promise_credit before insert on public.invites for each row execute function promise_credit();

create or replace function public.use_invite(p_key uuid, p_booking uuid default null, p_application uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare i invites;
begin
  select * into i from invites where key = p_key;
  if i.key is null then return; end if;
  if p_booking is not null and i.kind = 'guest' then update bookings set invite = i.key where id = p_booking and home = i.home; if not found then return; end if;
  elsif p_application is not null and i.kind = 'owner' then
    update applications set invited_by = i.sender || ', ' || (select data->'home'->>'name' from homes where id = i.home),
      credit = i.credit, credit_home = i.home, credit_name = i.name where id = p_application and status <> 'approved';
  else return; end if;
  update invites set used_at = coalesce(used_at, now()) where key = p_key;
end $$;

-- Approved: the inviter sees the credit waiting. The new home's first payout, so the first time we earn from it: the credit is theirs.
create function public.expect_credit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.credit > 0 and new.credit_home is not null and new.home is not null and new.credit_home <> new.home then
    insert into credits (home, amount, name, from_home) values (new.credit_home, new.credit, new.credit_name, new.home) on conflict (from_home) do nothing;
  end if;
  return new;
end $$;
create trigger expect_credit after update of status on public.applications for each row when (new.status = 'approved' and old.status <> 'approved') execute function expect_credit();
create function public.earn_credit() returns trigger
language plpgsql security definer set search_path = public as $$
begin update credits set earned_at = now() where from_home = new.home and earned_at is null; return new; end $$;
create trigger earn_credit after insert on public.payouts for each row execute function earn_credit();

-- The payout keeps our whole fee less the credit in `our_fee`, and the credit beside it.
alter table public.payouts add credit numeric(12,2) not null default 0 check (credit >= 0);
-- Sets credit aside for one stay's fee just before it is paid out. Asking again for the same stay gives the same answer, never a second helping.
create function public.take_credit(p_booking uuid, p_fee numeric) returns numeric
language plpgsql security definer set search_path = public as $$
declare h uuid := (select home from bookings where id = p_booking); had numeric; n numeric;
begin
  perform 1 from homes where id = h for update; -- one payout at a time for each home
  -- Credit set aside for a stay that then fell through goes back first.
  delete from credits c using bookings b where c.home = h and c.booking = b.id and b.id <> p_booking and b.status <> 'confirmed' and not exists (select 1 from payouts where booking = b.id);
  select -amount into had from credits where booking = p_booking;
  n := least(greatest(p_fee, 0), coalesce(had, (select sum(amount) from credits where home = h and earned_at is not null), 0));
  if had is not null then
    if n > 0 then update credits set amount = -n where booking = p_booking; else delete from credits where booking = p_booking; end if;
  elsif n > 0 then insert into credits (home, amount, booking, earned_at) values (h, -n, p_booking, now()); end if;
  return greatest(n, 0);
end $$;
revoke execute on function public.promise_credit(), public.expect_credit(), public.earn_credit(), public.take_credit(uuid, numeric) from public, anon, authenticated;
grant execute on function public.take_credit(uuid, numeric) to service_role;
