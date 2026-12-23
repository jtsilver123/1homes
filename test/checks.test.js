import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { handler, openPhoto, tidyChecks } from '../lib/server/checks.ts';
import { mailer } from '../lib/server/email.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site' });
const us = id(1), ana = id(2), alex = id(3), ben = id(4), cleo = id(5), dan = id(6), JPG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 1, 2);
/** Ana and Alex own the first home, Ben the second. Cleo and Dan both help at the first. The real database sits behind the real routes, and the bucket is a Map. */
async function world(t) {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], alex: [alex, 'alex@x.com'], ben: [ben, 'ben@x.com'], cleo: [cleo, 'cleo@x.com'], dan: [dan, 'dan@x.com'] }, team: [us] }), files = new Map(), sent = [];
  const home = (await db.query('select id from homes')).rows[0].id, other = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h, S = (q, a) => as('service_role', null, q, a);
  for (const [h, e] of [[home, 'ana@x.com'], [home, 'alex@x.com'], [other, 'ben@x.com']]) await S('select add_owner($1, $2, true)', [h, e]);
  for (const e of ['cleo@x.com', 'dan@x.com']) await S('select add_helper($1, $2)', [home, e]);
  t.mock.method(console, 'error', () => {}); t.mock.method(mailer, 'send', async m => { sent.push(m); });
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    const token = new Headers(o.headers).get('authorization').slice(7), who = token === 'svc' ? ['service_role', null] : ['authenticated', token], url = new URL(String(u)), fn = /rpc\/(\w+)/.exec(url.pathname)?.[1];
    try {
      if (!fn) { const table = url.pathname.split('/').pop(), of = url.searchParams.get('id').slice(3); return Response.json(await as(...who, table === 'checks' ? `select c.*, (select coalesce(jsonb_agg(jsonb_build_object('id', p.id)), '[]') from check_photos p where p.check_id = c.id and p.ready) check_photos from checks c where id = $1` : `select * from ${table} where id = $1`, [of])); }
      const a = JSON.parse(o.body || '{}'), k = Object.keys(a), set = (await S('select proretset s from pg_proc where proname = $1', [fn]))[0].s, rows = await as(...who, `select ${fn}(${k.map((x, i) => `${x} => $${i + 1}`)}) r`, k.map(x => a[x]));
      return Response.json(set ? rows.map(r => r.r) : rows[0]?.r === '' ? null : rows[0]?.r ?? null);
    } catch (e) { return Response.json({ code: e.code, message: e.message }, { status: 400 }); }
  });
  const vault = { async put(k, b) { files.set(k, b); }, async get(k) { return files.has(k) ? { body: new Response(files.get(k)).body } : null; }, async delete(k) { files.delete(k); } };
  const req = (uid, o = {}, q = '') => new Request('https://site/api/check' + q, { ...o, headers: { ...uid && { authorization: `Bearer ${uid}` }, ...o.headers } }), one = async (uid, q, a) => (await as('authenticated', uid, `select ${q} r`, a))[0].r;
  const w = {
    db, as, S, files, sent, vault, home, other, one,
    start: (uid = cleo, h = home) => one(uid, 'start_check($1)', [h]),
    add: (uid, check, body = JPG) => handler(req(uid, { method: 'POST', body, headers: { 'content-type': 'image/jpeg', 'x-check': check } }), vault),
    send: (uid, check, note = '', wrong = false) => handler(req(uid, { method: 'POST', body: JSON.stringify({ id: check, note, wrong }), headers: { 'content-type': 'application/json' } }), vault),
    open: async (uid, p) => (await openPhoto(req(uid, {}, `?id=${p}`), vault)).status,
    raw: (uid, p) => openPhoto(req(uid, {}, `?id=${p}`), vault),
    async done(uid = cleo, note = 'All fine', wrong = false) { const c = await w.start(uid), p = (await (await w.add(uid, c)).json()).id; assert.equal((await w.send(uid, c, note, wrong)).status, 200); return { c, p }; },
    old: (c, days) => db.query(`update checks set sent_at = sent_at - $2 * interval '1 day', created_at = created_at - $2 * interval '1 day' where id = $1`, [c, days]),
  };
  return w;
}
const json = async r => [r.status, (await r.json()).error];

