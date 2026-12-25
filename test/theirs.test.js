import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { mailer } from '../lib/server/email.ts';
import { handler as write } from '../lib/server/write.ts';
import { handler as invite } from '../lib/server/invite.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site' });
const us = id(1), ana = id(2), alex = id(3), ben = id(4), cleo = id(5), D = n => add(today(), n);
/** Ana is the main owner and Alex the second. Ben owns another home. Cleo cleans for Ana. Our fee is 10%. */
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], alex: [alex, 'alex@x.com'], ben: [ben, 'ben@x.com'], cleo: [cleo, 'cleo@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', direct_pct = 10 returning id`)).rows[0].id, other = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h;
  for (const [h, e] of [[home, 'ana@x.com'], [home, 'alex@x.com'], [other, 'ben@x.com']]) await as('service_role', null, 'select add_owner($1, $2, true)', [h, e]);
  const S = (sql, a) => as('service_role', null, sql, a), ask = async (a, b, email = 'sam@x.com', h = home) => (await S(`select request_stay($1, $2, $3, 2, $5, $4) r`, [h, D(a), D(b), email, `Guest ${email.split('@')[0]}`]))[0].r;
  const get = async i => (await db.query('select * from bookings where id = $1', [i])).rows[0], fee = async i => { const b = await get(i); return [b.sent, +b.our_pct]; };
  return { db, as, S, home, other, ask, get, fee };
}

test('guests an owner brings are free, and guests who find us are not', async () => {
  const w = await world(), found = await w.ask(100, 110);
  assert.deepEqual(await w.fee(found.id), [false, 10]);
  const key = (await w.as('authenticated', ana, `insert into invites (kind, home, sender, name) values ('guest', $1, 'Ana', 'Sam') returning key`, [w.home]))[0].key;
  const linked = await w.ask(120, 130, 'linked@x.com'); await w.S('select use_invite($1, $2)', [key, linked.id]); assert.deepEqual(await w.fee(linked.id), [true, 0]);
  const general = await w.ask(140, 150, 'gen@x.com'); await w.S('select sent_by_owner($1)', [general.id]); assert.deepEqual(await w.fee(general.id), [true, 0]);
  const [typed] = await w.as('authenticated', ana, `insert into bookings (home, status, checkin, checkout, total) values ($1, 'confirmed', $2, $3, 900) returning id`, [w.home, D(160), D(165)]);
  assert.deepEqual(await w.fee(typed.id), [true, 0]);
  // One home's link never makes a stay at another home free.
  await w.db.query(`update homes set status = 'live', data = data || '{"sample":false,"cancellation":"Test terms: write to us."}' where id = $1`, [w.other]); await w.db.query('update homes set direct_pct = 10');
  const away = await w.ask(100, 110, 'x@x.com', w.other); await w.S('select use_invite($1, $2)', [key, away.id]); assert.deepEqual(await w.fee(away.id), [false, 10]);
});

test('an owner cannot make a guest we brought free', async () => {
  const w = await world(), found = await w.ask(100, 110), channel = (await w.db.query(`select id from channels where home = $1 limit 1`, [w.home])).rows[0].id, A = (q, a) => w.as('authenticated', ana, q, a);
  await A('update bookings set sent = true, our_pct = 0 where id = $1', [found.id]); assert.deepEqual(await w.fee(found.id), [false, 10]);
  await assert.rejects(A('update bookings set channel = $2 where id = $1', [found.id, channel]), /found the home here/); assert.deepEqual(await w.fee(found.id), [false, 10]);
  for (const f of [`sent_by_owner('${found.id}')`, `use_invite('${id(9)}', '${found.id}')`]) await assert.rejects(A(`select ${f}`), /permission denied/);
});

test('an owner’s guest who comes back, or passes the home on, is still theirs', async () => {
  const w = await world(), past = async (email, sent) => { const { id } = (await w.db.query(`insert into bookings (home, status, checkin, checkout, email, name) values ($1, 'confirmed', $2, $3, $4, 'Past') returning id`, [w.home, D(sent ? -20 : -40), D(sent ? -15 : -35), email])).rows[0]; if (sent) await w.S('select sent_by_owner($1)', [id]); return id; };
  const theirs = await past('Mia@x.com', true), ours = await past('lee@x.com', false);
  assert.deepEqual(await w.fee((await w.ask(100, 110, 'mia@x.com')).id), [true, 0]); assert.deepEqual(await w.fee((await w.ask(100, 110, 'lee@x.com')).id), [false, 10]);
  for (const [from, want] of [[theirs, [true, 0]], [ours, [false, 10]]]) {
    const { key } = (await w.db.query(`insert into invites (kind, home, sender, name, from_stay) values ('guest', $1, 'Past', 'Friend', $2) returning key`, [w.home, from])).rows[0], r = await w.ask(130, 140, `f${want[1]}@x.com`);
    await w.S('select use_invite($1, $2)', [key, r.id]); assert.deepEqual(await w.fee(r.id), want);
  }
});

test('a helper sees jobs and dates at their homes, and nothing else', async () => {
  const w = await world(), C = (q, a) => w.as('authenticated', cleo, q, a), board = async (who = cleo) => (await w.as('authenticated', who, 'select helper_board() b'))[0].b;
  await w.db.query(`insert into bookings (home, status, checkin, checkout, guests, name, email, phone, message, notes, total, trip) values ($1, 'confirmed', $2, $3, 4, 'Dana Secret', 'dana@secret.com', '555-0100', 'secret note', 'secret', 9876, '{"arriving":"secret"}'), ($1, 'blocked', $4, $5, null, 'Owner stay', '', '', '', 'secret', 0, '{}'), ($1, 'blocked', $6, $7, null, 'secret repair', '', '', '', '', 0, '{}'), ($1, 'request', $8, $9, 2, 'secret', '', '', '', '', 0, '{}')`, [w.home, D(2), D(6), D(10), D(14), D(20), D(22), D(30), D(33)]);
  await w.db.query(`insert into bookings (home, status, checkin, checkout) values ($1, 'confirmed', $2, $3)`, [w.other, D(2), D(6)]);
  assert.deepEqual((await board()).homes, []); // not on a list yet
  await w.S('select add_helper($1, $2)', [w.home, ' Cleo@x.com ']);
  const b = await board(); assert.equal(b.homes.length, 1); assert.equal(b.stays.length, 2); assert.equal(b.stays[1].owners, true);
  assert.doesNotMatch(JSON.stringify(b).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id'), /secret|dana|9876|555|guest_key|Airbnb/i); assert.deepEqual(Object.keys(b.stays[0]).sort(), ['checkin', 'checkout', 'guests', 'home', 'id', 'owners']);
  assert.ok(b.tasks.length && b.tasks.every(t => !/^(Send|Book|Thank)/.test(t.name)));
  // Asking the database directly gives them nothing either.
  for (const t of ['my_bookings', 'homes', 'owners', 'channels', 'guides', 'tasks', 'task_done', 'invites', 'payouts', 'letters', 'helpers']) assert.equal((await C(`select * from ${t}`)).length, 0, t);
  const [job] = b.tasks, [stay] = b.stays; await C('select helper_tick($1, $2, true)', [stay.id, job.id]); await C('select helper_tick($1, $2, true)', [stay.id, job.id]);
  assert.deepEqual((await board()).done, [{ booking: stay.id, task: job.id }]);
  const owners = (await w.db.query(`select id from tasks where home = $1 and not helper`, [w.home])).rows[0].id, away = (await w.db.query(`select b.id b, t.id t from bookings b join tasks t on t.home = b.home and t.helper where b.home = $1`, [w.other])).rows[0];
  for (const [s, t] of [[stay.id, owners], [away.b, away.t], [b.stays[1].id, job.id]]) await assert.rejects(C('select helper_tick($1, $2, true)', [s, t]), /no longer on your list/);
  // Ben cannot remove Ana's helper, nor can the second owner; the main owner can, and it takes effect at once.
  for (const who of [ben, alex, cleo]) assert.equal((await w.as('authenticated', who, 'delete from helpers returning email')).length, 0);
  assert.equal((await w.as('authenticated', ana, 'delete from helpers returning email')).length, 1); assert.deepEqual((await board()).stays, []);
});

test('an unconfirmed email opens nothing, and nobody is both helper and owner', async () => {
  const w = await world(); await w.S('select add_helper($1, $2)', [w.home, 'cleo@x.com']);
  await w.db.query('update auth.users set email_confirmed_at = null where id = $1', [cleo]); assert.deepEqual((await w.as('authenticated', cleo, 'select helper_board() b'))[0].b.homes, []);
  await assert.rejects(w.S('select add_helper($1, $2)', [w.home, 'cleo@x.com']), /already on your list/); await assert.rejects(w.S('select add_helper($1, $2)', [w.home, 'alex@x.com']), /owner of this home/);
  await assert.rejects(w.as('authenticated', ana, 'select add_helper($1, $2)', [w.home, 'z@x.com']), /permission denied/); await assert.rejects(w.as('anon', null, 'select helper_board()'), /permission denied/);
  await w.db.query(`delete from owners where email = 'alex@x.com'`); await w.S('select add_owner($1, $2, true)', [w.home, 'cleo@x.com']); assert.equal((await w.db.query('select * from helpers')).rows.length, 0);
});

test('a reply goes only to the home’s own direct guest, is kept, and cannot be sent in bulk', async () => {
  const w = await world(), r = await w.ask(100, 110), L = (b, t) => w.S('select write_letter($1, $2) k', [b, t]).then(x => x[0].k), k = await L(r.id, ' Yes, we have a crib. ');
  const read = who => w.as('authenticated', who, 'select body from letters'); assert.equal((await read(ana)).length, 0); // not sent yet
  await w.db.query('update letters set sent_at = now() where id = $1', [k]); assert.deepEqual(await read(ana), [{ body: 'Yes, we have a crib.' }]); assert.equal((await read(ben)).length, 0);
  await assert.rejects(L(r.id, 'Yes, we have a crib.'), /just sent/); await assert.rejects(L(r.id, '  '), /write something/);
  await assert.rejects(w.as('authenticated', ana, `select write_letter($1, 'x')`, [r.id]), /permission denied/);
  const channel = (await w.db.query(`select id from channels where home = $1 limit 1`, [w.home])).rows[0].id, air = (await w.db.query(`insert into bookings (home, status, checkin, checkout, email, channel) values ($1, 'confirmed', $2, $3, 'air@x.com', $4) returning id`, [w.home, D(5), D(7), channel])).rows[0].id;
  await assert.rejects(L(air, 'Book direct next time'), /booked direct/);
  await w.db.query(`insert into letters (booking, home, body) select $1, $2, 'x' || n from generate_series(1, 40) n`, [r.id, w.home]); await assert.rejects(L(r.id, 'More'), /a lot of emails/);
});

test('our server checks who is asking before it sends a reply or adds a helper', async () => {
  const HOME = id(20), STAY = id(21), sent = [], calls = []; let mine = [HOME], leads = [HOME], bad = false;
  const was = globalThis.fetch, send = mailer.send; mailer.send = async m => { if (bad) throw new Error('down'); sent.push(m); };
  globalThis.fetch = async (u, o = {}) => { const p = String(u).split('/rest/v1/')[1]; calls.push([p, o.method, o.body]);
    if (p === 'rpc/my_homes') return Response.json(mine); if (p === 'rpc/main_homes') return Response.json(leads); if (p === 'rpc/is_admin') return Response.json(false);
    if (p.startsWith('bookings?')) return Response.json([{ id: STAY, home: HOME, status: 'request', checkin: D(5), checkout: D(9), name: 'Dana', email: 'dana@x.com', sent: true, guest_key: id(22) }]);
    if (p.startsWith('homes?')) return Response.json([{ id: HOME, data: { contactEmail: 'ana@x.com', home: { name: 'Casa' } } }]);
    if (p === 'rpc/write_letter') return Response.json(id(30)); return new Response(''); };
  const post = (h, body) => h(new Request('https://site/x', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(body) }));
  try {
    assert.deepEqual(await (await post(write, { id: STAY, text: 'Yes, we do.' })).json(), { sent: true, kept: true });
    assert.deepEqual([sent[0].to, sent[0].replyTo, sent[0].text], ['dana@x.com', 'ana@x.com', `Yes, we do.\n\nTo answer, write on your private page. All our messages are there:\nhttps://site/stay/${id(22)}#write`]); assert.ok(calls.some(([p, m]) => p.startsWith('letters?id=eq.') && m === 'PATCH'));
    bad = true; calls.length = 0; assert.equal((await post(write, { id: STAY, text: 'Again' })).status, 502); assert.ok(!calls.some(([p]) => p.startsWith('letters?'))); bad = false;
    mine = []; assert.equal((await post(write, { id: STAY, text: 'Hi' })).status, 403); assert.equal(sent.length, 1);
    assert.deepEqual(await (await post(invite, { home: HOME, email: 'Cleo@x.com', helper: true })).json(), { sent: true });
    assert.match(sent[1].text, /https:\/\/site\/jobs/); assert.doesNotMatch(sent[1].text, /\/admin/); assert.ok(calls.some(([p]) => p === 'rpc/add_helper')); assert.ok(!calls.some(([p]) => p === 'rpc/add_owner'));
    leads = []; assert.equal((await post(invite, { home: HOME, email: 'x@x.com', helper: true })).status, 403);
  } finally { globalThis.fetch = was; mailer.send = send; }
});
