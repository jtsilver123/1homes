import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { sentWords } from '../lib/howtopay.ts';
import { cancelled, confirmation, received } from '../lib/messages.ts';
import { MARKS, guestSees, ownerSees, talks, unanswered } from '../lib/talk.ts';

const us = id(1), ana = id(2), bo = id(3), D = n => add(today(), n);
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], bo: [bo, 'bo@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', data = data || '{"contactEmail": "ana@x.com"}' returning id`)).rows[0].id;
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']);
  const S = (sql, a) => as('service_role', null, sql, a), A = (sql, a) => as('authenticated', ana, sql, a);
  const r = (await S(`select request_stay($1, $2, $3, 2, 'Dana Reed', 'dana@guest.com', '555 010 9999', 'Is there a crib?') r`, [home, D(60), D(66)]))[0].r;
  const page = async () => (await as('anon', null, 'select guest_stay($1) s', [r.key]))[0].s, waits = async () => unanswered(await A('select * from letters')).map(l => l.body);
  const guest = (t, team = false) => S('select guest_write($1, $2, $3)', [r.key, t, team]);
  const owner = async (t, sent = true, auto = false) => { const k = (await S('select write_letter($1, $2) k', [r.id, t]))[0].k; if (sent) await S('update letters set sent_at = now(), auto = $2 where id = $1', [k, auto]); };
  const at = async body => (await db.query('select id from letters where body = $1', [body])).rows[0].id;
  return { db, as, S, A, r, page, waits, guest, owner, at };
}

test('a guest and the owners talk from the request on, and each sees both sides', async () => {
  const w = await world(); let s = await w.page();
  assert.deepEqual([s.status, s.write, s.hidden, s.asked.body, s.said, s.total], ['request', true, false, 'Is there a crib?', [], s.total]);
  await w.owner('Yes, there is.'); await w.guest('Lovely. And parking?'); await w.owner('This one failed to send', false);
  s = await w.page(); assert.deepEqual(guestSees(s).map(l => [l.body, l.mine]), [['Is there a crib?', true], ['Yes, there is.', false], ['Lovely. And parking?', true]]);
  const b = (await w.A('select * from my_bookings where id = $1', [w.r.id]))[0], l = (await w.A('select * from letters')).map(x => ({ ...x, sent_at: new Date(x.sent_at).toISOString() }));
  b.created_at = new Date(b.created_at).toISOString();
  assert.deepEqual(ownerSees(b, l).map(x => [x.body, x.mine]), [['Is there a crib?', false], ['Yes, there is.', true], ['Lovely. And parking?', false]]);
  assert.deepEqual(talks([b], l).map(t => [t.last.body, t.fresh]), [['Lovely. And parking?', 1]]);
});

test('what waits for an answer goes once it is answered, or needs none', async () => {
  const w = await world(); await w.guest('Can we arrive early?'); assert.deepEqual(await w.waits(), ['Can we arrive early?']);
  await w.owner('Not sent', false); assert.equal((await w.waits()).length, 1);
  await w.owner(`Thank you. Your payment has arrived.\nhttps://site/stay/${w.r.key}`, true, true); assert.equal((await w.waits()).length, 1); // ready-made, so it answers nothing
  await w.owner(`Yes, from noon. It is all on https://site/stay/${w.r.key}`); // a link in their own words changes nothing
  assert.deepEqual(await w.waits(), []);
  await w.guest(sentWords(500)); await w.guest('They asked me to wire it', true); assert.deepEqual(await w.waits(), []);
  await w.guest('Thank you!'); await w.as('authenticated', bo, 'select heard($1)', [await w.at('Thank you!')]); assert.deepEqual(await w.waits(), ['Thank you!']);
  await assert.rejects(w.as('anon', null, 'select heard($1)', [await w.at('Thank you!')]), /permission denied/); await assert.rejects(w.A('update letters set seen_at = null'), /permission denied/);
  // One that came while the page was open is still new.
  await w.guest('One more thing'); await w.A('select heard($1)', [await w.at('Thank you!')]); assert.deepEqual(await w.waits(), ['One more thing']);
  await w.A('select heard($1)', [await w.at('One more thing')]); assert.deepEqual(await w.waits(), []); assert.equal((await w.page()).said.length, 6);
});

test('what we write to an advisor stays off the page they may share, and old stays close', async () => {
  const w = await world(); await w.owner('Your commission is 10%.');
  await w.db.query(`update bookings set advisor = '{"name": "Ag Ent"}' where id = $1`, [w.r.id]); let s = await w.page(); assert.deepEqual([s.write, s.asked, s.said], [false, null, []]); assert.doesNotMatch(JSON.stringify(s), /commission is/);
  await w.db.query(`alter table bookings disable trigger user; `); await w.db.query(`update bookings set advisor = '{}', status = 'cancelled' where id = $1`, [w.r.id]); assert.equal((await w.page()).write, true);
  await w.db.query(`update bookings set checkin = $2, checkout = $3 where id = $1`, [w.r.id, D(-50), D(-40)]); s = await w.page(); assert.deepEqual([s.write, s.said.length], [false, 1]); await assert.rejects(w.guest('Hello again'), /no longer write/);
});