test('only the home’s owners, us and the helper who sent it can open a photo', async t => {
  const w = await world(t), c = await w.start(), p = (await (await w.add(cleo, c)).json()).id;
  assert.deepEqual([...w.files.keys()], [`check/${p}`]);
  assert.equal(await w.open(ana, p), 404); // not sent yet
  assert.equal(await w.open(cleo, p), 200); await w.send(cleo, c);
  for (const [who, want] of [[ana, 200], [alex, 200], [us, 200], [cleo, 200], [dan, 404], [ben, 404], [null, 401]]) assert.equal(await w.open(who, p), want, who);
  const r = await w.raw(ana, p); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.match(r.headers.get('cache-control'), /private, no-store/); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.match(r.headers.get('content-security-policy'), /sandbox/); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), JPG);
  assert.equal(await w.open(ana, 'nonsense'), 404); assert.equal(await w.open(ana, id(99)), 404);
  // An owner's AI assistant signs in as them, and still sees nothing.
  await w.db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: ana, client_id: id(77) })]);
  assert.equal(await w.open(ana, p), 404); assert.deepEqual(await w.one(ana, 'home_checks($1)', [w.home]), []); await assert.rejects(w.start(ana), /no longer on your list/); await w.db.exec(`set request.jwt.claims = ''`);
  // Once they no longer work there, it is out of reach.
  await w.db.query(`delete from helpers where email = 'cleo@x.com'`); assert.equal(await w.open(cleo, p), 404); assert.deepEqual(await w.one(cleo, 'my_checks()'), []); await assert.rejects(w.start(), /no longer on your list/); await assert.rejects(w.one(cleo, 'drop_check($1)', [c]), /no longer here/);
  await w.db.query(`delete from owners where email = 'alex@x.com'`); assert.equal(await w.open(alex, p), 404);
});

test('a helper reaches nothing more than before', async t => {
  const w = await world(t), { c } = await w.done();
  assert.equal((await w.as('authenticated', cleo, 'select my_homes()')).length, 0); assert.deepEqual(await w.one(cleo, 'home_checks($1)', [w.home]), []); assert.deepEqual(await w.one(dan, 'my_checks()'), []);
  const [mine] = await w.one(cleo, 'my_checks()'); assert.deepEqual(Object.keys(mine).sort(), ['at', 'by', 'home', 'id', 'me', 'note', 'photos', 'settled', 'wrong']); assert.equal(mine.me, true);
  await assert.rejects(w.one(cleo, 'settle_check($1, true)', [c]), /no longer here/); await assert.rejects(w.one(dan, 'drop_check($1)', [c]), /no longer here/);
  for (const uid of [cleo, ana, us]) for (const q of ['select * from checks', 'select * from check_photos', `select keep_check_photo('${id(1)}')`, 'select checks_due()', `select check_photo_gone('${id(1)}')`, `select my_draft_check('${id(1)}')`]) await assert.rejects(w.as('authenticated', uid, q), /permission denied/, q);
  await assert.rejects(w.as('anon', null, 'select my_checks()'), /permission denied/);
  await assert.rejects(w.start(cleo, w.other), /no longer on your list/); await assert.rejects(w.start(ben), /no longer on your list/);
});

test('sending needs something to say, works once, and only for the person who started it', async t => {
  const w = await world(t), c = await w.start();
  assert.deepEqual(await json(await w.send(cleo, c)), [409, 'Please add a photo or a note first.']); assert.equal((await w.add(cleo, c)).status, 200);
  assert.deepEqual(await json(await w.send(cleo, c, ' ', true)), [409, 'Please say what is wrong.']);
  for (const who of [dan, ana]) { assert.equal((await w.add(who, c)).status, 409); assert.equal((await w.send(who, c, 'x')).status, 409); }
  assert.equal((await w.send(cleo, c, 'Fine')).status, 200); assert.equal((await w.send(cleo, c, 'Again')).status, 409); assert.equal((await w.add(cleo, c)).status, 409); assert.equal(w.sent.length, 1);
  assert.equal((await w.send(null, c, 'x')).status, 401); assert.equal((await w.send(cleo, 'nonsense', 'x')).status, 409); assert.equal((await w.add(cleo, 'nonsense')).status, 400);
});

