import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { changes, plan, stays } from '../lib/server/direct.ts';
import { handler as sync } from '../lib/server/sync.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site', SYNC_KEY: 'k', BEDS24_TOKEN: 'refresh' });
const us = id(1), ana = id(2), bo = id(3), D = n => add(today(), n);
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], bo: [bo, 'bo@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', data = data || '{"sample": false, "baseRate": 1500, "minNights": 3, "seasons": []}' returning id`)).rows[0].id;
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']);
  const link = (who = us, sites = ['Airbnb', 'Vrbo'], room = 77) => as('authenticated', who, 'select set_link($1, 5, $2, $3, true)', [home, room, sites]);
  return { db, as, S: (q, a) => as('service_role', null, q, a), home, link };
}
/** A pretend Beds24 that keeps what it is sent, and the database behind our server. */
function serve(t, w, b24) {
  const calls = [];
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, o = {}) => {
    const u = new URL(url), body = o.body ? JSON.parse(o.body) : undefined;
    if (u.host === 'api.beds24.com') {
      const path = u.pathname.slice(4); calls.push([path, body, o.headers]);
      if (path === 'authentication/token') return b24.locked ? Response.json({ success: false, code: 401 }, { status: 401 }) : Response.json({ token: 'day' });
      if (path === 'bookings') { const p = +u.searchParams.get('page'), all = b24.stays; return Response.json({ success: true, data: all.slice((p - 1) * 2, p * 2), pages: { nextPageExists: all.length > p * 2 } }); }
      if (path === 'inventory/rooms/calendar') { if (b24.refuse) return Response.json([{ success: false }], { status: 201 }); for (const c of body[0].calendar) for (let d = c.from; d <= c.to; d = add(d, 1)) b24.nights[d] = c.override === 'blackout' ? 'closed' : c.price1; return Response.json([{ success: true }], { status: 201 }); }
      const a = {}; for (let d = u.searchParams.get('startDate'); d <= u.searchParams.get('endDate'); d = add(d, 1)) a[d] = b24.deaf || b24.nights[d] !== 'closed'; return Response.json({ success: true, data: [{ roomId: 77, availability: a }] });
    }
    const name = u.pathname.split('/').pop();
    if (u.pathname.includes('/rpc/')) { const k = Object.keys(body); const r = await w.S(`select ${name}(${k.map((x, i) => `${x} => $${i + 1}`)}) r`, k.map(x => typeof body[x] === 'object' ? JSON.stringify(body[x]) : body[x])); return Response.json(r[0]?.r ?? null); }
    if (o.method === 'PATCH') { const k = Object.keys(body), [[c, v]] = [...u.searchParams]; await w.S(`update ${name} set ${k.map((x, i) => `${x} = $${i + 2}`)} where ${c} = $1`, [v.slice(3), ...k.map(x => body[x] && typeof body[x] === 'object' ? JSON.stringify(body[x]) : body[x])]); return Response.json(null); }
    if (name === 'bookings' && u.searchParams.get('status') === 'eq.conflict') return Response.json([]);
    const rows = await w.S(name === 'links' ? 'select * from links where live' : name === 'channels' ? `select * from channels where import_url <> ''` : name === 'bookings' ? `select checkin::text, checkout::text, status, channel, hold_until from bookings where checkout > current_date and status in ('confirmed','blocked','conflict','hold')` : `select * from ${name}`); return Response.json(rows);
  });
  return { calls, run: async () => (await sync(new Request('https://site/api/sync', { method: 'POST', headers: { 'x-sync-key': 'k' } }))).json() };
}
const stay = (n, a, b, more = {}) => ({ id: n, roomId: 77, status: 'confirmed', channel: 'airbnb', arrival: D(a), departure: D(b), numAdult: 4, numChild: 1, firstName: 'Sam', lastName: 'Lee', phone: '1', price: 5000, commission: 800, ...more });

test('each night is a price or closed, and only changes are sent', () => {
  const S = { baseRate: 1000, minNights: 3, maxAdvanceDays: 6, seasons: [{ name: 'Peak', from: D(4).slice(5), to: D(5).slice(5), rate: 2000, minNights: 5 }] }, now = plan(S, [{ start: D(1), end: D(3) }]);
  assert.deepEqual(Object.values(now), ['1000/3', 'closed', 'closed', '1000/3', '2000/5', '2000/5']); // the day a guest leaves can be sold
  assert.deepEqual(changes(now, {}).map(x => [x.from, x.to]), [[D(0), D(0)], [D(1), D(2)], [D(3), D(3)], [D(4), D(5)]]); assert.deepEqual(changes(now, now), []);
  assert.deepEqual(changes(now, { ...now, [D(0)]: 'closed', [D(3)]: 'closed' }).map(x => x.from), [D(0), D(3)]); // never joined over a gap
});

test('only sold or cancelled stays from the connected sites count', () => {
  const l = { room: 77, sites: ['Airbnb'] }, one = m => stays([stay(1, 2, 5, m)], l);
  assert.deepEqual([one({})[0].fee, one({})[0].guests, one({ status: 'cancelled' })[0].gone], [16, 5, true]);
  for (const m of [{ status: 'request' }, { status: 'inquiry' }, { status: 'black' }, { channel: 'vrbo' }, { channel: 'direct' }, { roomId: 78 }]) assert.equal(one(m).length, 0);
  assert.equal(one({ commission: undefined })[0].fee, null);
});

test('only we connect a home, and its owner only sees how it stands', async () => {
  const w = await world(); await assert.rejects(w.link(ana), /Only our team/); await assert.rejects(w.link(us, []), /at least one/); await assert.rejects(w.link(us, ['Expedia']), /check/); await w.link();
  assert.equal((await w.as('authenticated', ana, 'select home, live, last_error from links')).length, 1); assert.equal((await w.as('authenticated', bo, 'select home from links')).length, 0);
  await assert.rejects(w.as('authenticated', ana, 'update links set live = false'), /permission denied/); await assert.rejects(w.as('authenticated', ana, `select save_direct($1, '[]')`, [w.home]), /permission denied/); await assert.rejects(w.as('anon', null, 'select home from links'), /permission denied/);
});

test('stays come in with their money, dates go out, and a cancellation opens them again', async t => {
  const w = await world(), b24 = { stays: [stay(1, 5, 9), stay(2, 12, 15, { channel: 'vrbo', firstName: 'Lu' }), stay(3, 20, 22, { channel: 'direct' })], nights: {} }; await w.link();
  await w.db.query(`insert into bookings (home, status, checkin, checkout, name) values ($1, 'confirmed', $2, $3, 'Direct guest')`, [w.home, D(30), D(33)]);
  const { calls, run } = serve(t, w, b24); assert.deepEqual(await run(), [{ name: 'Airbnb and Vrbo', ok: true }]);
  const got = async () => (await w.db.query(`select b.status, b.name, b.total::float t, b.fee_pct::float f, b.our_pct::float o, c.name site from bookings b left join channels c on c.id = b.channel order by b.checkin`)).rows;
  assert.deepEqual(await got(), [{ status: 'confirmed', name: 'Sam Lee', t: 5000, f: 16, o: 0, site: 'Airbnb' }, { status: 'confirmed', name: 'Lu Lee', t: 5000, f: 16, o: 0, site: 'Vrbo' }, { status: 'confirmed', name: 'Direct guest', t: 0, f: 0, o: (await got())[2].o, site: null }]);
  assert.deepEqual([4, 5, 8, 9, 20, 30, 32, 33].map(n => b24.nights[D(n)]), [1500, 'closed', 'closed', 1500, 1500, 'closed', 'closed', 1500]);
  calls.length = 0; await run(); assert.ok(!calls.some(c => c[0].startsWith('inventory'))); // nothing changed, nothing sent
  // The owner corrects an amount: kept until the site itself changes it.
  await w.db.query(`update bookings set total = 4100 where name = 'Sam Lee'`); await run(); assert.equal((await got())[0].t, 4100);
  b24.stays[1].status = 'cancelled'; b24.stays[0].price = 6000; await run(); assert.deepEqual((await got()).slice(0, 2).map(x => [x.status, x.t]), [['confirmed', 6000], ['cancelled', 5000]]); assert.equal(b24.nights[D(12)], 1500);
  // Missing from the list is not a cancellation.
  b24.stays = []; await run(); assert.equal((await got())[0].status, 'confirmed'); assert.equal(b24.nights[D(5)], 'closed');
});

test('a stay already here from the calendar is the same stay, and that calendar is no longer read', async t => {
  const w = await world(); await w.link(); const c = (await w.db.query(`update channels set live = true, import_url = 'https://cal' where name = 'Airbnb' returning id`)).rows[0].id;
  await w.db.query(`insert into bookings (home, channel, uid, status, checkin, checkout, name) values ($1, $2, 'ical-1', 'confirmed', $3, $4, 'Reserved')`, [w.home, c, D(5), D(9)]);
  await serve(t, w, { stays: [stay(1, 5, 9)], nights: {} }).run(); const { rows } = await w.db.query('select name, uid from bookings'); assert.deepEqual(rows, [{ name: 'Sam Lee', uid: 'b24:1' }]);
});

test('two sales of the same nights are flagged, never dropped', async t => {
  const w = await world(); await w.link(); await w.db.query(`insert into bookings (home, status, checkin, checkout, name) values ($1, 'confirmed', $2, $3, 'Direct guest')`, [w.home, D(6), D(8)]);
  const b24 = { stays: [stay(1, 5, 9)], nights: {} }, { run } = serve(t, w, b24); await run(); assert.equal((await w.db.query(`select status from bookings where name = 'Sam Lee'`)).rows[0].status, 'conflict'); assert.equal(b24.nights[D(5)], 'closed');
  await w.db.query(`update bookings set status = 'cancelled' where name = 'Direct guest'`); await run(); assert.equal((await w.db.query(`select status from bookings where name = 'Sam Lee'`)).rows[0].status, 'confirmed');
});

test('when something is wrong it says so, keeps every stay and tries again', async t => {
  const w = await world(); await w.link(); await w.db.query(`insert into bookings (home, status, checkin, checkout, name) values ($1, 'confirmed', $2, $3, 'Direct guest')`, [w.home, D(6), D(8)]);
  const b24 = { stays: [], nights: {}, deaf: true }, { run } = serve(t, w, b24), sent = async () => (await w.db.query('select sent from links')).rows[0].sent;
  assert.match((await run())[0].error, /still look open/); assert.deepEqual(await sent(), {}); b24.deaf = false;
  b24.refuse = true; assert.match((await run())[0].error, /did not take/); b24.refuse = false;
  b24.locked = true; assert.match((await run())[0].error, /did not accept our key/); b24.locked = false;
  delete process.env.BEDS24_TOKEN; assert.match((await run())[0].error, /key is missing/); process.env.BEDS24_TOKEN = 'refresh';
  assert.equal((await run())[0].ok, true); assert.equal((await w.db.query('select last_error e from links')).rows[0].e, '');
  await w.db.exec(`update homes set data = data || '{"sample": true}'`); assert.match((await run())[0].error, /not confirmed yet/);
});

test('without a direct connection, Beds24 is never contacted', async t => { const w = await world(), { calls, run } = serve(t, w, {}); assert.deepEqual(await run(), []); assert.equal(calls.length, 0); });
