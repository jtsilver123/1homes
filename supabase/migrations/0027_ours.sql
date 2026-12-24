-- The first home belongs to the people who run this site. Its card payments arrive in their own Stripe account, so there is no fee to take and nothing to pay out.
-- No one else's home is ever marked this way: `ours` in a home's settings can only be set by us.
create function public.guard_ours() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_us() and new.data->'ours' is distinct from old.data->'ours' then raise exception 'Only our team can change that.'; end if;
  return new;
end $$;
create trigger guard_ours before update of data on public.homes for each row execute function guard_ours();
revoke execute on function public.guard_ours() from public, anon, authenticated;
update public.homes set direct_pct = 0, data = data || '{"ours": true}' where slug = 'medano-residence';

-- Contact details wait only where a fee is at stake. With no fee on a stay there is nothing to protect, so its owners see their guest at once.
create or replace function public.hides_contact(b public.bookings) returns boolean
language sql stable security definer set search_path = public as $$
  select b.our_pct > 0 and b.channel is null and not b.sent and not b.typed and not b.held and b.status <> 'blocked' and b.card_paid = 0
    and not (b.status = 'confirmed' and (greatest(b.real_in, b.checkin) <= cabo_now()::date or not coalesce((select (h.data->>'payOnline')::boolean from homes h where h.id = b.home), false)))
$$;
-- "Our team" on the guest's page means someone other than the owners, so that note shows only where there is a fee.
create or replace function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := stay_terms(p_key); b bookings; w boolean;
begin
  if r is null then return null; end if;
  select * into b from bookings where guest_key = p_key; w := hides_contact(b);
  return r || jsonb_build_object('email', case when w then '' else r->>'email' end, 'write', w and b.status not in ('hold','expired') and b.checkout >= cabo_now()::date,
    'found', b.our_pct > 0 and b.channel is null and not b.sent and coalesce((select (h.data->>'payOnline')::boolean from homes h where h.id = b.home), false),
    'said', coalesce((select jsonb_agg(jsonb_build_object('body', l.body, 'at', l.sent_at, 'team', l.to_team) order by l.created_at desc) from letters l where l.booking = b.id and l.from_guest), '[]'));
end $$;
