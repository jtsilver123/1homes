import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id, migrate } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { SAMPLE } from '../lib/site.ts';
import { mailer } from '../lib/server/email.ts';
import { handler as invite } from '../lib/server/invite.ts';
import { bank, pay } from '../phase2/server/payouts.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', STRIPE_SECRET_KEY: 'sk', SITE_URL: 'https://site' });
const D = n => add(today(), n), us = id(1), ana = id(2), ben = id(3), faker = id(4);
const people = { us: [us, 'us@x.com'], ana: [ana, 'Ana@x.com'], ben: [ben, 'ben@x.com'], faker: [faker, 'ana@x.com', false] };

/** Two live homes: Ana runs the first, Ben the second. */
async function world() {
  const { db, as } = await database({ people, team: [us] });
  const first = (await db.query('select id from homes')).rows[0].id;
  const second = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h;
  await db.query(`update homes set status = 'live', direct_pct = 8`);
  await db.query(`insert into owners values ($1, 'ana@x.com'), ($2, 'ben@x.com')`, [first, second]);
  const stay = async (home, a, b, x = '') => (await as('service_role', null, `insert into bookings (home, status, checkin, checkout, name, total${x && ', channel'}) values ($1, 'confirmed', $2, $3, 'Guest', 1000${x && `, '${x}'`}) returning id`, [home, D(a), D(b)]))[0].id;
  return { db, as, first, second, stay };
}

test('one owner cannot see or change anything of another’s', async () => {
  const { as, first, second, stay } = await world();
  const theirs = await stay(second, 10, 14); await stay(first, 10, 14); // the same dates in two homes do not clash
  const A = (sql, args) => as('authenticated', ana, sql, args);
  assert.deepEqual((await A('select id from homes')).map(h => h.id), [first]);
  for (const t of ['my_bookings', 'channels', 'tasks', 'owners']) {
    const rows = await A(`select home from ${t}`);
    assert.ok(rows.length && rows.every(r => r.home === first), t);
  }
  for (const t of ['bookings', 'channels', 'tasks']) {
    const col = t === 'bookings' ? 'notes' : 'name';
    assert.equal((await A(`update ${t} set ${col} = 'x' where home = $1 returning id`, [second])).length, 0, t);
    if (t === 'bookings') await assert.rejects(A(`delete from bookings`), /permission denied/); // cancelled, never deleted
    else assert.equal((await A(`delete from ${t} where home = $1 returning id`, [second])).length, 0, t);
  }
  assert.equal((await A(`update homes set data = '{}' where id = $1 returning id`, [second])).length, 0);
  await assert.rejects(A(`insert into bookings (home, status, checkin, checkout) values ($1, 'blocked', $2, $3)`, [second, D(30), D(32)]), /row-level security/);
  await assert.rejects(A(`insert into channels (home, name) values ($1, 'Mine')`, [second]), /row-level security/);
  const task = (await as('service_role', null, 'select id from tasks where home = $1 limit 1', [second]))[0].id;
  await assert.rejects(A('insert into task_done (booking, task) values ($1, $2)', [theirs, task]), /row-level security/);
  // Pointing a stay of one's own at another home, or at another home's channel
  const mine = (await A('select id from bookings'))[0].id, channel = (await as('service_role', null, 'select id from channels where home = $1 limit 1', [second]))[0].id;
  await assert.rejects(A('update bookings set home = $1 where id = $2', [second, mine]), /another home/);
  await assert.rejects(A('update bookings set channel = $1 where id = $2', [channel, mine]), /another home/);
  assert.equal((await as('authenticated', us, 'select * from homes')).length, 2);
  assert.equal((await as('authenticated', us, 'select * from my_bookings')).length, 2);
});

