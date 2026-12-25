-- The AI helper, and an owner's own assistant, can do more of the day's work: change a price, write in a stay from another site,
-- say that a guest's money came, and answer a guest. Each is still described first, then made once, exactly as described (0018).
-- How guests pay, the bank, door codes, terms, who has access and cancelling a booked stay are left to the site itself.

alter table public.assistant_asks drop constraint assistant_asks_kind_check;
alter table public.assistant_asks add constraint assistant_asks_kind_check check (kind in ('approve','decline','close','open','tick','rate','add','paid','letter'));

create function public.dollars(n numeric) returns text language sql immutable set search_path = '' as $$ select '$' || to_char(n, case when n = trunc(n) then 'FM999,999,990' else 'FM999,999,990.00' end) $$;

-- What the building asks, so prices can be talked about beside it. The rest is as before.
alter function public.assistant_read(uuid) rename to assistant_records;
create function public.assistant_read(p_home uuid) returns jsonb language sql security definer set search_path = public as $$
  select assistant_records(p_home) || jsonb_build_object(
    'official', coalesce((select jsonb_agg(to_jsonb(o) - 'created_by' order by o.checkin) from official_rates o where o.home = p_home), '[]'),
    'rule', (select to_jsonb(r) - 'home' from rate_rules r where r.home = p_home))
$$;

