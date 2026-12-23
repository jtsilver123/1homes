import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { mailer } from '../lib/server/email.ts';
import { handler } from '../lib/server/review.ts';
import { thanks } from '../lib/messages.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site' });
const us = id(1), ana = id(2), ben = id(3), D = n => add(today(), n), WORDS = 'We loved the terrace.';
/** Ana owns the first home and Ben another. */
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], ben: [ben, 'ben@x.com'] }, team: [us] });
  const { id: home, slug } = (await db.query(`update homes set status = 'live' returning id, slug`)).rows[0], other = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h;
  for (const [h, e] of [[home, 'ana@x.com'], [other, 'ben@x.com']]) await as('service_role', null, 'select add_owner($1, $2, true)', [h, e]);
  const S = (q, a) => as('service_role', null, q, a), O = (who, q, a) => as('authenticated', who, q, a), G = (q, a) => as('anon', null, q, a), channel = (await db.query('select id from channels where home = $1 limit 1', [home])).rows[0].id;
  const stay = async (over = {}, by = null) => {
    const b = { home, status: 'confirmed', checkin: D(-20), checkout: D(-15), name: 'Sam Secret', email: 'sam@x.com', total: 0, ...over }, k = Object.keys(b);
    const [{ id: i }] = await as(by ? 'authenticated' : 'service_role', by, `insert into bookings (${k}) values (${k.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(b));
    return (await db.query('select * from bookings where id = $1', [i])).rows[0];
  };
  const may = async b => (await G('select my_review($1) r', [b.guest_key]))[0].r, leave = async (b, words = WORDS) => (await S('select leave_review($1, $2, $3) r', [b.guest_key, 'Sam', words]))[0].r;
  const shown = async () => (await G('select get_site($1) s', [slug]))[0].s.reviews;
  return { db, as, S, O, G, home, other, channel, stay, may, leave, shown };
}

test('only a guest who booked here and has left can write, once', async () => {
  const w = await world(), good = await w.stay();
  assert.deepEqual(await w.may(good), { first: 'Sam', words: '', reply: '', removed: '' });
  const no = [await w.stay({ checkin: D(-3), checkout: D(2) }), await w.stay({ checkin: D(-40), checkout: D(-35), status: 'cancelled' }), await w.stay({ checkin: D(-50), checkout: D(-45), channel: w.channel }), await w.stay({ checkin: D(-60), checkout: D(-55), gift: { from: 'Ana' } }),
    await w.stay({ checkin: D(-70), checkout: D(-65), advisor: { name: 'A', agency: 'B' } }), await w.stay({ checkin: D(-400), checkout: D(-390) }), await w.stay({ checkin: D(-80), checkout: D(-75) }, ana)];
  for (const b of no) { assert.equal(await w.may(b), null); await assert.rejects(w.leave(b), /Only a guest who booked here/); }
  // An owner cannot turn a booking site's stay, or one they typed in, into one a guest can vouch for.
  await w.O(ana, 'update bookings set channel = null where id = $1', [no[2].id]);
  assert.equal((await w.db.query('select channel from bookings where id = $1', [no[2].id])).rows[0].channel, null);
  await w.O(ana, 'update bookings set typed = false where id = any($1)', [[no[2].id, no[6].id]]).catch(() => {});
  for (const b of [no[2], no[6]]) assert.equal(await w.may(b), null);
  for (const [f, l] of [['', WORDS], ['Sam', 'short'], ['Sam', 'x'.repeat(1501)]]) await assert.rejects(w.S('select leave_review($1, $2, $3)', [good.guest_key, f, l]), /Please/);
  await w.leave(good); await assert.rejects(w.leave(good), /already written/);
  await assert.rejects(w.G('select leave_review($1, $2, $3)', [good.guest_key, 'Sam', WORDS]), /permission denied/);
});

test('the public page gets the words, first name, month and answer, and nothing else', async () => {
  const w = await world(); await w.leave(await w.stay());
  assert.deepEqual(await w.shown(), [{ first: 'Sam', month: D(-20).slice(0, 7), words: WORDS, reply: '' }]);
  await assert.rejects(w.G('select * from reviews'), /permission denied/);
});

test('owners can only answer and report, at their own home; only we take one down', async () => {
  const w = await world(), b = await w.stay(), { key } = await w.leave(b), [r] = await w.O(ana, 'select * from reviews');
  assert.deepEqual(await w.O(ben, 'select * from reviews'), []);
  for (const q of [`update reviews set words = 'changed words'`, 'delete from reviews', `insert into reviews (booking, home, first, stayed, words) values ('${b.id}', '${w.home}', 'A', now(), 'made up words')`, 'select * from review_keys']) await assert.rejects(w.O(ana, q), /permission denied/, q);
  await assert.rejects(w.O(ana, `select judge_review($1, true, 'x')`, [r.id]));
  for (const f of ['reply_review', 'report_review']) await assert.rejects(w.O(ben, `select ${f}($1, 'Hi')`, [r.id]), /no longer here/);
  await w.O(ana, `select reply_review($1, ' Thank you ')`, [r.id]); assert.equal((await w.shown())[0].reply, 'Thank you'); assert.equal((await w.may(b)).reply, 'Thank you');
  await assert.rejects(w.O(ana, `select report_review($1, '')`, [r.id]), /tell us/);
  await w.O(ana, `select report_review($1, 'Not true')`, [r.id]); assert.equal((await w.shown()).length, 1); // still up until we decide
  await w.O(us, 'select judge_review($1, false)', [r.id]); assert.equal((await w.O(ana, 'select reported_at a from reviews'))[0].a, null);
  await assert.rejects(w.O(us, 'select judge_review($1, true)', [r.id]), /which rule/);
  await w.O(us, `select judge_review($1, true, 'Shares a phone number')`, [r.id]);
  assert.deepEqual(await w.shown(), []); assert.equal((await w.may(b)).removed, 'Shares a phone number'); assert.equal((await w.O(ana, 'select removed_why w from reviews'))[0].w, 'Shares a phone number');
  await assert.rejects(w.G('select drop_review($1)', [key]), /nothing here/); await assert.rejects(w.leave(b), /already written/);
});

test('only the guest’s own emailed key takes a review down, not the stay link owners also hold', async () => {
  const w = await world(), b = await w.stay(), { key } = await w.leave(b);
  await assert.rejects(w.O(ana, 'select drop_review($1)', [b.guest_key]), /nothing here/); assert.equal((await w.shown()).length, 1);
  await w.G('select drop_review($1)', [key]); assert.deepEqual(await w.shown(), []); assert.equal((await w.may(b)).words, '');
});

test('the route saves, tells the owner and the guest, and survives a failed email', async t => {
  const w = await world(), b = await w.stay(), sent = []; let down = false;
  t.mock.method(console, 'error', () => {}); t.mock.method(mailer, 'send', async m => { if (down) throw new Error('down'); sent.push(m); });
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    const url = new URL(String(u)), fn = /rpc\/(\w+)/.exec(url.pathname)?.[1];
    try {
      if (!fn) return Response.json(await w.S(`select * from ${url.pathname.split('/').pop()} where id = $1`, [url.searchParams.get('id').slice(3)]));
      const a = JSON.parse(o.body), k = Object.keys(a), rows = await w.S(`select ${fn}(${k.map((x, i) => `${x} => $${i + 1}`)}) r`, Object.values(a));
      return Response.json(fn === 'owner_emails' ? rows.map(r => r.r).flat() : rows[0].r);
    } catch (e) { return Response.json({ code: e.code, message: e.message }, { status: 400 }); }
  });
  const post = (body, headers) => handler(new Request('https://site/api/review', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers }));
  for (const bad of ['', 'null', '{', { key: 'x' }, { key: 5 }]) assert.equal((await post(bad)).status, 404);
  assert.equal((await post({}, { 'content-length': '999999' })).status, 413);
  const none = await post({ key: id(77), first: 'A', words: WORDS }); assert.equal(none.status, 409); assert.match((await none.json()).error, /Only a guest/);
  assert.equal((await post({ key: b.guest_key, first: 'Sam', words: WORDS })).status, 200); assert.equal(sent.length, 2);
  const { key } = (await w.db.query('select key from review_keys')).rows[0], owner = sent.find(m => [m.to].flat().includes('ana@x.com')), guest = sent.find(m => m.to === 'sam@x.com');
  assert.ok(owner.text.includes(WORDS)); assert.ok(!owner.text.includes(key)); assert.ok(guest.text.includes(`/stay/${b.guest_key}?mine=${key}`));
  down = true; const c = await w.stay({ checkin: D(-30), checkout: D(-25) });
  assert.equal((await post({ key: c.guest_key, first: 'Sam', words: WORDS })).status, 200); assert.equal((await w.shown()).length, 2);
});

test('the thank-you asks for a few words only when they can write them', () => {
  const s = { checkin: '2026-01-01', checkout: '2026-01-05', name: 'Sam' };
  assert.match(thanks(s, 'Home', 'x'), /few words/);
  for (const o of [{ typed: true }, { channel: 'c' }, { gift: { from: 'A' } }, { advisor: { name: 'A' } }]) assert.doesNotMatch(thanks({ ...s, ...o }, 'Home', 'x'), /few words/);
});
