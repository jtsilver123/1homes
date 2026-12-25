import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, quote, today } from '../lib/pricing.ts';
import { SAMPLE } from '../lib/site.ts';
import { handler as pay } from '../lib/server/pay.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', STRIPE_SECRET_KEY: 'sk', SITE_URL: 'https://site' });
const us = id(1), ana = id(2), D = n => add(today(), n);
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', data = data || '{"sample": false, "payOnline": true}' returning id`)).rows[0].id;
  await db.query(`insert into owners (home, email) values ($1, 'ana@x.com')`, [home]);
  const [air, vrbo] = (await db.query('select * from channels order by sort limit 2')).rows;
  const stay = async (a, b, o = {}) => (await db.query(`insert into bookings (home, status, checkin, checkout, name, email, total, channel, uid, hold_until) values ($1, $2, $3, $4, 'Mia', $5, 1000, $6, $7, $8) returning *`, [home, o.status ?? 'confirmed', D(a), D(b), o.email ?? 'g@x.com', o.channel ?? null, o.uid ?? null, o.until ?? null])).rows[0];
  const svc = (sql, args) => as('service_role', null, sql, args), own = (sql, args) => as('authenticated', ana, sql, args);
  return { db, as, home, air, vrbo, stay, svc, own, get: async i => (await db.query('select * from bookings where id = $1', [i])).rows[0],
    paid: async (b, s, n = 1000) => (await svc('select confirm_payment($1, $2, $3) r', [b.id, s, n]))[0].r, page: async b => (await as('anon', null, 'select guest_stay($1) s', [b.guest_key]))[0].s };
}

test('each card payment counts once, in any order, and a second one is noticed', async () => {
  const w = await world(), b = await w.stay(30, 35);
  assert.deepEqual([await w.paid(b, 'cs_1'), await w.paid(b, 'cs_2'), await w.paid(b, 'cs_1'), await w.paid(b, 'cs_2')], ['confirmed', 'twice', 'confirmed', 'confirmed']);
  assert.equal(+(await w.get(b.id)).card_paid, 2000);
  assert.equal(await w.paid({ id: id(99) }, 'cs_3'), null);
  await assert.rejects(w.own('select * from payments'), /permission denied/);
});

test('pressing Pay again returns to the page already open, and never opens a second way to pay', async t => {
  const w = await world(), b = await w.stay(30, 35), made = []; let session = null; t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    if (u.includes('/expire')) { session.status = 'expired'; return Response.json(session); }
    if (u.endsWith('checkout/sessions')) { const f = new URLSearchParams(o.body); made.push(f); session = { id: `cs_${made.length}`, url: `https://pay/${made.length}`, status: 'open', amount_total: +f.get('line_items[0][price_data][unit_amount]') }; return Response.json(session); }
    if (u.includes('stripe.com')) return Response.json(session);
    if (u.includes('guest_stay')) return Response.json(await w.page(b));
    if (o?.method === 'PATCH') { const p = JSON.parse(o.body); await w.svc('update bookings set open_session = $1 where id = $2', [p.open_session, b.id]); return Response.json([{}]); }
    if (u.includes('homes')) return Response.json((await w.db.query('select * from homes')).rows);
    return Response.json([await w.get(b.id)]);
  });
  const go = async () => { const r = await pay(new Request('https://f', { method: 'POST', body: JSON.stringify({ key: b.guest_key }) })); return [r.status, (await r.json()).url]; };
  assert.deepEqual(await go(), [200, 'https://pay/1']); assert.deepEqual(await go(), [200, 'https://pay/1']); assert.equal(made.length, 1);
  await w.db.query('update bookings set total = 1200'); // the owner changed the price: the old page closes first
  assert.deepEqual(await go(), [200, 'https://pay/2']); assert.equal(made[1].get('line_items[0][price_data][unit_amount]'), '120000');
  session.status = 'complete'; assert.equal((await go())[0], 409); assert.equal(made.length, 2);
  await w.own(`update bookings set open_session = 'cs_mine' where id = $1`, [b.id]); assert.equal((await w.get(b.id)).open_session, 'cs_2'); // owners cannot swap it
});

test('a request the guest took back cannot be approved, and stays are never deleted', async () => {
  const w = await world(), b = await w.stay(30, 35, { status: 'request' });
  await w.as('anon', null, 'select guest_withdraw($1)', [b.guest_key]);
  await assert.rejects(w.own(`update bookings set status = 'confirmed' where id = $1`, [b.id]), /took this request back/);
  assert.equal((await w.own(`update bookings set status = 'confirmed' where id = $1 and status = 'request' returning id`, [b.id])).length, 0);
  await assert.rejects(w.own('delete from bookings'), /permission denied/);
});