alter function public.assistant_check(uuid, text, jsonb) rename to assistant_check_first;
create function public.assistant_check(p_home uuid, p_kind text, p jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare b bookings; h homes; c channels; s jsonb; a date; z date; n numeric; was numeric; m int; left_ numeric; words text; nights_ text := ''; again text := ''; who text;
begin
  if p_kind not in ('rate','add','paid','letter') then return assistant_check_first(p_home, p_kind, p); end if;
  select * into h from homes where id = p_home;
  if p_kind = 'rate' then
    n := (p->>'price')::numeric; m := (p->>'min_nights')::int; words := nullif(trim(coalesce(p->>'season', '')), '');
    if words is not null then
      select e into s from jsonb_array_elements(h.data->'seasons') e where lower(e->>'name') = lower(words) limit 1;
      if s is null then raise exception 'There is no season with that name. New seasons are added on the site, under Prices.'; end if;
      was := (s->>'rate')::numeric;
    else was := (h.data->>'baseRate')::numeric; end if;
    if n is null and m is null then raise exception 'Say the new price a night.'; end if;
    if n is not null and (n <> trunc(n) or n < 1) then raise exception 'Give the price in whole dollars.'; end if;
    if n > was * 1.5 or n < was * 0.5 then raise exception 'That moves the price by more than half. Please make a change that big on the site, under Prices.'; end if;
    if m is not null and m not between 1 and 60 then raise exception 'The shortest stay is from 1 to 60 nights.'; end if;
    if m is not null then nights_ := format('%s to %s nights or more', case when n is null then format('Set the shortest stay for %s', coalesce(s->>'name', 'the usual price')) else ', and the shortest stay' end, m); end if;
    if n is not null and exists (select 1 from rate_rules r where r.home = p_home and r.keep) then again := ' Your prices also follow the building each week, so it may move again.'; end if;
    return case when n is null then '' else format('Change %s from %s to %s a night', coalesce(s->>'name', 'your usual price'), dollars(was), dollars(n)) end || nights_ || '.' || again;
  elsif p_kind = 'add' then
    a := (p->>'from')::date; z := (p->>'to')::date; n := coalesce((p->>'total')::numeric, 0); m := (p->>'guests')::int; words := trim(coalesce(p->>'site', '')); who := no_contacts(trim(coalesce(p->>'guest', '')));
    if a is null or z is null or z <= a then raise exception 'The last day must be after the first.'; end if;
    if z <= cabo_now()::date then raise exception 'That stay is already over. Add it on the site if you need it.'; end if;
    if z - a > 180 or n < 0 or n > 1000000 or m not between 1 and 20 then raise exception 'Check the dates, guests and price.'; end if;
    if words <> '' and lower(words) not in ('direct', 'us') then
      select * into c from channels where home = p_home and lower(name) = lower(words) limit 1;
      if c.id is null then raise exception 'Say where it was booked: %, or direct.', (select string_agg(name, ', ' order by sort) from channels where home = p_home); end if;
    elsif who = '' then raise exception 'Say the guest’s name.'; end if;
    if length(who) > 120 then raise exception 'That name is too long.'; end if;
    if exists (select 1 from bookings x where x.home = p_home and x.stay && daterange(a, z) and (x.status in ('confirmed','blocked') or (x.status = 'conflict' and x.channel is not null) or (x.status = 'hold' and coalesce(x.hold_until, 'infinity') > now()))) then raise exception 'Some of those nights are already taken.'; end if;
    return format('Add a stay%s, booked %s, %s to %s%s%s. Nobody is emailed.', case when who = '' then '' else ' for ' || who end, case when c.id is null then 'with you directly' else 'on ' || c.name end, to_char(a, 'FMMonth FMDD'), to_char(z, 'FMMonth FMDD, YYYY'), case when m is null then '' else format(', %s guests', m) end, case when n > 0 then ', ' || dollars(n) else ', with no price yet' end);
  end if;
  select * into b from bookings where id = (p->>'stay')::uuid and home = p_home;
  if b.id is null then raise exception 'That stay was not found.'; end if;
  who := no_contacts(b.name);
  if p_kind = 'letter' then
    words := trim(coalesce(p->>'words', ''));
    if b.channel is not null or b.email = '' or b.status in ('blocked','expired','hold') then raise exception 'You can write from here only to a guest who booked direct and left an email.'; end if;
    if coalesce(h.data->>'contactEmail', '') = '' then raise exception 'Add a contact email under Booking rules first, so guests can reply.'; end if;
    if length(words) not between 1 and 3000 then raise exception 'Write something first, up to 3,000 letters.'; end if;
    if hides_contact(b) and no_contacts(words) <> words then raise exception 'Leave out phone numbers and email addresses for now.'; end if;
    return format('Email %s: “%s”', who, words);
  end if;
  -- Money that came straight to the owner. Card payments mark themselves.
  left_ := b.total - b.paid; n := coalesce((p->>'amount')::numeric, left_);
  if b.status <> 'confirmed' or b.channel is not null or b.gift <> '{}' then raise exception 'Only a booked, direct stay can be marked as paid.'; end if;
  if not b.sent and (coalesce((h.data->>'payOnline')::boolean, false) or b.our_pct > 0 or b.card_paid > 0) then raise exception 'This guest pays by card, which marks itself.'; end if;
  if left_ <= 0 then raise exception 'That stay is already paid in full.'; end if;
  if n <= 0 or n > left_ or n <> round(n, 2) then raise exception 'They still owe %, so the amount must be that or less.', dollars(left_); end if;
  return format('Mark %s from %s as arrived, for %s to %s. %s%s', dollars(n), who, to_char(b.checkin, 'FMMonth FMDD'), to_char(b.checkout, 'FMMonth FMDD, YYYY'), case when n = left_ then 'That is paid in full.' else dollars(left_ - n) || ' is then still to come.' end,
    case when b.email <> '' and coalesce((h.data->>'ours')::boolean, false) then ' They get an email.' else '' end);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then raise exception 'That was not understood. Check the dates, the amount and the stay.';
end $$;

create or replace function public.assistant_ask(p_home uuid, p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assistants := assistant_now(); s text; k uuid;
begin
  if not a.changes then raise exception 'The owner lets this assistant read only. They can change that on this site, under Ask.'; end if;
  if p_home is null or p_home not in (select assistant_reach()) then raise exception 'That home was not found.'; end if;
  if p_kind is null or p_kind not in ('approve','decline','close','open','tick','rate','add','paid','letter') then raise exception 'That change is made on the site itself.'; end if;
  if (select count(*) from assistant_asks where person = a.person and created_at > now() - interval '1 hour') >= 60 then raise exception 'That is a lot of changes. Please wait an hour, or make them on the site.'; end if;
  s := assistant_check(p_home, p_kind, p_args);
  delete from assistant_asks where person = a.person and done_at is null and created_at < now() - interval '1 day';
  insert into assistant_asks (person, client, name, home, kind, args, says) values (a.person, a.client, a.name, p_home, p_kind, p_args, s) returning code into k;
  return jsonb_build_object('code', k, 'says', s);
end $$;

create or replace function public.assistant_do(p_code uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assistants := assistant_now(); q assistant_asks; n int; k uuid; b bookings; c channels; season text; was jsonb; amount numeric; letter uuid;
begin
  select * into q from assistant_asks where code = p_code and person = a.person and client = a.client for update;
  if q.code is null then raise exception 'That change was not found. Please ask for it again.'; end if;
  if q.done_at is not null then raise exception 'That change was already made.'; end if;
  if not a.changes then raise exception 'The owner lets this assistant read only. They can change that on this site, under Ask.'; end if;
  if q.created_at < now() - interval '15 minutes' then raise exception 'That was a while ago. Please ask for it again.'; end if;
  if q.home not in (select assistant_reach()) then raise exception 'That home was not found.'; end if;
  -- Held still, so a price or an amount cannot move between the check and the change.
  if q.kind in ('rate','paid') then perform 1 from homes where id = q.home for update; perform 1 from bookings where id = (q.args->>'stay')::uuid for update; end if;
  if assistant_check(q.home, q.kind, q.args) <> q.says then raise exception 'That has changed since. Please ask for it again.'; end if;
  k := (q.args->>'stay')::uuid;
  if q.kind = 'close' then
    insert into bookings (home, status, checkin, checkout, name) values (q.home, 'blocked', (q.args->>'from')::date, (q.args->>'to')::date, case when (q.args->>'own')::boolean then 'Owner stay' else '' end) returning id into k;
  elsif q.kind = 'tick' then
    if (q.args->>'done')::boolean then insert into task_done (booking, task) values (k, (q.args->>'job')::uuid) on conflict do nothing;
    else delete from task_done where booking = k and task = (q.args->>'job')::uuid; end if;
  elsif q.kind = 'rate' then
    season := nullif(trim(coalesce(q.args->>'season', '')), ''); select data into was from homes where id = q.home;
    if season is null then update homes set data = data || jsonb_strip_nulls(jsonb_build_object('baseRate', (q.args->>'price')::int, 'minNights', (q.args->>'min_nights')::int)) where id = q.home;
    else update homes set data = data || jsonb_build_object('seasons', (select jsonb_agg(case when lower(e->>'name') = lower(season) then e || jsonb_strip_nulls(jsonb_build_object('rate', (q.args->>'price')::int, 'minNights', (q.args->>'min_nights')::int)) else e end order by o) from jsonb_array_elements(was->'seasons') with ordinality t(e, o))) where id = q.home; end if;
  elsif q.kind = 'add' then
    select * into c from channels where home = q.home and lower(name) = lower(trim(coalesce(q.args->>'site', ''))) limit 1;
    insert into bookings (home, status, checkin, checkout, name, guests, total, channel, fee_pct) values (q.home, 'confirmed', (q.args->>'from')::date, (q.args->>'to')::date, coalesce(nullif(trim(coalesce(q.args->>'guest', '')), ''), c.name || ' guest'), (q.args->>'guests')::int, coalesce((q.args->>'total')::numeric, 0), c.id, coalesce(c.fee, 0)) returning id into k;
  elsif q.kind = 'paid' then
    select * into b from bookings where id = k; amount := coalesce((q.args->>'amount')::numeric, b.total - b.paid);
    update bookings set paid = paid + amount where id = k;
  elsif q.kind = 'letter' then
    letter := write_letter(k, q.args->>'words');
  else
    update bookings set status = case q.kind when 'approve' then 'confirmed' when 'decline' then 'declined' else 'cancelled' end where id = k and status = case q.kind when 'open' then 'blocked' else 'request' end;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'That stay has changed since. Please ask for it again.'; end if;
  end if;
  update assistant_asks set done_at = now() where code = q.code;
  return jsonb_build_object('kind', q.kind, 'says', q.says, 'stay', k, 'home', q.home, 'name', q.name, 'amount', amount, 'letter', letter, 'words', case when letter is not null then trim(q.args->>'words') end);
exception when exclusion_violation then raise exception 'Some of those nights are already taken.';
end $$;

revoke execute on function public.dollars(numeric), public.assistant_records(uuid), public.assistant_check_first(uuid, text, jsonb), public.assistant_read(uuid), public.assistant_check(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.assistant_read(uuid) to authenticated;
