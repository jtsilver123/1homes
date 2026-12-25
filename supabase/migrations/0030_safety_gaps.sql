-- Two checks before real guests arrive: no booking on empty or sample cancellation terms, and a daily limit on AI help.

-- 1. Are these the owner's own terms? Spaces, capitals and punctuation do not count. The same as ownTerms() in lib/site.ts.
create function public.own_terms(t text) returns boolean language sql immutable set search_path = public as $$
  select w <> '' and w not in (
    'full refund up to 60 days before arrival half up to 30 days none after that',
    'cancel 60 days or more before you arrive for a full refund cancel 30 to 59 days before and you get half back after that there is no refund')
  from (select btrim(regexp_replace(lower(coalesce(t, '')), '[^[:alnum:]]+', ' ', 'g')) as w) x
$$;

-- `sample` false, or missing, means guests can book.
update public.homes set data = data || '{"sample": true}' where not coalesce((data->>'sample')::boolean, false) and not own_terms(data->>'cancellation');

create function public.open_booking() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce((new.data->>'sample')::boolean, false) or own_terms(new.data->>'cancellation') then return new; end if;
  if tg_op = 'UPDATE' then
    if not coalesce((old.data->>'sample')::boolean, false) then new.data := new.data || '{"sample": true}'; return new; end if; -- it was on and the terms went, so booking closes with them
  end if;
  raise exception 'Write your own cancellation terms first. Guests cannot book on empty or sample terms.';
end $$;
create trigger open_booking before insert or update of data on public.homes for each row execute function open_booking();

-- 2. AI help and page drafts together: 60 uses per home per day, by the day in Cabo. Only our server counts, before it asks.
create table public.ai_uses (
  home uuid not null references public.homes (id) on delete cascade,
  day date not null,
  uses int not null default 1,
  primary key (home, day)
);
alter table public.ai_uses enable row level security;
revoke all on public.ai_uses from public, anon, authenticated;
grant all on public.ai_uses to service_role;

/* True, and counted, while there is room today. In one statement, so many questions at once cannot slip past. */
create function public.use_ai(p_home uuid) returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from ai_uses where home = p_home and day < cabo_now()::date - 30;
  insert into ai_uses as a (home, day) values (p_home, cabo_now()::date) on conflict (home, day) do update set uses = a.uses + 1 where a.uses < 60;
  return found;
end $$;
revoke execute on function public.own_terms(text), public.open_booking(), public.use_ai(uuid) from public, anon, authenticated;
grant execute on function public.use_ai(uuid) to service_role;
