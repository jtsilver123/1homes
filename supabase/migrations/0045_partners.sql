-- Partner links: an owner gives a travel agent or planner their own link, with a commission set beforehand.
-- We count visits, requests and stays. The commission is fixed on each stay, and the owner pays it themselves.

create table public.partners (
  key uuid primary key default gen_random_uuid(),              -- in the link they share with clients
  page uuid not null unique default gen_random_uuid(),         -- in the link to their own page. Never shown to clients
  home uuid not null references public.homes (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  agency text not null default '' check (length(agency) <= 120),
  pct numeric(4,1) not null check (pct between 0 and 50),
  opened int not null default 0,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.partners (home, created_at);
alter table public.partners enable row level security;
revoke all on public.partners from public, anon, authenticated;
create policy "see my partners" on public.partners for select to authenticated using (home in (select my_homes()));
create policy "add my partners" on public.partners for insert to authenticated with check (home in (select my_homes()));
create policy "change my partners" on public.partners for update to authenticated using (home in (select my_homes())) with check (home in (select my_homes()));
grant select, insert (home, name, agency, pct), update (pct, ended_at) on public.partners to authenticated;
grant all on public.partners to service_role;
create function public.limit_partners() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform 1 from homes where id = new.home for update;
  if (select count(*) from partners where home = new.home) >= 200 then raise exception 'You have 200 partner links, which is the most a home can have.'; end if;
  return new;
end $$;
create trigger limit_partners before insert on public.partners for each row execute function limit_partners();

alter table public.bookings add partner uuid references public.partners (key) on delete set null,
  add partner_pct numeric(4,1); -- as it was when they asked, whatever the link says later
create index on public.bookings (partner) where partner is not null;

-- On the nights alone: not on tax or cleaning.
create function public.nights_share(p_total numeric, p_home uuid, p_pct numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select greatest(0, round((p_total / (1 + coalesce((data->>'taxRate')::numeric, 0)) - coalesce((data->>'cleaningFee')::numeric, 0)) * least(50, coalesce(p_pct, 0)) / 100, 2)) from homes where id = p_home $$;

-- Which partner sent a stay is set only by our server. Their share follows the price, such as one the owner sets with their yes, unless it was already paid or the owner types another amount.
create function public.partner_share() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.partner := null; new.partner_pct := null; return new; end if;
  if auth.uid() is not null then new.partner := old.partner; new.partner_pct := old.partner_pct; end if;
  if new.partner_pct is not null and new.total is distinct from old.total and new.advisor_fee = old.advisor_fee and new.advisor_paid is null then
    new.advisor_fee := nights_share(new.total, new.home, new.partner_pct);
  end if;
  return new;
end $$;
create trigger partner_share before insert or update on public.bookings for each row execute function partner_share();

-- Our server calls this once a request is saved. A personal invitation comes first, since the owner already knows that guest.
create function public.via_partner(p_booking uuid, p_key uuid) returns void
language sql security definer set search_path = public as $$
  update bookings b set partner = p.key, partner_pct = p.pct, sent = true, advisor_fee = nights_share(b.total, b.home, p.pct)
  from partners p where b.id = p_booking and p.key = p_key and p.home = b.home and p.ended_at is null
    and b.partner is null and b.invite is null and b.channel is null and b.card_paid = 0 and b.status in ('request', 'hold') $$;

-- A client opens the link. They read who sent them, never the commission.
create function public.open_partner(p_key uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p partners; h homes;
begin
  select * into p from partners where key = p_key and ended_at is null;
  select * into h from homes where id = p.home and status = 'live';
  if h.id is null then return null; end if;
  update partners set opened = opened + 1 where key = p_key;
  return jsonb_build_object('name', p.name, 'agency', p.agency, 'slug', h.slug);
end $$;

-- The partner's own page: their rate, their link, and each stay without who the guest is.
create function public.partner_page(p_page uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('key', p.key, 'name', p.name, 'agency', p.agency, 'pct', p.pct, 'opened', p.opened, 'today', cabo_now()::date,
    'on', p.ended_at is null and h.status = 'live', 'slug', case when h.status = 'live' then h.slug end, 'email', h.data->>'contactEmail',
    'home', jsonb_build_object('name', h.data->'home'->>'name', 'photo', h.data->'home'->'photos'->0->>'src'),
    'stays', coalesce((select jsonb_agg(jsonb_build_object('checkin', b.checkin, 'checkout', b.checkout, 'status', b.status, 'pct', b.partner_pct,
        'fee', case when b.status = 'confirmed' then b.advisor_fee end, 'paid', case when b.status = 'confirmed' then b.advisor_paid end) order by b.checkin desc, b.id)
      from bookings b where b.partner = p.key and b.status in ('request', 'confirmed', 'declined', 'cancelled')), '[]'))
  from partners p join homes h on h.id = p.home where p.page = p_page $$;

-- Owners see who sent each stay.
create or replace view public.my_bookings as
  select b.id, b.home, b.status, b.checkin, b.checkout, b.guests, case when h.hidden then no_contacts(b.name) else b.name end as name, case when h.hidden then '' else b.email end as email, case when h.hidden then '' else b.phone end as phone,
    case when h.hidden then no_contacts(b.message) else b.message end as message, b.notes, b.total, b.paid, b.channel, b.uid, b.fee_pct, b.our_pct, b.card_paid, b.refunded_at, b.created_at, b.alerted_at, b.guest_key,
    case when h.hidden then (select coalesce(jsonb_object_agg(e.key, no_contacts(e.value)), '{}') from jsonb_each_text(b.trip) e) else b.trip end as trip,
    b.invite, b.withdrawn, b.sent, b.typed, b.held, b.hold_until, b.gift, b.advisor, b.advisor_fee, b.advisor_paid, b.needs_sign, b.deposit, b.direct_price, h.hidden,
    case when is_admin() then b.claim when not b.sent then b.claim - 'of' end as claim, b.claim_ok, b.no_refund, b.pay_by, b.terms,
    b.partner, b.partner_pct, (select p.name from partners p where p.key = b.partner) as partner_name
  from public.bookings b cross join lateral (select not is_admin() and hides_contact(b) as hidden) h
  where b.home in (select my_homes());

revoke execute on function public.limit_partners(), public.nights_share(numeric, uuid, numeric), public.partner_share(), public.via_partner(uuid, uuid), public.open_partner(uuid), public.partner_page(uuid) from public, anon, authenticated;
grant execute on function public.open_partner(uuid), public.partner_page(uuid) to anon, authenticated;
grant execute on function public.via_partner(uuid, uuid) to service_role;
