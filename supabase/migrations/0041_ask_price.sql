-- Prices on request (`askPrice` in a home's settings). Guests ask for dates and see no price until an owner says yes with one. It never applies where guests pay by card straight away.

create function public.price_hidden(s jsonb) returns boolean language sql immutable as $$
  select coalesce(s->'askPrice' = 'true', false) and not coalesce(s->'instantBook' = 'true', false) $$;
-- The settings anyone may read. The same as publicSettings() in lib/site.ts.
create function public.public_settings(s jsonb) returns jsonb language sql immutable set search_path = public as $$
  select case when price_hidden(s) then s || jsonb_build_object('baseRate', 0, 'cleaningFee', 0, 'noRefund', 0,
    'seasons', coalesce((select jsonb_agg(e || '{"rate": 0}' order by o) from jsonb_array_elements(s->'seasons') with ordinality t(e, o)), '[]')) else s end $$;

create or replace function public.public_home(h public.homes) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', h.id, 'slug', h.slug, 'settings', public_settings(h.data),
    'blocks', coalesce((select jsonb_agg(jsonb_build_object('start', checkin, 'end', checkout) order by checkin) from bookings
      where home = h.id and checkout >= current_date - 1 and (status in ('confirmed','blocked') or (status = 'conflict' and channel is not null) or (status = 'hold' and hold_until > now()))), '[]'),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('first', r.first, 'month', to_char(r.stayed, 'YYYY-MM'), 'words', r.words, 'reply', r.reply) order by r.stayed desc, r.id)
      from (select * from reviews where home = h.id and removed_at is null order by stayed desc, id limit 30) r), '[]'))
$$;

-- A guest's own page and the answer to their request leave the price out until an owner has said yes.
alter function public.guest_stay(uuid) rename to guest_stay_all;
create function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := guest_stay_all(p_key);
begin
  if exists (select 1 from bookings b join homes h on h.id = b.home where b.guest_key = p_key and b.channel is null and b.paid = 0 and price_hidden(h.data) and (b.status in ('request','declined','expired') or b.withdrawn)) then
    r := r || '{"total": null}';
  end if;
  return r;
end $$;
alter function public.request_stay(uuid, date, date, int, text, text, text, text, uuid, boolean) rename to request_stay_all;
create function public.request_stay(p_home uuid, p_in date, p_out date, p_guests int, p_name text, p_email text, p_phone text default '', p_message text default '', p_invite uuid default null, p_no_refund boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb := request_stay_all(p_home, p_in, p_out, p_guests, p_name, p_email, p_phone, p_message, p_invite, p_no_refund);
begin
  return case when (select price_hidden(data) from homes where id = p_home) then r - 'total' else r end;
end $$;
revoke execute on function public.price_hidden(jsonb), public.public_settings(jsonb), public.guest_stay_all(uuid), public.guest_stay(uuid), public.request_stay_all(uuid, date, date, int, text, text, text, text, uuid, boolean), public.request_stay(uuid, date, date, int, text, text, text, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.guest_stay(uuid) to anon, authenticated, service_role;
grant execute on function public.request_stay(uuid, date, date, int, text, text, text, text, uuid, boolean) to service_role;
