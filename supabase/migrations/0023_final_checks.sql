-- Found in the last review before going live. Each part closes a way round a rule we already had.

-- How to pay the owner belongs to the main owner who wrote it. A new main owner starts with it empty, as with the bank.
create or replace function public.guard_pay() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.home <> old.home then raise exception 'A guide stays with its home.'; end if;
  if auth.uid() is null or current_setting('app.new_main', true) = 'on' or new.pay = (case when tg_op = 'UPDATE' then old.pay else '' end) then return new; end if;
  if not exists (select 1 from owners o join auth.users u on lower(u.email) = lower(o.email) where o.home = new.home and o.main and u.id = auth.uid() and u.email_confirmed_at is not null) then
    raise exception 'Only the main owner can change how guests pay you.';
  end if;
  return new;
end $$;
create or replace function public.make_main(p_home uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_home not in (select main_homes()) then raise exception 'Only the main owner or our team can change that.'; end if;
  if not exists (select 1 from owners where home = p_home and email = p_email) then raise exception 'That person is not an owner of this home.'; end if;
  if not exists (select 1 from owners where home = p_home and email = p_email and main) then
    -- Payouts and guests must never keep paying the last main owner.
    perform set_config('app.new_main', 'on', true);
    update homes set stripe_account = null, payouts_on = false where id = p_home;
    update guides set pay = '' where home = p_home and pay <> '';
    perform set_config('app.new_main', '', true);
  end if;
  update owners set main = false where home = p_home and main;
  update owners set main = true where home = p_home and email = p_email;
end $$;

-- Reviews and payouts wait for a stay to happen. Moving its dates into the past does not make it happen sooner, so the dates it had are kept here until they pass.
alter table public.bookings add real_in date, add real_out date;
create function public.watch_stay() returns trigger language plpgsql security definer set search_path = public as $$
declare d date := cabo_now()::date;
begin
  if tg_op = 'INSERT' then
    new.real_in := null; new.real_out := null;
    -- Dates held while someone pays by card. Without a limit, one person could hold the whole calendar.
    if new.status = 'hold' and not new.held and new.channel is null then
      perform pg_advisory_xact_lock(hashtext('card holds'));
      if (select count(*) from bookings where status = 'hold' and not held and hold_until > now() and email = new.email) >= 2 then raise exception 'You already have two stays waiting for payment. Please finish one, or try again in half an hour.'; end if;
      if (select count(*) from bookings where hold_until is not null and not held and created_at > now() - interval '1 day' and email = new.email) >= 6
        or (select count(*) from bookings where hold_until is not null and not held and created_at > now() - interval '1 day' and home = new.home) >= 30 then raise exception 'We cannot take another card booking just now. Please try again tomorrow, or write to the owners.'; end if;
    end if;
    return new;
  end if;
  new.real_in := case when new.checkin = old.checkin then old.real_in when new.checkin <= d then greatest(old.real_in, old.checkin) end;
  new.real_out := case when new.checkout = old.checkout then old.real_out when new.checkout < d then greatest(old.real_out, old.checkout) end;
  -- A double booking that was settled and happens again is news again.
  if old.status = 'conflict' and new.status <> 'conflict' and new.channel is not null then new.alerted_at := null; end if;
  return new;
end $$;
create trigger watch_stay before insert or update on public.bookings for each row execute function watch_stay();
create or replace function public.may_review(b public.bookings) returns boolean
language sql stable security definer set search_path = public as $$
  select b.status = 'confirmed' and b.channel is null and not b.typed and coalesce(b.gift, '{}') = '{}' and coalesce(b.advisor, '{}') = '{}' and b.checkout between cabo_now()::date - 365 and cabo_now()::date
    and greatest(b.real_in, b.real_out, b.checkout) <= cabo_now()::date
$$;

-- One home's broken photo list must never take down the page that shows every home.
create function public.guard_page() returns trigger language plpgsql security definer set search_path = public as $$
declare h jsonb := new.data->'home';
begin
  if h is not null and (jsonb_typeof(h) <> 'object' or jsonb_typeof(coalesce(h->'photos', '[]')) <> 'array') then raise exception 'That page could not be saved. Please refresh and try again.'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(h->'photos', '[]')) x where jsonb_typeof(x) <> 'object') then raise exception 'That page could not be saved. Please refresh and try again.'; end if;
  return new;
end $$;
create trigger guard_page before insert or update of data on public.homes for each row execute function guard_page();
revoke execute on function public.watch_stay(), public.guard_page() from public, anon, authenticated;
