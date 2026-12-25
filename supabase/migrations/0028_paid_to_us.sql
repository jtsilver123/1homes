-- Phase 1A: before card payment is on, guests who find our own home pay us directly, by Zelle, Venmo or bank transfer. Their page says how, once we say yes and they have signed.
-- Turning on card payment (phase 1B) hides it again by itself. A stay with a fee on it never shows it, so in phase 2 nobody is sent around us.
create or replace function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := stay_terms(p_key); b bookings; w boolean; card boolean;
begin
  if r is null then return null; end if;
  select * into b from bookings where guest_key = p_key; w := hides_contact(b);
  card := coalesce((select (h.data->>'payOnline')::boolean from homes h where h.id = b.home), false);
  if not card and b.status = 'confirmed' and b.channel is null and not b.sent and b.our_pct = 0 and b.gift = '{}' and b.total > b.paid and coalesce(r->'agreement'->>'name', 'none') <> '' then
    r := r || jsonb_build_object('pay', coalesce((select g.pay from guides g where g.home = b.home), ''));
  end if;
  return r || jsonb_build_object('email', case when w then '' else r->>'email' end, 'write', w and b.status not in ('hold','expired') and b.checkout >= cabo_now()::date,
    'found', b.our_pct > 0 and b.channel is null and not b.sent and card,
    'said', coalesce((select jsonb_agg(jsonb_build_object('body', l.body, 'at', l.sent_at, 'team', l.to_team) order by l.created_at desc) from letters l where l.booking = b.id and l.from_guest), '[]'));
end $$;
