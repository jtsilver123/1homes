-- Guests an owner sends pay that owner directly, so their money never passes through us. Guests who find a home here still pay by card.

-- How to pay the owner, in their own words. Shown only to their own guest, once the stay is confirmed and until it is marked as paid.
alter table public.guides add pay text not null default '' check (length(pay) <= 600);

-- Whoever can change these words can change where a guest sends money, so only the main owner may, as with the bank.
create function public.guard_pay() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.pay = (case when tg_op = 'UPDATE' then old.pay else '' end) then return new; end if;
  if not exists (select 1 from owners o join auth.users u on lower(u.email) = lower(o.email) where o.home = new.home and o.main and u.id = auth.uid() and u.email_confirmed_at is not null) then
    raise exception 'Only the main owner can change how guests pay you.';
  end if;
  return new;
end $$;
create trigger guard_pay before insert or update on public.guides for each row execute function guard_pay();
revoke execute on function public.guard_pay() from public, anon, authenticated;

-- As before, with no card payment for an owner's own guest, and how to pay the owner instead.
create or replace function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings; h homes; d date := cabo_now()::date; sure boolean; ours boolean; locked boolean; again boolean;
begin
  select * into b from bookings where guest_key = p_key and status <> 'blocked' and not held;
  if b.id is null then return null; end if;
  select * into h from homes where id = b.home; sure := b.status = 'confirmed';
  -- How to get in stays hidden until a stay booked here is paid for. Other sites take the payment themselves.
  locked := sure and b.channel is null and b.total > b.paid and exists (select 1 from guides g where g.home = b.home and g.entry <> '');
  ours := sure and b.channel is null and b.advisor = '{}' and h.status = 'live' and d >= b.checkin;
  again := ours and b.gift = '{}' and d >= b.checkout
    and not exists (select 1 from bookings x where x.home = b.home and (x.status in ('confirmed','blocked') or (x.status = 'conflict' and x.channel is not null) or (x.status = 'hold' and x.hold_until > now())) and x.stay && daterange(b.checkin + 364, b.checkout + 364));
  -- Offer it only if it could be booked: next year's minimum stay may be longer.
  if again then begin perform quote(b.home, b.checkin + 364, b.checkout + 364, coalesce(b.guests, 1), null, false); exception when raise_exception then again := false; end; end if;
  return jsonb_build_object('status', case when b.status = 'hold' and b.hold_until < now() then 'expired' else b.status end, 'checkin', b.checkin, 'checkout', b.checkout, 'guests', b.guests, 'today', d,
    'name', case when sure and b.uid is null and b.advisor = '{}' then split_part(trim(b.name), ' ', 1) else '' end,
    'direct', b.channel is null, 'total', case when b.channel is null and b.gift = '{}' then b.total end, 'paid', case when b.channel is null and b.gift = '{}' then b.paid end, 'gift', nullif(b.gift, '{}'),
    'taxed', coalesce((h.data->>'taxRate')::numeric, 0) > 0, 'withdrawn', b.withdrawn,
    'payable', not b.sent and ((b.status = 'hold' and b.hold_until > now() and b.paid = 0) or sure and b.channel is null and b.card_paid = 0 and b.total > b.paid and b.checkout >= d and coalesce((h.data->>'payOnline')::boolean, false) and not coalesce((h.data->>'sample')::boolean, true)),
    -- An owner's own guest pays the owner, never us. `pay` is how, in the owner's words.
    'theirs', b.sent and b.channel is null, 'pay', case when sure and b.sent and b.channel is null and b.gift = '{}' and b.total > b.paid then coalesce((select g.pay from guides g where g.home = b.home), '') else '' end,
    'trip', case when sure then b.trip else '{}'::jsonb end,
    'slug', case when h.status = 'live' then h.slug end, 'home', h.data->'home', 'email', h.data->>'contactEmail', 'cancellation', h.data->>'cancellation',
    'opens', b.checkin - 7,
    'share', ours,
    'again', case when again then jsonb_build_object('in', b.checkin + 364, 'out', b.checkout + 364) end,
    'locked', locked,
    'guide', case when sure and d between b.checkin - 7 and b.checkout then (select to_jsonb(g) - 'home' - 'pay' || case when locked then '{"entry": ""}'::jsonb else '{}'::jsonb end from guides g where g.home = b.home) end);
end $$;