test('an unconfirmed email, or none, opens nothing', async () => {
  const { as, first, stay } = await world(); await stay(first, 5, 8);
  for (const who of [faker, id(9)]) assert.equal((await as('authenticated', who, 'select * from homes')).length, 0);
  for (const t of ['homes', 'owners', 'payouts']) await assert.rejects(as('anon', null, `select * from ${t}`), /permission denied/);
  await assert.rejects(as('anon', null, 'select export_key from channels'), /permission denied/);
  await assert.rejects(as('anon', null, 'select * from bookings'), /permission denied/);
  for (const f of [`owner_emails('${first}')`, `quote('${first}', current_date, current_date + 5, 2)`, `add_home('a', 'a')`, 'my_homes()']) await assert.rejects(as('anon', null, `select ${f}`), /permission denied/, f);
});

test('owners cannot make themselves owners, go live, or touch fees and card money', async () => {
  const { as, first, second, stay } = await world(), b = await stay(first, 20, 24);
  const A = (sql, args) => as('authenticated', ana, sql, args);
  await assert.rejects(A(`insert into owners values ($1, 'ana@x.com')`, [second]), /row-level security/);
  assert.equal((await A('delete from owners returning home')).length, 0);
  await assert.rejects(A(`insert into admins values ($1)`, [ana]), /permission denied|row-level security/);
  await assert.rejects(A(`select add_home('Mine', 'mine')`), /Only our team/);
  for (const set of [`status = 'paused'`, `slug = 'new'`, 'direct_pct = 0', `stripe_account = 'acct_x'`, 'payouts_on = true', `data = data || '{"instantBook":true}'`]) await assert.rejects(A(`update homes set ${set}`), /Only our team/, set);
  assert.equal((await A(`update homes set data = data || '{"baseRate":999}' returning id`)).length, 1);
  await A(`update bookings set our_pct = 0, card_paid = 5000, stripe_session = 'cs_x' where id = $1`, [b]);
  const row = (await as('service_role', null, 'select our_pct, card_paid, stripe_session from bookings where id = $1', [b]))[0];
  assert.deepEqual([+row.our_pct, +row.card_paid, row.stripe_session], [8, 0, null]);
  await A(`insert into bookings (home, status, checkin, checkout, our_pct, card_paid) values ($1, 'confirmed', $2, $3, 0, 900)`, [first, D(40), D(42)]);
  const made = (await A('select our_pct, card_paid from bookings where checkin = $1', [D(40)]))[0];
  assert.deepEqual([+made.our_pct, +made.card_paid], [0, 0]); // a stay an owner types in is their own guest
  await assert.rejects(A(`insert into payouts values ('${b}', '${first}', 1, 0, 0, 1, 't')`), /permission denied/);
});

test('our fee is fixed when a stay is booked, and stays from other platforms are free', async () => {
  const { as, first, stay } = await world(), channel = (await as('service_role', null, 'select id from channels where home = $1 order by sort limit 1', [first]))[0].id;
  const direct = await stay(first, 20, 24), air = await stay(first, 30, 34, channel);
  await as('authenticated', us, 'update homes set direct_pct = 50');
  const pct = async b => +(await as('service_role', null, 'select our_pct from bookings where id = $1', [b]))[0].our_pct;
  assert.deepEqual([await pct(direct), await pct(air)], [8, 0]); // other platforms are free
});

