-- An owner may offer only non-refundable stays (`noRefundOnly` in a home's settings). Their price stays the same, and each stay keeps the terms it was booked on.

create or replace function public.guard_no_refund() returns trigger language plpgsql set search_path = public as $$
begin
  if new.data ? 'noRefund' and (jsonb_typeof(new.data->'noRefund') <> 'number' or (new.data->>'noRefund')::numeric not between 0 and 50 or (new.data->>'noRefund')::numeric % 1 <> 0) then raise exception 'Choose a whole number from 0 to 50 for the non-refundable rate.'; end if;
  if new.data ? 'noRefundOnly' and jsonb_typeof(new.data->'noRefundOnly') <> 'boolean' then raise exception 'Choose yes or no for only non-refundable stays.'; end if;
  -- With one kind of stay there is nothing to take a % off for.
  if (new.data->>'noRefundOnly')::boolean then new.data := new.data || '{"noRefund": 0}'; end if;
  return new;
end $$;

-- "No refunds" is an owner's own choice, so booking may be open on it as well as on their own words. Otherwise as in 0030_safety_gaps.sql.
create or replace function public.open_booking() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce((new.data->>'sample')::boolean, false) or coalesce(new.data->'noRefundOnly' = 'true', false) or own_terms(new.data->>'cancellation') then return new; end if;
  if tg_op = 'UPDATE' then
    if not coalesce((old.data->>'sample')::boolean, false) then new.data := new.data || '{"sample": true}'; return new; end if;
  end if;
  raise exception 'Write your own cancellation terms first. Guests cannot book on empty or sample terms.';
end $$;

-- What a guest asks for or pays for here carries those terms, whichever link they came by.
create function public.only_no_refund() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.channel is null and new.status in ('request', 'hold') and exists (select 1 from homes where id = new.home and data->'noRefundOnly' = 'true') then
    new.no_refund := true; new.terms := no_refund_terms();
  end if;
  return new;
end $$;
create trigger only_no_refund before insert on public.bookings for each row execute function only_no_refund();
revoke execute on function public.only_no_refund() from public, anon, authenticated;
