-- Messages show when the other side has seen them, and either side can react to what the other wrote. Neither sends an email.
alter table public.letters add read_at timestamptz, add reaction text not null default '' check (reaction in ('', 'love', 'like', 'smile', 'cheer', 'thanks'));

-- An owner of the home opened the conversation. Our team looking in does not count as the owner having seen it.
create function public.saw_letters(p_booking uuid) returns void
language sql security definer set search_path = public as $$
  update letters set read_at = now() where booking = p_booking and from_guest and not to_team and read_at is null and assistant_client() is null
    and home in (select o.home from owners o join auth.users u on lower(u.email) = o.email where u.id = auth.uid() and u.email_confirmed_at is not null);
$$;
-- A reaction is an answer too, so the message no longer waits for one.
create function public.react(p_letter uuid, p_mark text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update letters set reaction = p_mark, seen_at = case when p_mark = '' then seen_at else coalesce(seen_at, now()) end where id = p_letter and from_guest and not to_team and home in (select my_homes());
  if not found then raise exception 'That message is no longer here.'; end if;
end $$;

-- What a guest may see of the owners' side: never what we wrote about a travel advisor's stay.
create function public.guest_letters(p_key uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select l.id from letters l join bookings b on b.id = l.booking where b.guest_key = p_key and not l.from_guest and l.sent_at is not null and b.channel is null and coalesce(b.advisor->>'name', '') = '' and b.checkout >= cabo_now()::date - 30;
$$;
create function public.guest_saw(p_key uuid) returns void
language sql security definer set search_path = public as $$ update letters set read_at = now() where read_at is null and id in (select guest_letters(p_key)); $$;
create function public.guest_react(p_key uuid, p_letter uuid, p_mark text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update letters set reaction = p_mark, read_at = coalesce(read_at, now()) where id = p_letter and id in (select guest_letters(p_key));
  if not found then raise exception 'That message is no longer here.'; end if;
end $$;

create or replace function public.guest_stay(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := guest_stay_quiet(p_key); b bookings; w boolean; agent boolean;
begin
  if r is null then return null; end if;
  select * into b from bookings where guest_key = p_key;
  w := hides_contact(b); agent := coalesce(b.advisor->>'name', '') <> '';
  return r || jsonb_build_object('hidden', w,
    'write', b.channel is null and not b.held and b.email <> '' and b.status not in ('blocked','expired','hold') and b.checkout >= cabo_now()::date - 30 and (w or not agent),
    'asked', case when b.channel is null and not b.typed and not agent and trim(b.message) <> '' then jsonb_build_object('body', b.message, 'at', b.created_at) end,
    'said', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'body', l.body, 'at', l.sent_at, 'team', l.to_team, 'ours', not l.from_guest, 'read', l.read_at is not null, 'reaction', l.reaction) order by l.created_at desc)
      from letters l where l.booking = b.id and l.sent_at is not null and (l.from_guest or not agent)), '[]'));
end $$;
revoke execute on function public.saw_letters(uuid), public.react(uuid, text), public.guest_letters(uuid), public.guest_saw(uuid), public.guest_react(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.saw_letters(uuid), public.react(uuid, text) to authenticated;
grant execute on function public.guest_saw(uuid), public.guest_react(uuid, uuid, text) to anon, authenticated, service_role;