test('guests see live homes only, and no fees or guests', async () => {
  const { as, first, second, stay } = await world(); await stay(first, 20, 24);
  await as('authenticated', us, `update homes set status = 'draft' where id = $1`, [second]);
  const sites = (await as('anon', null, 'select get_sites() s'))[0].s;
  assert.deepEqual(sites.map(s => s.id), [first]);
  assert.deepEqual(Object.keys(sites[0]).sort(), ['blocks', 'id', 'reviews', 'settings', 'slug']);
  assert.doesNotMatch(JSON.stringify(sites), /Guest"|pct|stripe/);
  assert.equal((await as('anon', null, `select get_site('second') s`))[0].s, null);
  await assert.rejects(as('service_role', null, `select request_stay($1, $2, $3, 2, 'G', 'g@x.com')`, [second, D(50), D(55)]), /not open for booking/);
});

test('upgrading keeps the first home’s stays, checklist, prices and card payments', async () => {
  const { db } = await database({ upTo: '0006' });
  await db.exec(`update settings set data = data || '{"baseRate":1777}'; insert into bookings (status, checkin, checkout, name, total, paid, stripe_session) values ('confirmed', '2027-03-01', '2027-03-05', 'Old', 900, 900, 'cs_1'), ('confirmed', '2027-04-01', '2027-04-05', 'Cash', 700, 700, null)`);
  await migrate(db, '0006');
  const h = (await db.query('select * from homes')).rows;
  assert.equal(h.length, 1); assert.equal(h[0].data.baseRate, 1777);
  assert.deepEqual(h[0].data.home, SAMPLE.home); // the database and lib/site.ts start from the same details
  const b = (await db.query('select home, card_paid from bookings order by checkin')).rows;
  assert.ok(b.every(x => x.home === h[0].id)); assert.deepEqual(b.map(x => +x.card_paid), [900, 0]);
  assert.equal((await db.query('select 1 from tasks where home = $1', [h[0].id])).rows.length, 7);
});

const post = (who, body) => new Request('https://site/x', { method: 'POST', headers: { authorization: `Bearer ${who}` }, body: JSON.stringify(body) });
const HOME = id(20), STAY = id(21);
function server(t, { home = {}, booking = {}, charge = {}, payouts = [], transfers = [], insert, credit = 0 } = {}) {
  const calls = [], charged = { id: 'ch_1', amount: 100000, amount_refunded: 0, disputed: false, balance_transaction: { fee: 2930, currency: 'usd' }, ...charge };
  t.mock.method(console, 'error', () => {});
  t.mock.method(mailer, 'send', async m => { calls.push(['mail', m]); });
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u); const method = o.method ?? 'GET', body = String(o.body ?? ''), who = new Headers(o.headers).get('authorization'); calls.push([`${method} ${u}`, body, o]);
    if (u.endsWith('is_admin')) return Response.json(who === 'Bearer us');
    if (u.endsWith('my_homes')) return Response.json(['Bearer us', 'Bearer ana', 'Bearer alex'].includes(who) ? [HOME] : []);
    if (u.endsWith('waiting_owners')) return Response.json([{ home: HOME, email: 'partner@x.com' }]);
    if (u.endsWith('main_homes')) return Response.json(who === 'Bearer us' || who === 'Bearer ana' ? [HOME] : []); // Alex is the second owner
    if (u.endsWith('rpc/add_owner') && body.includes('third@x.com')) return Response.json({ code: 'P0001', message: 'This home already has two owners.' }, { status: 400 });
    if (u.includes('/homes?id=eq') && method === 'GET') return Response.json([{ id: HOME, data: SAMPLE, stripe_account: 'acct_1', payouts_on: true, ...home }]);
    if (u.includes('/bookings?id=eq')) return Response.json([{ id: STAY, home: HOME, status: 'confirmed', checkin: D(-1), checkout: D(3), total: 1000, card_paid: 1000, our_pct: 8, stripe_session: 'cs_1', ...booking }]);
    if (u.includes('/owners?')) return Response.json([{ email: 'ana@x.com' }]);
    if (u.endsWith('rpc/take_credit')) return Response.json(credit);
    if (u.includes('/payouts?')) return Response.json(payouts);
    if (u.endsWith('/payouts') && insert) return insert();
    if (u.includes('v1/transfers?')) return Response.json({ data: transfers });
    if (u.endsWith('v1/transfers')) { const p = new URLSearchParams(body); return Response.json({ id: 'tr_1', amount: +p.get('amount'), metadata: { gross: p.get('metadata[gross]'), card_fee: p.get('metadata[card_fee]'), our_fee: p.get('metadata[our_fee]'), credit: p.get('metadata[credit]') } }); }
    if (u.includes('checkout/sessions/')) return Response.json({ payment_intent: { latest_charge: charged } });
    if (u.endsWith('v1/accounts')) return Response.json({ id: 'acct_new' });
    if (u.includes('v1/accounts/')) return Response.json({ payouts_enabled: true, capabilities: { transfers: 'active' } });
    if (u.includes('account_sessions')) return Response.json({ client_secret: 'secret' });
    return new Response(null, { status: 204 });
  });
  return { calls, moved: () => calls.filter(([c]) => c === 'POST https://api.stripe.com/v1/transfers') };
}