test('only photos, eight at most, and a limit for each day', async t => {
  const w = await world(t), c = await w.start();
  for (const b of [new TextEncoder().encode('<svg onload=x>'), Uint8Array.of(0x89, 0x50, 0x4e, 0x47), new Uint8Array()]) assert.equal((await w.add(cleo, c, b)).status, 400);
  const big = new Uint8Array(8_000_001); big.set(JPG); assert.equal((await w.add(cleo, c, big)).status, 413); assert.equal(w.files.size, 0);
  for (let i = 0; i < 8; i++) assert.equal((await w.add(cleo, c)).status, 200);
  assert.match((await json(await w.add(cleo, c)))[1], /eight photos/); assert.equal(w.files.size, 8);
  for (let i = 1; i < 20; i++) await w.start(); await assert.rejects(w.start(), /a lot for one day/);
});

test('a photo that arrives after sending is deleted at once', async t => {
  const w = await world(t), c = await w.start(), put = w.vault.put;
  w.vault.put = async (k, b) => { await put(k, b); await w.one(cleo, `send_check($1, 'Sent already', false)`, [c]); };
  assert.equal((await w.add(cleo, c)).status, 409); assert.equal(w.files.size, 0);
});

test('owners hear about it, and a failed email loses nothing', async t => {
  const w = await world(t); await w.done(cleo, 'Leak under the sink', true);
  const [m] = w.sent; assert.ok(['ana@x.com', 'alex@x.com'].every(e => m.to.includes(e)) && !m.to.includes('cleo@x.com') && !m.to.includes('ben@x.com'));
  assert.match(m.subject, /something needs a look/); assert.match(m.text, /cleo@x\.com says something is wrong[^]*Leak under the sink[^]*1 photo:/);
  await w.done(ana, 'Just my own note'); assert.equal(w.sent.length, 1); await w.done(cleo); assert.match(w.sent[1].subject, /your home was checked/);
  t.mock.method(mailer, 'send', async () => { throw new Error('down'); }); await w.done(cleo, 'Second look'); assert.equal((await w.one(ana, 'home_checks($1)', [w.home])).length, 4);
});

test('a problem is dealt with by an owner', async t => {
  const w = await world(t), { c } = await w.done(cleo, 'Leak', true), first = async () => (await w.one(ana, 'home_checks($1)', [w.home]))[0].settled;
  await assert.rejects(w.one(ben, 'settle_check($1, true)', [c]), /no longer here/); assert.equal(await first(), false);
  await w.one(alex, 'settle_check($1, true)', [c]); assert.equal(await first(), true); await w.one(ana, 'settle_check($1, false)', [c]); assert.equal(await first(), false);
});

test('photos go when taken back, never sent or 90 days old, but an open problem stays', async t => {
  const w = await world(t), n = async () => (await w.db.query('select count(*)::int n from checks')).rows[0].n, tidy = () => tidyChecks(w.vault);
  const back = await w.done(), fresh = await w.done(), old = await w.done(), leak = await w.done(cleo, 'Leak', true), draft = await w.start(); await w.add(cleo, draft);
  await tidy(); assert.equal(w.files.size, 5);
  await w.one(cleo, 'drop_check($1)', [back.c]); assert.equal(await w.open(ana, back.p), 404); await w.old(old.c, 91); await w.old(leak.c, 91); await w.old(draft, 2);
  t.mock.method(w.vault, 'delete', async () => { throw new Error('busy'); }, { times: 1 }); await tidy(); assert.equal(w.files.size, 5); // tried again below
  await tidy(); assert.deepEqual([...w.files.keys()].sort(), [`check/${fresh.p}`, `check/${leak.p}`].sort()); await tidy(); assert.equal(await n(), 2);
  await w.one(ana, 'settle_check($1, true)', [leak.c]); await tidy(); await tidy(); assert.deepEqual([...w.files.keys()], [`check/${fresh.p}`]); assert.equal(await n(), 1);
});
