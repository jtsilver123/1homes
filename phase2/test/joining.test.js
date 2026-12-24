import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id, migrate } from '../../testing/db.js';
import { proofType } from '../lib/joining.ts';
import { RULE } from '../../lib/rules.ts';
import { PROPERTIES } from '../../lib/properties.ts';
import { mailer } from '../../lib/server/email.ts';
import { addProof, decide, dropProof, openProof, send, tidy } from '../server/joining.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site' });
const us = id(1), ana = id(2), ben = id(3), faker = id(4), owner = id(5), two = id(6);
const people = { us: [us, 'us@x.com'], ana: [ana, 'Ana@x.com'], ben: [ben, 'ben@x.com'], faker: [faker, 'fake@x.com', false], owner: [owner, 'owner@x.com'], two: [two, 'two@x.com'] };
const FORM = { name: 'Ana Ruiz', partner: 'Luis Ruiz', property: PROPERTIES.at(-1).id, unit: 'B-12', wants: 'both', note: '' };
const PDF = new TextEncoder().encode('%PDF-1.7 a deed'), PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1), JPG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0);

/** The real database behind our real routes: a sign-in token is just the person's id, and the bucket is a Map. */
async function world(t) {
  const { db, as } = await database({ people, team: [us, two] }), files = new Map(), sent = [];
  await db.query(`insert into owners (home, email) select id, 'owner@x.com' from homes`);
  for (const [uid, , ok = true] of Object.values(people)) if (ok) await as('authenticated', uid, 'select agree_rule($1)', [RULE]);
  t.mock.method(console, 'error', () => {});
  t.mock.method(mailer, 'send', async m => { sent.push(m); });
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    const token = new Headers(o.headers).get('authorization').slice(7), who = token === 'svc' ? ['service_role', null] : token ? ['authenticated', token] : ['anon', null];
    const url = new URL(String(u)), fn = /rpc\/(\w+)/.exec(url.pathname)?.[1];
    try {
      if (!fn) return Response.json(await as(...who, 'select * from applications where id = $1', [url.searchParams.get('id').slice(3)]));
      const a = JSON.parse(o.body || '{}'), k = Object.keys(a), set = (await as('service_role', null, 'select proretset s from pg_proc where proname = $1', [fn]))[0].s;
      const rows = await as(...who, `select ${fn}(${k.map((x, i) => `${x} => $${i + 1}`)}) r`, k.map(x => a[x]));
      return Response.json(set ? rows.map(r => r.r) : rows[0]?.r === '' ? null : rows[0]?.r ?? null);
    } catch (e) { return Response.json({ code: e.code, message: e.message }, { status: 400 }); }
  });
  const vault = { async put(k, b) { files.set(k, b); }, async get(k) { return files.has(k) ? { body: new Response(files.get(k)).body } : null; }, async delete(k) { files.delete(k); } };
  const req = (uid, o = {}, q = '') => new Request('https://site/api/join/proof' + q, { ...o, headers: { ...uid && { authorization: `Bearer ${uid}` }, ...o.headers } });
  const w = {
    db, as, files, sent, vault, req,
    save: (uid, p = {}) => as('authenticated', uid, 'select save_application($1)', [{ ...FORM, ...p }]),
    mine: async uid => (await as('authenticated', uid, 'select my_application() a'))[0].a,
    add: (uid, body = PDF, name = 'deed.pdf') => addProof(req(uid, { method: 'POST', body, headers: { 'x-name': encodeURIComponent(name) } }), vault),
    open: (uid, pid) => openProof(req(uid, {}, `?id=${pid}`), vault),
    send: uid => send(req(uid, { method: 'POST', body: '{}' })),
    decide: (uid, x) => decide(req(uid, { method: 'POST', body: JSON.stringify(x) }), vault),
    one: async uid => (await db.query('select * from applications where person = $1', [uid])).rows[0],
    /** Someone who has applied, with their file. */
    async applied(uid = ana, p = {}) { await w.save(uid, p); const pid = (await (await w.add(uid)).json()).id; assert.equal((await w.send(uid)).status, 200); return { aid: (await w.one(uid)).id, pid }; },
  };
  return w;
}
const json = async r => [r.status, (await r.json()).error];