test('a payout is the card payment less refunds, the card charge and our fee, and only we can send it', async t => {
  let w = server(t);
  for (const who of ['', 'ana', 'stranger']) assert.equal((await pay(post(who, { booking: STAY }))).status, 403);
  assert.equal(w.moved().length, 0);
  assert.equal((await pay(post('us', { booking: STAY }))).status, 200);
  const sent = new URLSearchParams(w.moved()[0][1]);
  assert.deepEqual([sent.get('amount'), sent.get('destination'), sent.get('source_transaction')], ['89070', 'acct_1', 'ch_1']); // 1000 - 29.30 - 80
  assert.ok(w.moved()[0][2].headers['idempotency-key']);
  assert.deepEqual(JSON.parse(w.calls.find(([c]) => c === 'POST https://db/rest/v1/payouts')[1]), { booking: STAY, home: HOME, gross: 1000, card_fee: 29.3, our_fee: 80, credit: 0, net: 890.7, transfer: 'tr_1' });
  t.mock.restoreAll(); w = server(t, { credit: 30 });
  await pay(post('us', { booking: STAY }));
  assert.equal(new URLSearchParams(w.moved()[0][1]).get('amount'), '92070'); // 1000 - 29.30 - (80 - 30 of credit)
  assert.match(w.calls.find(([c]) => c === 'POST https://db/rest/v1/payouts')[1], /"our_fee":50,"credit":30/);
  t.mock.restoreAll(); w = server(t, { charge: { amount_refunded: 50000 } });
  await pay(post('us', { booking: STAY }));
  assert.equal(new URLSearchParams(w.moved()[0][1]).get('amount'), '43070'); // 500 - 29.30 - 40
});

test('nothing is paid early, twice, during a dispute, or without a bank', async t => {
  for (const [why, o] of Object.entries({ 'before arrival': { booking: { checkin: D(1) } }, cancelled: { booking: { status: 'cancelled' } }, 'not paid by card': { booking: { card_paid: 0 } }, 'no bank': { home: { payouts_on: false, stripe_account: null } }, 'paid already': { payouts: [{ booking: STAY }] }, disputed: { charge: { disputed: true } }, refunded: { charge: { amount_refunded: 100000 } }, 'other currency': { charge: { balance_transaction: { fee: 1, currency: 'cad' } } } })) {
    const w = server(t, o);
    assert.equal((await pay(post('us', { booking: STAY }))).status, 409, why);
    assert.equal(w.moved().length, 0, why); t.mock.restoreAll();
  }
  const w = server(t, { transfers: [{ id: 'tr_0', amount: 89070, metadata: { gross: '100000', card_fee: '2930', our_fee: '8000' } }] }); // sent, but recording it failed
  assert.equal((await pay(post('us', { booking: STAY }))).status, 200);
  assert.equal(w.moved().length, 0);
  assert.ok(w.calls.some(([c, b]) => c.endsWith('/payouts') && /tr_0/.test(b)));
});

