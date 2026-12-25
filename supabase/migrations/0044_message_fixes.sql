-- Fixes from the message audit.

-- Our ready-made emails ("your payment has arrived") say so, instead of us guessing from their words. An owner's own words that hold a link still count as an answer.
alter table public.letters add auto boolean not null default false;
create or replace function public.answered_letters() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.from_guest and not new.auto and new.sent_at is not null and (tg_op = 'INSERT' or old.sent_at is null) then
    update letters set seen_at = now() where booking = new.booking and from_guest and seen_at is null and created_at <= new.created_at;
  end if;
  return null;
end $$;

-- Seen, and "No reply needed", reach only as far as the newest message that was on screen. One that came meanwhile stays new.
drop function public.guest_saw(uuid); drop function public.saw_letters(uuid); drop function public.heard(uuid);
create function public.guest_saw(p_key uuid, p_letter uuid) returns void
language sql security definer set search_path = public as $$
  update letters set read_at = now() where read_at is null and id in (select guest_letters(p_key)) and sent_at <= (select l.sent_at from letters l where l.id = p_letter and l.id in (select guest_letters(p_key)));
$$;
create function public.saw_letters(p_letter uuid) returns void
language sql security definer set search_path = public as $$
  update letters l set read_at = now() from letters n where n.id = p_letter and l.booking = n.booking and l.created_at <= n.created_at and l.from_guest and not l.to_team and l.read_at is null and assistant_client() is null
    and l.home in (select o.home from owners o join auth.users u on lower(u.email) = o.email where u.id = auth.uid() and u.email_confirmed_at is not null);
$$;
create function public.heard(p_letter uuid) returns void
language sql security definer set search_path = public as $$
  update letters l set seen_at = now() from letters n where n.id = p_letter and l.booking = n.booking and l.created_at <= n.created_at and l.home in (select my_homes()) and l.from_guest and not l.to_team and l.seen_at is null;
$$;

-- What a guest tells our team in private stays off their page, because the owners can open that page too.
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
    'said', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'body', l.body, 'at', l.sent_at, 'ours', not l.from_guest, 'read', l.read_at is not null, 'reaction', l.reaction) order by l.created_at desc)
      from letters l where l.booking = b.id and l.sent_at is not null and not l.to_team and (l.from_guest or not agent)), '[]'));
end $$;

-- A long conversation must never stop a guest from saying that they have paid, so those are counted apart. lib/howtopay.ts writes the same words.
create function public.says_sent(t text) returns boolean language sql immutable as $$ select t ~ '^I have sent \$[\d,.]*\d\.$' $$;
create or replace function public.guest_write(p_key uuid, p_body text, p_team boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; t text := trim(coalesce(p_body, ''));
begin
  select * into b from bookings where guest_key = p_key and channel is null and not held and status not in ('blocked','expired','hold') for update;
  if b.id is null or b.checkout < cabo_now()::date - 30 then raise exception 'You can no longer write from this page.'; end if;
  if length(t) not between 2 and 2000 then raise exception 'Please write something first, up to 2,000 letters.'; end if;
  if (select count(*) from letters where booking = b.id and from_guest and says_sent(body) = says_sent(t) and created_at > now() - interval '1 day') >= (case when says_sent(t) then 10 else 20 end) then raise exception 'That is a lot of messages for one day. Please try again tomorrow.'; end if;
  if not p_team and hides_contact(b) then t := no_contacts(t); end if;
  insert into letters (booking, home, body, from_guest, to_team, sent_at) values (b.id, b.home, t, true, p_team, now());
  return jsonb_build_object('id', b.id, 'body', t);
end $$;

-- An owner's assistant hears that guests are waiting for an answer: which stays and how many messages, not the words.
alter function public.assistant_read(uuid) rename to assistant_before_messages;
create function public.assistant_read(p_home uuid) returns jsonb language sql security definer set search_path = public as $$
  select assistant_before_messages(p_home) || jsonb_build_object('waiting', coalesce((select jsonb_agg(jsonb_build_object('stay', w.booking, 'messages', w.n)) from
    (select booking, count(*) n from letters where home = p_home and from_guest and not to_team and seen_at is null and not says_sent(body) group by booking) w), '[]'));
$$;
revoke execute on function public.guest_saw(uuid, uuid), public.saw_letters(uuid), public.heard(uuid), public.says_sent(text), public.assistant_before_messages(uuid), public.assistant_read(uuid) from public, anon, authenticated;
grant execute on function public.saw_letters(uuid), public.heard(uuid), public.assistant_read(uuid) to authenticated;
grant execute on function public.guest_saw(uuid, uuid) to anon, authenticated, service_role;
