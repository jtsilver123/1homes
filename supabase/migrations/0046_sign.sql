-- Signing takes a tap or two: the guest's booking is filled in at the top of the agreement, and their name is ready to sign with.
-- What they sign is the booking and the owner's words together, kept as they were. lib/agreement.ts (`filled`) writes the same words for the preview.
create function public.to_sign(b public.bookings) returns text
language sql stable security definer set search_path = public as $$
  select concat_ws(E'\n', 'Your booking',
    case when coalesce(b.advisor->>'name', '') = '' then 'Guest: ' || trim(b.name) end,
    'Home: ' || coalesce(h.data->'home'->>'name', ''),
    'Dates: ' || to_char(b.checkin, 'FMMonth FMDD, YYYY') || ' to ' || to_char(b.checkout, 'FMMonth FMDD, YYYY'),
    'Guests: ' || b.guests,
    case when b.gift->>'from' is not null then 'Price: none, this stay is a gift'
      else 'Total price: $' || to_char(b.total, case when b.total = trunc(b.total) then 'FM999,999,990' else 'FM999,999,990.00' end) end,
    case when b.deposit > 0 then 'Damage deposit: up to $' || to_char(b.deposit, 'FM999,999,990') end) || E'\n\n' || (h.data->'agreement'->>'text')
  from homes h where h.id = b.home
$$;
revoke execute on function public.to_sign(public.bookings) from public, anon, authenticated;

create or replace function public.sign_stay(p_key uuid, p_name text, p_words text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; t text;
begin
  select * into b from bookings where guest_key = p_key and status = 'confirmed' and needs_sign and not held for update;
  if b.id is null or b.checkout < cabo_now()::date then raise exception 'There is nothing to sign here.'; end if;
  if exists (select 1 from signed where booking = b.id) then raise exception 'This is already signed. Refresh the page to see it.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 3 and 120 or trim(p_name) !~ '\S\s+\S' then raise exception 'Please type your full name.'; end if;
  t := to_sign(b);
  if t is null or p_words is distinct from t then raise exception 'Your booking or the agreement has just changed. Refresh the page and read it again.'; end if;
  insert into signed (booking, home, name, words) values (b.id, b.home, trim(p_name), t);
end $$;

-- The guest's page as in 0044, with the agreement filled in while it waits for them. `who` is the name ready to sign with. A travel advisor's client types theirs.
create or replace function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := guest_stay_quiet(p_key); b bookings; w boolean; agent boolean;
begin
  if r is null then return null; end if;
  select * into b from bookings where guest_key = p_key;
  w := hides_contact(b); agent := coalesce(b.advisor->>'name', '') <> '';
  if r->'agreement'->>'name' = '' then
    r := jsonb_set(r, '{agreement}', (r->'agreement') || jsonb_build_object('text', to_sign(b), 'who', case when agent then '' else trim(b.name) end));
  end if;
  return r || jsonb_build_object('hidden', w,
    'write', b.channel is null and not b.held and b.email <> '' and b.status not in ('blocked','expired','hold') and b.checkout >= cabo_now()::date - 30 and (w or not agent),
    'asked', case when b.channel is null and not b.typed and not agent and trim(b.message) <> '' then jsonb_build_object('body', b.message, 'at', b.created_at) end,
    'said', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'body', l.body, 'at', l.sent_at, 'ours', not l.from_guest, 'read', l.read_at is not null, 'reaction', l.reaction) order by l.created_at desc)
      from letters l where l.booking = b.id and l.sent_at is not null and not l.to_team and (l.from_guest or not agent)), '[]'));
end $$;
