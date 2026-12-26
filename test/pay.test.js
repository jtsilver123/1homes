import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { arrived, cancelled, confirmation, confirmedSubject, partly } from '../lib/messages.ts';
import { paysOwner } from '../lib/found.ts';
import { OPEN } from '../lib/phase.ts';
import { we } from '../lib/voice.ts';
import { read, sentAmount, sentWords, written } from '../lib/howtopay.ts';
import { handler as checkout } from '../lib/server/checkout.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site', STRIPE_SECRET_KEY: 'sk', RESEND_API_KEY: 're', EMAIL_FROM: 'a@site' });
const us = id(1), ana = id(2), alex = id(3), D = n => add(today(), n), HOW = 'Bank transfer to Ana, Sample Bank', WORDS = 'Please be kind to the home and follow the house rules. '.repeat(5).trim();
/** Ana is the main owner, Alex the second. Card payment is on. */
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], alex: [alex, 'alex@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', direct_pct = 10, data = data || '{"payOnline": true, "instantBook": true}' returning id`)).rows[0].id;
  for (const e of ['ana@x.com', 'alex@x.com']) await as('service_role', null, 'select add_owner($1, $2, true)', [home, e]);
  const S = (sql, a) => as('service_role', null, sql, a), page = async k => (await S('select guest_stay($1) s', [k]))[0].s, get = async i => (await db.query('select * from bookings where id = $1', [i])).rows[0];
  const ask = async (a, b, email) => (await S(`select request_stay($1, $2, $3, 2, $5, $4) r`, [home, D(a), D(b), email, `Guest ${email.split('@')[0]}`]))[0].r;
  const how = (who, text) => as('authenticated', who, `insert into guides (home, pay) values ($1, $2) on conflict (home) do update set pay = excluded.pay`, [home, text]);
  return { db, as, S, home, page, get, ask, how };
}

test('an owner’s own guest pays the owner, and a guest we found pays by card', async () => {
  const w = await world(), found = await w.ask(100, 110, 'f@x.com'), own = await w.ask(120, 130, 'o@x.com'); await w.S('select sent_by_owner($1)', [own.id]); await w.how(ana, HOW);
  assert.deepEqual([(await w.page(own.key)).pay, (await w.page(own.key)).payable], ['', false]); // nothing before the owner says yes
  await w.db.query(`update bookings set status = 'confirmed'`);
  const f = await w.page(found.key), o = await w.page(own.key);
  assert.deepEqual([f.payable, f.theirs, f.pay], [true, false, '']); assert.deepEqual([o.payable, o.theirs, o.pay], [false, true, HOW]);
  await w.db.query('update bookings set paid = total where id = $1', [own.id]); assert.equal((await w.page(own.key)).pay, '');
  // Near arrival the welcome guide opens, and still says nothing about payment to a guest we found.
  await w.db.query('update bookings set checkin = $2, checkout = $3 where id = $1', [found.id, D(2), D(6)]); const g = await w.page(found.key); assert.ok(g.guide); assert.doesNotMatch(JSON.stringify(g), /Sample Bank/);
});

test('only the main owner decides where their guests send money', async () => {
  const w = await world(); await w.how(ana, HOW);
  for (const who of [alex, us]) await assert.rejects(w.how(who, 'Pay me instead'), /Only the main owner/);
  await w.as('authenticated', alex, `update guides set wifi = 'new' where home = $1`, [w.home]); // the rest of the guide is still shared
  assert.deepEqual((await w.db.query('select pay, wifi from guides')).rows[0], { pay: HOW, wifi: 'new' });
  await w.db.query('delete from guides'); await assert.rejects(w.how(alex, 'Pay me'), /Only the main owner/); await assert.rejects(w.as('anon', null, 'select pay from guides'), /permission denied/);
});

test('with instant card payment on, an owner’s own guest asks instead, and is never sent to pay us', async t => {
  const w = await world(), calls = []; t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, o = {}) => {
    const u = new URL(url), body = o.body && typeof o.body === 'string' ? JSON.parse(o.body) : {}; calls.push(u.host);
    if (u.host === 'api.stripe.com') return Response.json({ id: 'cs_1', url: 'https://stripe/pay' });
    if (u.host !== 'db') return Response.json({});
    const name = u.pathname.split('/').pop(), k = Object.keys(body);
    if (u.pathname.includes('/rpc/')) { const r = await w.S(`select * from ${name}(${k.map((x, i) => `${x} => $${i + 1}`)})`, k.map(x => typeof body[x] === 'object' && body[x] ? JSON.stringify(body[x]) : body[x])); return Response.json(name === 'add_stay' ? r[0] : r.map(x => Object.values(x)[0])); }
    const at = u.searchParams.get('id')?.slice(3);
    if (o.method === 'PATCH') { await w.S(`update ${name} set ${k.map((x, i) => `${x} = $${i + 2}`)} where id = $1`, [at, ...k.map(x => body[x])]); return Response.json([]); }
    return Response.json((await w.db.query(`select * from ${name}${at ? ' where id = $1' : ''}`, at ? [at] : [])).rows);
  });
  const go = async (a, x) => (await checkout(new Request('https://site/x', { method: 'POST', body: JSON.stringify({ home: w.home, checkin: D(a), checkout: D(a + 10), guests: 2, name: 'Sam', email: `s${a}@x.com`, ...x }) }))).json();
  assert.deepEqual(await go(100, {}), { url: 'https://stripe/pay' }); assert.ok(calls.includes('api.stripe.com')); calls.length = 0;
  const own = await go(120, { sent: true }), b = await w.get(own.id); assert.ok(own.key && !own.url); assert.deepEqual([b.status, b.sent, b.hold_until, +b.our_pct], ['request', true, null, 0]); assert.ok(!calls.includes('api.stripe.com'));
  // Dates the owner kept for this guest stay kept while they wait for a yes.
  const key = (await w.as('authenticated', ana, `insert into invites (kind, home, sender, name, checkin, checkout) values ('guest', $1, 'Ana', 'Sam', $2, $3) returning key`, [w.home, D(140), D(150)]))[0].key; await w.as('authenticated', ana, 'select hold_for($1, 7)', [key]);
  const kept = await go(140, { invite: key }); assert.equal((await w.get(kept.id)).status, 'request');
  assert.equal((await w.db.query('select status from bookings where held')).rows[0].status, 'hold');
});

const SENT = sentWords(9000);
test('a guest’s “I have sent it” names the amount, so a part payment brings the button back', () => {
  assert.equal(SENT, 'I have sent $9,000.'); assert.equal(sentAmount(SENT), '$9,000'); assert.notEqual(sentAmount(SENT), '$4,000'); assert.equal(sentAmount('I have sent $9,000. Call me'), undefined);
  const t = partly({ name: 'Bo Lee' }, 5000, 4000, 'https://p'); assert.match(t, /Hi Bo,[^]*\$5,000\. \$4,000 is still to pay[^]*https:\/\/p/);
  assert.match(confirmedSubject('H', 10), /yes/); assert.match(confirmedSubject('H'), /confirmed/);
});
test('the email says who to pay, and never where to send the money', () => {
  const b = { name: 'Bo', checkin: D(5), checkout: D(9), guests: 2, total: 500, paid: 0 }, say = (x, here) => confirmation({ ...b, ...x }, 'H', '', 'https://p', here);
  assert.equal(OPEN, false); // our own home, so the words are ours
  const yes = say({ sent: true, pay_by: '2027-01-01' }, true);
  assert.match(yes, /on your private page:\nhttps:\/\/p\n\n1\. Pay us directly: \$500 by Friday, January 1, 2027\. How to pay is on the page\.\n2\. Tap “I have sent it”[^]*\n3\. /); assert.doesNotMatch(yes, /zelle|venmo|send to|by card|the owners/i);
  assert.match(say({ sent: true, needs_sign: true, paid: 200 }, true), /Still to pay: \$300[^]*1\. Read and sign the rental agreement\.\n2\. Pay us directly: \$300/); assert.doesNotMatch(say({ sent: true, paid: 500 }, true), /Pay us/);
  assert.match(say({ sent: true }, false), /Reply to this email to ask how to pay/); assert.match(say({}, true), /pay by card/);
});

test('a cancelled guest is told who has their money', () => {
  const b = { name: 'Bo', checkin: add(today(), 5), checkout: add(today(), 9), guests: 2, total: 500, paid: 500 };
  assert.match(cancelled({ ...b, sent: true }, 'H'), /paid the owners directly, so they will write/);
  assert.match(cancelled(b, 'H'), /We will write to you about your payment/);
  assert.doesNotMatch(cancelled({ ...b, sent: true, paid: 0 }, 'H'), /payment|directly/);
});

test('phase 1A: with no card payment, guests of our own home see how to pay us, and phase 1B hides it', async () => {
  const w = await world(); await w.how(ana, HOW);
  const set = x => w.db.query('update homes set data = data || $1', [JSON.stringify(x)]), row = async i => { const b = await w.get(i); return paysOwner(b, (await w.db.query('select data from homes')).rows[0].data.payOnline); };
  await w.db.query('update homes set direct_pct = 0'); await set({ payOnline: false, instantBook: false, agreement: { live: true, text: WORDS } });
  const { id: b, key } = await w.ask(100, 110, 'f@x.com'); assert.equal((await w.page(key)).pay, ''); // not before we say yes
  await w.db.query(`update bookings set status = 'confirmed'`); assert.equal((await w.page(key)).pay, ''); // nor before they sign
  await w.S('select sign_stay($1, $2, $3)', [key, 'Fay Reed', (await w.page(key)).agreement.text]);
  let s = await w.page(key); assert.deepEqual([s.pay, s.payable, s.found, await row(b)], [HOW, false, false, true]);
  await w.S('select guest_write($1, $2)', [key, SENT]); s = await w.page(key); assert.deepEqual([s.said[0].body, s.paid, s.pay], [SENT, 0, HOW]); // their word marks nothing as paid
  await set({ payOnline: true }); s = await w.page(key); assert.deepEqual([s.pay, s.payable, await row(b)], ['', true, false]);
  await set({ payOnline: false }); await w.db.query('update bookings set paid = total'); assert.equal((await w.page(key)).pay, '');
  // A stay with a fee on it never shows them, so nobody is sent around us.
  await w.db.query('update bookings set paid = 0, our_pct = 10'); assert.deepEqual([(await w.page(key)).pay, await row(b)], ['', false]);
});

test('Venmo is a choice, and the email about money names no account', () => {
  const f = { zelle: { 'Send to': 'a@x.com', 'Name it shows': 'Ana' }, venmo: { 'Send to': '@ana', 'Name it shows': 'Ana' } }; assert.match(written(f), /Venmo, in the US\nSend to: @ana/); assert.deepEqual(read(written(f)), f);
  assert.match(arrived({ name: 'Bo Lee' }, 500, 'https://p'), /Hi Bo,[^]*\$500 has arrived[^]*https:\/\/p/);
});

test('for our own home, guests read “we” and “us” in the right places', () => {
  for (const [from, to] of [['You told the owners on May 1.', 'You told us on May 1.'], ['The owners will reply.', 'We will reply.'], ['This is between you and the owners.', 'This is between you and us.'], ['If the owners say yes, pay the owners.', 'If we say yes, pay us.'], ['Reply to the owners’ email.', 'Reply to our email.']]) assert.equal(we(from), to);
});
