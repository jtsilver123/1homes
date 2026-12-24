import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { bank } from '../phase2/server/payouts.ts';
import { clashes } from '../lib/server/email.ts';
import { handler as sync } from '../lib/server/sync.ts';
import { confirmation } from '../lib/messages.ts';
import { add, today } from '../lib/pricing.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', STRIPE_SECRET_KEY: 'sk', SITE_URL: 'https://site', SYNC_KEY: 'k', EMAIL_FROM: 'us@site', RESEND_API_KEY: 'x' });
const ana = id(2), D = n => add(today(), n);
async function world() {
  const { db, as } = await database({ people: { ana: [ana, 'ana@x.com'] } }), home = (await db.query(`update homes set status = 'live' returning id`)).rows[0].id;
  await db.query(`insert into owners (home, email) values ($1, 'ana@x.com')`, [home]);
  const ask = (a, b, key = null, status = 'request') => db.query(`select * from add_stay($1, $2, $3, $4, 2, 'Bo', 'bo@x.com', '', '', $5)`, [home, status, D(a), D(b), key]).then(r => r.rows[0]);
  const channel = (await db.query(`select id from channels where name = 'Airbnb'`)).rows[0].id;
  const read = events => db.query('select sync_channel($1, $2)', [channel, JSON.stringify(events.map(([uid, a, b]) => ({ uid, start: D(a), end: D(b), block: false, name: 'x' })))]);
  const got = async () => (await db.query('select uid, status from bookings where uid is not null order by uid')).rows.map(x => x.uid + ' ' + x.status);
  return { db, as, home, ask, channel, read, got };
}

test('a new main owner never gets the last one’s bank account', async t => {
  let main = 'ana@x.com'; const keys = [];
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u);
    if (u.endsWith('main_homes')) return Response.json([id(9)]);
    if (u.includes('/homes?')) return o.method === 'PATCH' ? Response.json([]) : Response.json([{ id: id(9), stripe_account: null }]);
    if (u.includes('/owners?')) return Response.json([{ email: main }]);
    if (u.endsWith('/accounts')) { keys.push(new Headers(o.headers).get('idempotency-key')); return Response.json({ id: 'acct' }); }
    return Response.json({ client_secret: 's' });
  });
  const go = () => bank(new Request('https://x', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ home: id(9), country: 'US' }) }));
  await go(); await go(); main = 'cy@x.com'; await go();
  assert.equal(keys[0], keys[1]); assert.notEqual(keys[1], keys[2]); assert.doesNotMatch(keys.join(), /@/);
});

test('one address that fails does not hold up another home’s double-booking alert', async t => {
  t.mock.method(console, 'error', () => {}); const sent = [];
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u);
    if (u.includes('resend')) { const to = JSON.stringify(JSON.parse(o.body).to); if (/bad/.test(to)) return Response.json({ message: 'no' }, { status: 422 }); sent.push(to); return Response.json({}); }
    if (u.includes('status=eq.conflict')) return Response.json([1, 2].map(n => ({ id: id(n), home: id(n), checkin: D(1), checkout: D(3), name: 'A', paid: 0, card_paid: 0 })));
    if (u.includes('owner_emails')) return Response.json([JSON.parse(o.body).p_home === id(1) ? 'bad@x.com' : 'good@x.com']);
    if (u.includes('/homes?')) return Response.json([{ id: u.includes(id(1)) ? id(1) : id(2), data: { home: { name: 'H' } } }]);
    return Response.json([]);
  });
  await clashes(); assert.ok(sent.some(x => x.includes('good@x.com')), JSON.stringify(sent));
});

test('guests cannot ask at sample prices', async () => {
  const w = await world(); await w.db.exec(`update homes set data = data || '{"sample": true}'`);
  await assert.rejects(w.ask(10, 15), /opens soon/);
});

test('leaving the payment page gives an invited guest their held dates back', async () => {
  const w = await world(), key = (await w.as('authenticated', ana, `insert into invites (kind, home, sender, name, checkin, checkout) values ('guest', $1, 'Ana', 'Bo', $2, $3) returning key`, [w.home, D(40), D(47)]))[0].key;
  await w.as('authenticated', ana, 'select hold_for($1, 14)', [key]);
  const pay = await w.ask(40, 47, key, 'hold'); await w.db.query('update bookings set invite = $1 where id = $2', [key, pay.id]);
  await w.db.query(`update bookings set hold_until = now() - interval '1 minute' where id = $1`, [pay.id]);
  await assert.rejects(w.ask(40, 47), /just taken/);
  await w.db.query(`update bookings set status = 'expired' where id = $1`, [pay.id]); // our server does this when Stripe does not open
  assert.equal((await w.db.query(`select status from bookings where held`)).rows[0].status, 'hold');
  const again = await w.ask(40, 47, key, 'hold'); await w.db.query('update bookings set invite = $1 where id = $2', [key, again.id]);
  await w.db.query(`update bookings set status = 'confirmed', hold_until = null where id = $1`, [again.id]); // paid
  assert.equal((await w.db.query(`select status from bookings where held`)).rows[0].status, 'expired');
});