test('emails send guests to their page to answer', () => {
  const b = { checkin: '2027-05-01', checkout: '2027-05-08', name: 'Dana Reed', guests: 2, total: 5000, paid: 0, sent: true }, p = 'https://site/stay/x';
  for (const t of [received(b, 'Casa', p, true), confirmation(b, 'Casa', '', p, true, true), cancelled(b, 'Casa', p)]) { assert.match(t, /write to (us|the owners)/i); assert.doesNotMatch(t, /Reply to this email/); assert.ok(t.includes(p)); }
  assert.match(received({ ...b, advisor: { name: 'Ag Ent' } }, 'Casa', p, true), /Reply to this email/); assert.doesNotMatch(received({ ...b, advisor: { name: 'Ag Ent' } }, 'Casa', p, true), /write to (us|the owners)/i);
  assert.match(confirmation({ ...b, advisor: { name: 'Ag Ent' } }, 'Casa', '', p, true), /Reply to this email/);
});

test('each side sees that a message was seen, and can react to the other’s', async () => {
  const w = await world(); await w.guest('And parking?'); await w.owner('Yes, one space.'); await w.guest('They asked me to wire it', true);
  const L = async () => Object.fromEntries((await w.db.query('select * from letters')).rows.map(l => [l.body, l])), ours = 'Yes, one space.', theirs = 'And parking?', anon = (q, a) => w.as('anon', null, q, a);
  // Our team looking in, or an owner of another home, is not the owner having seen it.
  for (const who of [us, bo]) await w.as('authenticated', who, 'select saw_letters($1)', [await w.at(theirs)]); assert.equal((await L())[theirs].read_at, null);
  await w.guest('Came later'); await w.A('select saw_letters($1)', [await w.at(theirs)]); assert.equal((await L())['Came later'].read_at, null); let l = await L(); assert.ok(l[theirs].read_at); assert.equal(l[ours].read_at, null); assert.equal(l['They asked me to wire it'].read_at, null);
  await anon('select guest_saw($1, $2)', [id(99), l[ours].id]); assert.equal((await L())[ours].read_at, null); await w.owner('And a second one.'); await anon('select guest_saw($1, $2)', [w.r.key, l[theirs].id]); assert.equal((await L())[ours].read_at, null); await anon('select guest_saw($1, $2)', [w.r.key, l[ours].id]); assert.ok((await L())[ours].read_at); assert.equal((await L())['And a second one.'].read_at, null);
  await anon('select guest_react($1, $2, $3)', [w.r.key, l[ours].id, 'love']); let s = await w.page(); assert.deepEqual(guestSees(s).slice(1, 3).map(x => [x.mine, x.read, x.reaction]), [[true, true, ''], [false, true, 'love']]);
  // Only the other side's words, only these marks, only with the right link.
  await assert.rejects(anon('select guest_react($1, $2, $3)', [w.r.key, l[theirs].id, 'love']), /no longer here/); await assert.rejects(anon('select guest_react($1, $2, $3)', [id(99), l[ours].id, 'like']), /no longer here/);
  await assert.rejects(anon('select guest_react($1, $2, $3)', [w.r.key, l[ours].id, '<b>'])); await assert.rejects(w.A('select react($1, $2)', [l[ours].id, 'like']), /no longer here/); await assert.rejects(w.as('authenticated', bo, 'select react($1, $2)', [l[theirs].id, 'like']), /no longer here/);
  await assert.rejects(anon('select react($1, $2)', [l[theirs].id, 'like']), /permission denied/); await assert.rejects(anon('select guest_letters($1)', [w.r.key]), /permission denied/);
  // An owner's reaction answers the message. Taking it back leaves it answered.
  await w.guest('Thank you!'); assert.deepEqual(await w.waits(), ['Thank you!']); l = await L(); await w.A('select react($1, $2)', [l['Thank you!'].id, 'cheer']); assert.deepEqual(await w.waits(), []); await w.A(`select react($1, '')`, [l['Thank you!'].id]); assert.deepEqual(await w.waits(), []);
  await w.db.query(`update bookings set advisor = '{"name": "Ag Ent"}' where id = $1`, [w.r.id]); await assert.rejects(anon('select guest_react($1, $2, $3)', [w.r.key, l[ours].id, 'like']), /no longer here/);
  for (const m of Object.keys(MARKS)) await w.A('select react($1, $2)', [l[theirs].id, m]);
});

test('an owner’s assistant hears which stays wait for an answer, without the words', async () => {
  const w = await world(); await w.guest('Can we bring the dog?'); await w.guest(sentWords(500)); await w.guest('A private warning', true);
  const r = (await w.A('select assistant_read(b.home) r from my_bookings b where b.id = $1', [w.r.id]))[0].r;
  assert.deepEqual(r.waiting, [{ stay: w.r.id, messages: 1 }]); assert.doesNotMatch(JSON.stringify(r.waiting), /dog|warning/);
  await assert.rejects(w.as('anon', null, 'select assistant_before_messages($1)', [id(9)]), /permission denied/); await assert.rejects(w.A('select assistant_before_messages($1)', [id(9)]), /permission denied/);
});