test('bank setup: the home’s main owner and us only, one Stripe account, US or Canada', async t => {
  let w = server(t, { home: { stripe_account: null } });
  assert.equal((await bank(post('stranger', { home: HOME, country: 'US' }))).status, 403);
  assert.equal((await bank(post('alex', { home: HOME, country: 'US' }))).status, 403);
  assert.equal((await bank(post('ana', { home: id(99), country: 'US' }))).status, 403);
  assert.equal((await bank(post('ana', { home: HOME, country: 'MX' }))).status, 400);
  assert.ok(!w.calls.some(([c]) => c.includes('stripe.com')));
  assert.deepEqual(await (await bank(post('ana', { home: HOME, country: 'CA' }))).json(), { secret: 'secret' });
  assert.equal(new URLSearchParams(w.calls.find(([c]) => c.endsWith('v1/accounts'))[1]).get('country'), 'CA');
  assert.ok(w.calls.some(([c, b]) => c.startsWith('PATCH') && /acct_new/.test(b)));
  t.mock.restoreAll(); w = server(t, { home: { payouts_on: false } });
  assert.deepEqual(await (await bank(post('ana', { home: HOME, check: true }))).json(), { ready: true });
  assert.ok(!w.calls.some(([c]) => c.endsWith('v1/accounts')));
});

test('only we and a home’s main owner can add owners, and a failed email still leaves them added', async t => {
  const w = server(t);
  for (const who of ['', 'stranger', 'alex']) assert.equal((await invite(post(who, { home: HOME, email: 'new@x.com' }))).status, 403);
  assert.equal((await invite(post('ana', { home: id(99), email: 'new@x.com' }))).status, 403);
  assert.equal((await invite(post('ana', { home: HOME, email: 'third@x.com' }))).status, 409);
  assert.deepEqual(await (await invite(post('ana', { home: HOME, email: 'partner@x.com' }))).json(), { sent: true });
  assert.equal(JSON.parse(w.calls.filter(([c]) => c.endsWith('rpc/add_owner')).at(-1)[1]).p_team, false);
  assert.deepEqual(await (await invite(post('us', { home: HOME, email: ' New@X.com ' }))).json(), { sent: true });
  assert.deepEqual(JSON.parse(w.calls.filter(([c]) => c.endsWith('rpc/add_owner')).at(-1)[1]), { p_home: HOME, p_email: 'new@x.com', p_team: true });
  mailer.send.mock.mockImplementation(async () => { throw new Error('down'); });
  assert.deepEqual(await (await invite(post('us', { home: HOME, email: 'b@x.com' }))).json(), { sent: false });
});

test('someone added but not signed in yet shows as waiting, and only then can the email go again', async t => {
  const w = server(t), again = (who, email) => invite(post(who, { home: HOME, email, again: true }));
  assert.equal((await again('alex', 'partner@x.com')).status, 403); assert.equal((await again('ana', 'ana@x.com')).status, 409);
  assert.deepEqual(await (await again('ana', 'partner@x.com')).json(), { sent: true });
  assert.ok(!w.calls.some(([c]) => c.endsWith('rpc/add_owner')));
  const { db, as } = await database({ people: { ana: [id(2), 'ana@x.com'], bo: [id(3), 'bo@x.com'] } }), home = (await db.query('select id from homes')).rows[0].id, list = who => as('authenticated', who, 'select email from waiting_owners()');
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']); await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'new@x.com']);
  assert.deepEqual((await list(id(2))).map(o => o.email), ['new@x.com']); assert.deepEqual(await list(id(3)), []);
  await assert.rejects(as('anon', null, 'select * from waiting_owners()'), /permission denied/);
});

test('owners who ask to join reach us and nobody else', async () => {
  const { as } = await world(), ask = (who = 'new@x.com', wants = 'both') => as('service_role', null, `select apply('Sam', $1, 'Pedregal', $2, 'Hello')`, [who, wants]);
  await ask();
  await assert.rejects(as('anon', null, `select apply('Sam', 'a@x.com', '', 'rent', '')`), /permission denied/);
  await assert.rejects(ask('nope'), /valid email/); await assert.rejects(ask('b@x.com', 'free stay'), /choose/);
  await assert.rejects(as('anon', null, 'select * from applications'), /permission denied/);
  assert.equal((await as('authenticated', ana, 'select * from applications')).length, 0);
  assert.equal((await as('authenticated', us, 'select * from applications')).length, 1);
  await ask(); await ask(); await assert.rejects(ask(), /already have your details/);
});