test('a lapsed hold says so, and a live one can still be paid', async () => {
  const w = await world(), old = await w.stay(30, 35, { status: 'hold', until: new Date(Date.now() - 6e4) }), live = await w.stay(40, 45, { status: 'hold', until: new Date(Date.now() + 6e5) });
  const a = await w.page(old), b = await w.page(live);
  assert.deepEqual([a.status, a.payable, b.status, b.payable], ['expired', false, 'hold', true]);
});

test('double-booked nights stay taken for guests and for every booking site', async () => {
  const w = await world(); await w.stay(30, 35);
  await w.svc('select sync_channel($1, $2)', [w.air.id, JSON.stringify([{ uid: 'x', start: D(33), end: D(40), block: false }])]);
  const s = (await w.as('anon', null, 'select get_sites() s'))[0].s[0]; assert.ok(s.blocks.some(b => b.end === D(40)));
  await assert.rejects(w.svc(`select request_stay($1, $2, $3, 2, 'Sam', 's@x.com') r`, [w.home, D(35), D(42)]), /just taken/);
  await w.db.exec('update channels set live = true');
  assert.ok((await w.svc('select export_calendar($1) r', [w.vrbo.export_key]))[0].r.some(x => x.end === D(40)));
});

test('a stay typed in by hand is matched to its booking site, not cancelled or doubled', async () => {
  const w = await world(), mine = await w.stay(30, 35, { channel: w.air.id }), later = await w.stay(50, 55, { channel: w.air.id });
  const sync = e => w.svc('select sync_channel($1, $2)', [w.air.id, JSON.stringify(e)]), ev = { uid: 'x', start: D(30), end: D(35), block: false };
  await sync([ev]); await sync([ev]);
  assert.deepEqual([(await w.get(mine.id)).status, (await w.get(mine.id)).uid, (await w.get(later.id)).status], ['confirmed', 'x', 'confirmed']);
  assert.equal((await w.db.query('select * from bookings')).rows.length, 2);
  await sync([]); assert.deepEqual([(await w.get(mine.id)).status, (await w.get(later.id)).status], ['cancelled', 'confirmed']);
});

test('a new main owner starts with no bank, so money never goes to the last one', async () => {
  const w = await world(); await w.db.query(`update homes set stripe_account = 'acct_ana', payouts_on = true`);
  await w.db.query(`insert into owners (home, email) values ($1, 'cy@x.com')`, [w.home]);
  const hand = () => w.as('authenticated', us, 'select make_main($1, $2)', [w.home, 'cy@x.com']);
  await assert.rejects(hand(), /sign in once first/); assert.equal((await w.db.query('select payouts_on from homes')).rows[0].payouts_on, true); // not before they accept, even by us
  await w.db.query(`insert into auth.users values ($1, 'cy@x.com', null)`, [id(7)]); await assert.rejects(hand(), /sign in once first/);
  await w.db.query('update auth.users set email_confirmed_at = now() where id = $1', [id(7)]); await hand();
  const h = (await w.db.query('select * from homes')).rows[0]; assert.deepEqual([h.stripe_account, h.payouts_on], [null, false]);
  await assert.rejects(w.own(`update homes set stripe_account = 'acct_x'`), /our team/);
});

test('an owner cannot save a rate of nothing, and two rates under one name are shown apart', async () => {
  const w = await world();
  for (const bad of ['{"baseRate": 0}', '{"baseRate": "100"}', '{"seasons": null}']) await assert.rejects(w.own('update homes set data = data || $1::jsonb', [bad]), /rate of \$1/);
  const S = { ...SAMPLE, minNights: 1, seasons: [{ name: 'Festive', from: '01-01', to: '06-30', rate: 100, minNights: 1 }, { name: 'Festive', from: '07-01', to: '12-31', rate: 200, minNights: 1 }] };
  const y = Number(today().slice(0, 4)) + (today().slice(5) < '06-20' ? 0 : 1), q = quote({ ...S, maxAdvanceDays: 800 }, `${y}-06-29`, `${y}-07-03`, 2);
  assert.deepEqual(q.groups.map(g => [g.rate, g.nights]), [[100, 2], [200, 2]]);
});

test('credit set aside for a stay that fell through goes back', async () => {
  const w = await world(), a = await w.stay(10, 12), b = await w.stay(20, 22), take = async (x, n) => +(await w.svc('select take_credit($1, $2) r', [x.id, n]))[0].r;
  await w.db.query(`insert into credits (home, amount, earned_at) values ($1, 100, now())`, [w.home]);
  assert.equal(await take(a, 80), 80);
  await w.db.query(`update bookings set status = 'cancelled' where id = $1`, [a.id]);
  assert.equal(await take(b, 90), 90);
});