test('two stays that move together are not a double booking, and a real one still shows as taken', async t => {
  const w = await world(); await w.read([['a', 10, 14], ['b', 14, 18]]); await w.read([['a', 12, 16], ['b', 16, 20]]);
  assert.deepEqual(await w.got(), ['a confirmed', 'b confirmed']);
  await w.db.query(`insert into bookings (home, status, checkin, checkout, name) values ($1, 'confirmed', $2, $3, 'Direct')`, [w.home, D(30), D(34)]);
  await w.read([['a', 12, 16], ['b', 16, 20], ['c', 33, 40]]); assert.deepEqual(await w.got(), ['a confirmed', 'b confirmed', 'c conflict']);
  const key = (await w.as('authenticated', ana, 'select my_schedule_link($1, false) k', [w.home]))[0].k, s = (await w.as('service_role', null, 'select export_schedule($1) s', [key]))[0].s;
  assert.ok(s.stays.some(x => x.start === D(33)));
});

test('an empty calendar waits for a second look even with one stay, and no error repeats the private link', async t => {
  const saved = [], synced = [], link = 'https://cal.example/1.ics?s=SECRET'; let answer = () => new Response('BEGIN:VCALENDAR\nEND:VCALENDAR'), last = '';
  t.mock.method(console, 'error', (...a) => saved.push(a.join(' ')));
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u);
    if (u === link) return answer();
    if (u.includes('sync_channel')) { synced.push(o.body); return Response.json(null); }
    if (o.method === 'PATCH') { const b = JSON.parse(o.body); if (b.last_error) { last = b.last_error; saved.push(last); } return Response.json([]); }
    if (u.includes('/channels?')) return Response.json([{ id: id(5), home: id(6), name: 'Airbnb', import_url: link, last_sync: null, last_error: last }]);
    if (u.includes('channel=eq')) return Response.json([{ id: id(7) }]);
    return Response.json([]);
  });
  const run = () => sync(new Request('https://x', { method: 'POST', headers: { 'x-sync-key': 'k' } }));
  await run(); assert.equal(synced.length, 0); assert.match(last, /came back empty/); await run(); assert.equal(synced.length, 1);
  answer = () => { throw new TypeError(`Failed to parse URL from ${link}`); }; const r = await (await run()).text();
  assert.match(last, /could not reach/); assert.doesNotMatch(saved.join() + r, /SECRET/);
});

test('dates in a message are kept, phone numbers are not', async () => {
  const w = await world(), clean = async x => (await w.db.query('select no_contacts($1) t', [x])).rows[0].t;
  for (const x of ['Can we come 2027-04-10 to 2027-04-17?', 'April 4-10 2027, 4 of us']) assert.equal(await clean(x), x);
  for (const x of ['+1 (555) 010-9999', '624 123 4567', '5550109999']) assert.equal(await clean('Call ' + x), 'Call [number left out]');
});

test('joining functions turn an assistant away by themselves', async () => {
  const w = await world(); await w.db.query(`insert into applications (person, name, email, wants, status) values ($1, 'Ana', 'ana@x.com', '', 'draft')`, [ana]);
  await w.db.exec(`select set_config('request.jwt.claims', '{"client_id":"a"}', false)`);
  assert.equal((await w.as('authenticated', ana, 'select my_application() a'))[0].a, null); await assert.rejects(w.as('authenticated', ana, 'select withdraw_application()'));
  await w.db.exec(`select set_config('request.jwt.claims', '', false)`); assert.ok((await w.as('authenticated', ana, 'select my_application() a'))[0].a);
});

test('only we can say a card payment was refunded', async () => {
  const w = await world(), b = await w.ask(40, 47), at = new Date().toISOString();
  await w.as('authenticated', ana, 'update bookings set refunded_at = $1 where id = $2', [at, b.id]); assert.equal((await w.db.query('select refunded_at r from bookings')).rows[0].r, null);
  await w.db.query('update bookings set refunded_at = $1 where id = $2', [at, b.id]); assert.ok((await w.db.query('select refunded_at r from bookings')).rows[0].r);
});

test('the same week next year is offered only when it can be booked', async () => {
  const w = await world(), stay = async n => (await w.db.query(`insert into bookings (home, status, checkin, checkout, guests, name, total, paid) values ($1, 'confirmed', $2, $3, 2, 'Bo', 100, 100) returning guest_key k`, [w.home, D(-n), D(0)])).rows[0].k;
  const again = async k => (await w.as('service_role', null, 'select guest_stay($1) s', [k]).catch(() => w.db.query('select guest_stay($1) s', [k]).then(r => r.rows)))[0].s.again;
  const short = await stay(1); assert.equal(await again(short), null); await w.db.exec('delete from bookings'); assert.ok(await again(await stay(20)));
});

test('an email to a guest from another site never asks for money', () => {
  const b = { name: 'Bo', checkin: D(5), checkout: D(9), guests: 1, total: 5000, paid: 0 };
  assert.doesNotMatch(confirmation({ ...b, channel: 'x' }, 'H', '', 'https://p', true), /pay|Total|\$/); assert.match(confirmation(b, 'H'), /1 guest\.[^]*Still to pay/);
});