test('older notes survive the new columns and stay ours to read and clear', async () => {
  const { db, as } = await database({ people, team: [us], upTo: '0013' });
  await as('service_role', null, `select apply('Sam', 'sam@x.com', 'Pedregal', 'rent', 'Hello')`);
  await migrate(db, '0013', '0014');
  await as('service_role', null, `select apply('Kim', 'kim@x.com', '', 'both', '')`);
  const rows = await as('authenticated', us, 'select id, status, person from applications');
  assert.deepEqual(rows.map(r => [r.status, r.person]), [['note', null], ['note', null]]);
  await assert.rejects(as('authenticated', us, `select decide($1, 'approve', '', 'X', 'x')`, [rows[0].id]), /not here/);
  assert.equal((await as('authenticated', us, 'delete from applications returning id')).length, 2);
});

test('an applicant sees only their own, and only a confirmed email can apply', async t => {
  const w = await world(t); await w.save(ana); await w.save(ben, { name: 'Ben Cole', partner: '' });
  assert.equal((await w.mine(ana)).application.name, 'Ana Ruiz');
  assert.equal((await w.mine(ben)).application.name, 'Ben Cole');
  assert.doesNotMatch(JSON.stringify(await w.mine(ana)), /Ben|seen_by|decided_by|us@x/);
  for (const table of ['applications', 'proofs']) {
    assert.equal((await w.as('authenticated', ana, `select * from ${table}`)).length, 0);
    await assert.rejects(w.as('anon', null, `select * from ${table}`), /permission denied/);
    await assert.rejects(w.as('authenticated', ana, `update ${table} set id = id`), /permission denied/);
  }
  assert.equal((await w.as('authenticated', us, 'select * from applications')).length, 0); // not sent yet, so not ours to read
  await assert.rejects(w.save(faker), /confirmed email/);
  await assert.rejects(w.save(owner), /already have a home/); await assert.rejects(w.save(us), /already have a home/);
  assert.equal((await w.mine(owner)).owner, true); assert.equal((await w.mine(ana)).owner, false);
  await assert.rejects(w.save(ana, { property: 'Not An Id!' }), /answers shown/);
  await assert.rejects(w.save(ana, { name: ' ' }), /your name/);
  for (const f of ['my_application()', `save_application('{}')`, 'send_application()', `decide('${id(9)}', 'approve')`, `open_proof('${id(9)}')`]) await assert.rejects(w.as('anon', null, `select ${f}`), /permission denied/, f);
  for (const f of [`keep_proof('${id(9)}')`, 'proofs_due()', `proof_gone('${id(9)}')`, 'my_open_application()', 'confirmed_email()']) await assert.rejects(w.as('authenticated', us, `select ${f}`), /permission denied/, f);
});

test('nothing can be sent half done, or changed once it is with us', async t => {
  const w = await world(t); await w.save(ana, { property: '', unit: '', wants: '' });
  assert.match((await json(await w.send(ana)))[1], /which home/);
  await w.save(ana, { wants: '' }); assert.match((await json(await w.send(ana)))[1], /would like/);
  await w.save(ana); assert.match((await json(await w.send(ana)))[1], /document/);
  await w.add(ana); assert.equal((await w.send(ana)).status, 200);
  assert.deepEqual([w.sent.length, w.sent[0].to.toSorted().join(), w.sent[0].replyTo], [1, 'two@x.com,us@x.com', 'ana@x.com']);
  assert.doesNotMatch(w.sent[0].text, /B-12|deed/); // the unit and file names stay out of email
  await assert.rejects(w.save(ana, { name: 'X' }), /cannot be changed/);
  assert.equal((await w.add(ana)).status, 409);
});

