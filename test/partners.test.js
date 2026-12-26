import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, quote, today } from '../lib/pricing.ts';
import { SAMPLE } from '../lib/site.ts';
import { sender } from '../lib/money.ts';
import { handler as request } from '../lib/server/request.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site' });
const us = id(1), ana = id(2), ben = id(3), D = n => add(today(), n), day = d => d.toISOString().slice(0, 10);
async function world(more = '{}') {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], ben: [ben, 'ben@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', direct_pct = 10, data = data || '{"advisorPct": 10}' || $1::jsonb returning id`, [more])).rows[0].id;
  await db.query(`insert into owners (home, email) values ($1, 'ana@x.com')`, [home]);
  const one = (role, who, sql, args) => as(role, who, sql, args).then(r => r[0]);
  const add = (who = ana, pct = 12) => one('authenticated', who, `insert into partners (home, name, agency, pct) values ($1, 'Lee Park', 'Park Travel', $2) returning *`, [home, pct]);
  const ask = async (a, b, invite = null) => (await one('service_role', null, `select request_stay($1, $2, $3, 2, 'Sam Client', 'sam@x.com', '5551234567', '', $4) r`, [home, D(a), D(b), invite])).r;
  const via = (stay, key) => as('service_role', null, 'select via_partner($1, $2)', [stay, key]);
  return { db, as, one, home, add, ask, via, get: i => one('authenticated', ana, 'select * from my_bookings where id = $1', [i]), page: async k => (await one('anon', null, 'select partner_page($1) p', [k])).p, open: async k => (await one('anon', null, 'select open_partner($1) p', [k])).p };
}

test('only a home’s owners make and change its partner links', async () => {
  const w = await world(), p = await w.add();
  await assert.rejects(w.add(ben), /row-level security/); await assert.rejects(w.add(ana, 51), /check constraint/); await assert.rejects(w.add(ana, -1), /check constraint/);
  assert.deepEqual(await w.as('authenticated', ben, 'select * from partners'), []);
  await assert.rejects(w.as('anon', null, 'select * from partners'), /permission denied/);
  assert.deepEqual(await w.as('authenticated', ben, 'update partners set pct = 50 returning key'), []);
  await assert.rejects(w.as('authenticated', ana, 'update partners set opened = 99'), /permission denied/);
  await assert.rejects(w.as('authenticated', ana, 'update partners set home = $1', [w.home]), /permission denied/);
  for (const who of ['anon', 'authenticated']) await assert.rejects(w.as(who, ana, 'select via_partner($1, $2)', [p.key, p.key]), /permission denied/);
});

test('a guest from a partner’s link is the owner’s own, and the share is fixed when they ask', async () => {
  const w = await world('{"taxRate": 0.16}'), p = await w.add(), r = await w.ask(40, 48); await w.via(r.id, p.key);
  let b = await w.get(r.id);
  const room = quote({ ...SAMPLE, taxRate: .16 }, D(40), D(48), 2).room;
  assert.ok(Math.abs(+b.advisor_fee - room * .12) < .02); assert.deepEqual([b.sent, +b.our_pct, b.partner_name, +b.partner_pct, sender(b)], [true, 0, 'Lee Park', 12, 'Lee Park']);
  await w.as('authenticated', ana, 'update partners set pct = 20'); // for later guests
  await w.as('authenticated', ana, `update bookings set status = 'confirmed' where id = $1`, [r.id]);
  b = await w.get(r.id); assert.ok(Math.abs(+b.advisor_fee - room * .12) < .02); assert.equal(+b.partner_pct, 12);
  // Nobody but our server says who sent a stay.
  await w.as('authenticated', ana, 'update bookings set partner = null, partner_pct = 50 where id = $1', [r.id]); b = await w.get(r.id); assert.deepEqual([b.partner, +b.partner_pct], [p.key, 12]);
});

test('the share follows the price the owner sets with their yes, but not one they typed or already paid', async () => {
  const w = await world('{"askPrice": true, "cleaningFee": 0, "taxRate": 0}'), p = await w.add(), r = await w.ask(40, 45); await w.via(r.id, p.key);
  const set = (sql, ...a) => w.as('authenticated', ana, `update bookings set ${sql} where id = $1`, [r.id, ...a]);
  await set(`status = 'confirmed', total = 5000`); assert.equal(+(await w.get(r.id)).advisor_fee, 600);
  await set('total = 6000, advisor_fee = 100'); assert.equal(+(await w.get(r.id)).advisor_fee, 100);
  await set('total = 5000'); assert.equal(+(await w.get(r.id)).advisor_fee, 600);
  await set('advisor_paid = $2', D(0)); await set('total = 4000'); assert.equal(+(await w.get(r.id)).advisor_fee, 600);
});

test('a link that is off, another home’s, or a guest the owner invited does not count', async () => {
  const w = await world(), p = await w.add();
  const other = (await w.db.query(`insert into homes (slug, status, data) select 'other', 'live', data from homes limit 1 returning id`)).rows[0].id;
  const far = (await w.db.query(`insert into partners (home, name, pct) values ($1, 'Far', 9) returning key`, [other])).rows[0].key;
  const a = await w.ask(40, 45); await w.via(a.id, far); assert.equal((await w.get(a.id)).partner, null);
  const [{ key }] = await w.as('authenticated', ana, `insert into invites (kind, home, sender, name) values ('guest', $1, 'Ana', 'Sam') returning key`, [w.home]);
  const b = await w.ask(50, 55, key); await w.as('service_role', null, 'select use_invite($1, $2, null)', [key, b.id]); await w.via(b.id, p.key); assert.equal((await w.get(b.id)).partner, null);
  await w.as('authenticated', ana, 'update partners set ended_at = now() where key = $1', [p.key]);
  const c = await w.ask(60, 65); await w.via(c.id, p.key); assert.equal((await w.get(c.id)).partner, null);
  assert.equal(await w.open(p.key), null); assert.equal((await w.page(p.page)).on, false);
});

test('the shared link never tells the commission, and the partner’s page never tells who the guest is', async () => {
  const w = await world(), p = await w.add(), r = await w.ask(40, 45); await w.via(r.id, p.key);
  assert.deepEqual(Object.keys(await w.open(p.key)).sort(), ['agency', 'name', 'slug']); assert.equal(await w.open(p.page), null); assert.equal(await w.page(p.key), null);
  let q = await w.page(p.page); assert.deepEqual([q.opened, +q.pct, q.stays.length, q.stays[0].status, q.stays[0].fee], [1, 12, 1, 'request', null]);
  await w.as('authenticated', ana, `update bookings set status = 'confirmed' where id = $1`, [r.id]);
  q = await w.page(p.page); assert.ok(+q.stays[0].fee > 0); assert.equal(q.stays[0].checkin, D(40)); assert.doesNotMatch(JSON.stringify(q), /Sam|sam@x|5551234567|guest_key|total/);
  const g = (await w.one('anon', null, 'select guest_stay($1) s', [(await w.db.query('select guest_key from bookings where id = $1', [r.id])).rows[0].guest_key])).s;
  assert.doesNotMatch(JSON.stringify(g), /partner|Lee Park|advisor_fee/); // the guest was told on the form, and never how much
  await w.as('authenticated', ana, `update bookings set status = 'cancelled' where id = $1`, [r.id]); assert.equal((await w.page(p.page)).stays[0].fee, null);
});

test('the request route passes the link on last, and a wrong one never stops a request', async t => {
  const calls = []; t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (u, o) => { u = String(u); calls.push([u, o?.body && JSON.parse(o.body)]); return u.endsWith('request_stay') ? Response.json({ id: id(9), key: 'k' }) : u.includes('via_partner') ? Response.json({ message: 'no' }, { status: 500 }) : Response.json([]); });
  const go = partner => request(new Request('https://site/api/request', { method: 'POST', body: JSON.stringify({ home: id(8), checkin: D(40), checkout: D(45), guests: 2, name: 'Sam', email: 's@x.com', phone: '5551234567', partner }) }));
  assert.equal((await go(id(7))).status, 200); assert.deepEqual(calls.find(c => c[0].endsWith('via_partner'))[1], { p_booking: id(9), p_key: id(7) });
  calls.length = 0; assert.equal((await go("x' or 1")).status, 200); assert.ok(!calls.some(c => c[0].endsWith('via_partner')));
});