test('proof: checked by its first bytes, sized, counted, and private', async t => {
  const w = await world(t);
  assert.deepEqual([proofType(PDF), proofType(PNG), proofType(JPG), proofType(new TextEncoder().encode('<html>'))], ['application/pdf', 'image/png', 'image/jpeg', undefined]);
  assert.equal((await w.add(null)).status, 401);
  assert.equal((await w.add(ana)).status, 409); // nothing started
  await w.save(ana);
  assert.equal((await w.add(ana, new TextEncoder().encode('<script>'), 'deed.pdf')).status, 400);
  assert.equal((await w.add(ana, new Uint8Array(10 * 1024 * 1024 + 1).fill(0x25))).status, 413);
  assert.equal(w.files.size, 0);
  const pid = (await (await w.add(ana, PDF, 'escritura "ñ"\r\nx.pdf')).json()).id;
  for (const b of [PNG, JPG, PDF]) assert.equal((await w.add(ana, b)).status, 200);
  assert.match((await json(await w.add(ana)))[1], /four files/);
  const r = await w.open(ana, pid), h = r.headers;
  assert.equal(r.status, 200); assert.equal(await r.text(), '%PDF-1.7 a deed');
  assert.deepEqual([h.get('content-type'), h.get('cache-control'), h.get('x-content-type-options')], ['application/pdf', 'private, no-store', 'nosniff']);
  assert.match(h.get('content-disposition'), /^attachment; filename="escritura __x?/);
  // Another applicant, a member, someone signed out, and us before it is sent
  for (const who of [ben, owner, us]) assert.equal((await w.open(who, pid)).status, 404);
  assert.equal((await w.open(null, pid)).status, 401);
  assert.equal((await w.open(ana, '../photos')).status, 404);
  await w.save(ben, { name: 'Ben' });
  assert.equal((await dropProof(w.req(ben, { method: 'DELETE' }, `?id=${pid}`), w.vault)).status, 409);
  assert.ok(w.files.has(pid));
  assert.equal((await dropProof(w.req(ana, { method: 'DELETE' }, `?id=${pid}`), w.vault)).status, 200);
  assert.ok(!w.files.has(pid)); assert.equal((await w.mine(ana)).application.proofs.length, 3);
});

test('an owner who only wants the community is not asked to get a home ready to rent', async t => {
  for (const [wants, only] of [['community', true], ['both', undefined]]) {
    const w = await world(t); await w.save(ana, { wants }); const pid = (await (await w.add(ana)).json()).id; await w.send(ana);
    const aid = (await w.one(ana)).id; await w.open(us, pid);
    assert.equal((await w.decide(us, { id: aid, what: 'approve', name: 'A home', slug: 'a-home' })).status, 200);
    const { rows: [h] } = await w.db.query('select data from homes where id = $1', [(await w.one(ana)).home]);
    assert.deepEqual([h.data.stayOnly, h.data.home.property], [only, FORM.property]);
  }
});

test('only another Superadmin decides, after opening the document', async t => {
  const w = await world(t), { aid, pid } = await w.applied(), yes = { id: aid, what: 'approve', name: 'Ana’s home', slug: 'ana-home' };
  for (const who of [ana, ben, owner]) assert.match((await json(await w.decide(who, yes)))[1], /Only our team/);
  assert.equal((await w.decide(null, yes)).status, 401);
  assert.match((await json(await w.decide(us, yes)))[1], /Open their document/);
  await w.open(ana, pid); assert.equal((await w.one(ana)).seen_at, null); // their own look does not count
  assert.equal((await w.open(us, pid)).status, 200); assert.equal((await w.one(ana)).seen_by, 'us@x.com');
  await w.db.query('insert into admins values ($1)', [ana]);
  assert.match((await json(await w.decide(ana, yes)))[1], /Someone else on our team/);
  await w.db.query('delete from admins where user_id = $1', [ana]);
  assert.equal((await w.one(ana)).status, 'sent');
});

test('approval opens the admin and the community, in one step, and guests still see nothing', async t => {
  const w = await world(t), { aid, pid } = await w.applied(), club = uid => w.as('authenticated', uid, 'select community_open() o').then(r => r[0].o);
  const load = async uid => (await w.as('authenticated', uid, 'select id, status, slug, data from homes'));
  assert.deepEqual([(await load(ana)).length, await club(ana), (await w.db.query('select homes_of($1)', [ana])).rows.length], [0, false, 0]);
  await w.open(us, pid);
  await w.db.query(`update homes set slug = 'ana-home'`); // a taken address gets a number
  const r = await w.decide(us, { id: aid, what: 'approve', name: 'Ana’s home', slug: 'ana-home', note: 'See you soon.' }); assert.equal(r.status, 200);
  const [h] = await load(ana);
  assert.deepEqual([(await r.json()).home, h.status, h.slug, h.data.home.name, h.data.home.property], [h.id, 'draft', 'ana-home-2', 'Ana’s home', FORM.property]);
  assert.doesNotMatch(JSON.stringify(h.data), /B-12/); // the unit is not where guests could read it
  assert.deepEqual((await w.as('authenticated', ana, 'select property, unit from home_units'))[0], { property: FORM.property, unit: 'B-12' });
  assert.deepEqual(await w.as('authenticated', ana, 'select email, main from owners'), [{ email: 'ana@x.com', main: true }]);
  assert.equal(await club(ana), true);
  assert.ok((await w.as('anon', null, 'select get_sites() s'))[0].s.every(s => s.id !== h.id));
  assert.equal((await w.as('authenticated', ben, 'select * from homes')).length, 0);
  // The file is gone; who looked, and when, is kept
  assert.equal(w.files.size, 0); assert.equal((await w.db.query('select * from proofs')).rows.length, 0);
  const a = await w.one(ana); assert.deepEqual([a.seen_by, a.decided_by], ['us@x.com', 'us@x.com']);
  assert.match(w.sent.at(-1).subject, /Welcome, Ana and Luis/); assert.match(w.sent.at(-1).text, /See you soon/);
  // Decided is decided
  assert.match((await json(await w.decide(us, { id: aid, what: 'decline' })))[1], /already been decided/);
  await assert.rejects(w.as('authenticated', ana, 'select withdraw_application()'), /already been decided/);
  await assert.rejects(w.save(ana), /already have a home/);
  await w.as('authenticated', ana, 'select greet()'); assert.equal((await w.mine(ana)).application.greeted, true);
});

test('a failure part way through approval leaves nothing behind', async t => {
  const w = await world(t), { aid, pid } = await w.applied(); await w.open(us, pid);
  assert.equal((await w.decide(us, { id: aid, what: 'approve', name: '', slug: 'x' })).status, 409);
  await w.db.query('update auth.users set email_confirmed_at = null where id = $1', [ana]);
  assert.match((await json(await w.decide(us, { id: aid, what: 'approve', name: 'X', slug: 'x' })))[1], /not confirmed/);
  assert.equal((await w.db.query('select * from homes')).rows.length, 1);
  assert.deepEqual([(await w.one(ana)).status, w.files.size], ['sent', 1]);
});

test('asking for more, then declining, with the mail down', async t => {
  const w = await world(t), { aid, pid } = await w.applied(); await w.open(us, pid);
  assert.equal((await w.decide(us, { id: aid, what: 'more', note: ' ' })).status, 409);
  assert.equal((await (await w.decide(us, { id: aid, what: 'more', note: 'The page with your name, please.' })).json()).told, true);
  assert.match(w.sent.at(-1).text, /page with your name/); assert.equal((await w.mine(ana)).application.status, 'more');
  assert.match((await json(await w.decide(us, { id: aid, what: 'approve', name: 'X', slug: 'x' })))[1], /still adding/);
  assert.equal((await w.add(ana, PNG, 'more.png')).status, 200);
  assert.equal((await w.mine(ana)).application.seen, false); // a new file has to be opened again
  assert.equal((await w.send(ana)).status, 200);
  mailer.send.mock.mockImplementation(async () => { throw new Error('down'); });
  const r = await w.decide(us, { id: aid, what: 'decline', note: '' });
  assert.deepEqual([r.status, (await r.json()).told], [200, false]);
  assert.deepEqual([(await w.one(ana)).status, w.files.size], ['declined', 0]);
  await assert.rejects(w.save(ana), /already been decided/);
  assert.equal((await w.as('authenticated', ana, 'select * from homes')).length, 0);
});

test('files are tried again until they are gone', async t => {
  const w = await world(t), { aid, pid } = await w.applied();
  t.mock.method(w.vault, 'delete', async () => { throw new Error('busy'); }, { times: 1 });
  assert.equal((await w.decide(us, { id: aid, what: 'decline' })).status, 200);
  assert.ok(w.files.has(pid)); await tidy(w.vault); assert.ok(!w.files.has(pid));
  // Withdrawn by them, cleared by us, and left unfinished for 60 days
  await w.applied(ben); await w.as('authenticated', ben, 'select withdraw_application()'); await tidy(w.vault); assert.equal(w.files.size, 0);
  await w.applied(ben); await tidy(w.vault); assert.equal(w.files.size, 1);
  assert.equal((await w.as('authenticated', us, 'delete from applications where person = $1 returning id', [ben])).length, 1); await tidy(w.vault); assert.equal(w.files.size, 0);
  await w.save(ben); await w.add(ben); await w.db.query(`update applications set updated_at = now() - interval '61 days' where person = $1`, [ben]); await tidy(w.vault); assert.equal(w.files.size, 0);
  assert.equal((await w.db.query('select * from proofs')).rows.length, 0);
});

test('a decision while a file is on its way leaves no stray file', async t => {
  const w = await world(t); await w.save(ana);
  const put = w.vault.put; w.vault.put = async (k, b) => { await put(k, b); await w.as('authenticated', ana, 'select withdraw_application()'); };
  assert.equal((await w.add(ana)).status, 409); assert.equal(w.files.size, 0);
});

test('credit for bringing an owner in: promised, earned at their first payout, then used up against our fee once per stay', async t => {
  const w = await world(t), A = (sql, args) => w.as('authenticated', owner, sql, args), home = (await w.db.query('select id from homes')).rows[0].id;
  const invite = async () => (await A(`insert into invites (kind, home, sender, name) values ('owner', $1, 'Olly', 'Ana') returning key, credit`, [home]))[0];
  assert.equal((await invite()).credit, null); // off until we choose an amount
  assert.deepEqual(await A('update credit_terms set amount = 9 returning one'), []);
  await w.as('authenticated', us, 'update credit_terms set amount = 100');
  await assert.rejects(A(`insert into invites (kind, home, sender, name, credit) values ('owner', $1, 'Olly', 'Ana', 9000)`, [home]), /permission denied/);
  const i = await invite(); assert.equal(+i.credit, 100); await w.as('authenticated', us, 'update credit_terms set amount = 5'); // the promise stands
  await w.save(ana); await w.add(ana); await w.send(ana);
  const a = (await w.db.query('select id from applications')).rows[0].id, p = (await w.mine(ana)).application.proofs[0].id;
  await w.as('service_role', null, 'select use_invite($1, null, $2)', [i.key, a]); await w.open(us, p);
  assert.equal((await w.decide(us, { id: a, what: 'approve', name: 'New home', slug: 'new-home' })).status, 200);
  const joined = (await w.db.query('select home from applications')).rows[0].home, stay = async (h, n) => (await w.db.query(`insert into bookings (home, status, checkin, checkout, name, total, card_paid) values ($1, 'confirmed', current_date + $2::int, current_date + $2::int + 1, 'G', 1000, 1000) returning id`, [h, n])).rows[0].id;
  const take = async (b, fee) => +(await w.as('service_role', null, 'select take_credit($1, $2) c', [b, fee]))[0].c, list = () => A('select amount, earned_at from credits order by created_at, amount desc');
  assert.deepEqual((await list()).map(c => [+c.amount, c.earned_at]), [[100, null]]);
  const [s1, s2, s3] = [await stay(home, 1), await stay(home, 3), await stay(home, 5)], paid = b => w.db.query(`insert into payouts (booking, home, gross, card_fee, our_fee, net, transfer) select id, home, 1000, 30, 80, 890, 't' from bookings where id = $1`, [b]);
  assert.equal(await take(s1, 80), 0); // promised, not earned yet
  await paid(await stay(joined, 1)); await paid(await stay(joined, 3));
  assert.deepEqual([await take(s1, 80), await take(s1, 80), await take(s2, 80), await take(s3, 80)], [80, 80, 20, 0]);
  assert.equal((await list()).reduce((n, c) => n + +c.amount, 0), 0);
  assert.equal(await take(s1, 40), 40); // a refund made the fee smaller, so the rest goes back
  assert.equal(await take(s3, 80), 40);
  for (const sql of [`insert into credits (home, amount, earned_at) values ('${home}', 500, now())`, 'update credits set amount = 500', `select take_credit('${s3}', 1)`]) await assert.rejects(A(sql), /permission denied/);
  assert.deepEqual(await w.as('authenticated', ben, 'select * from credits'), []); assert.deepEqual(await w.as('authenticated', ana, 'select * from credits'), []);
});
