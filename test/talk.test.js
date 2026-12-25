import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { sentWords } from '../lib/howtopay.ts';
import { cancelled, confirmation, received } from '../lib/messages.ts';
import { guestSees, ownerSees, talks, unanswered } from '../lib/talk.ts';

const us = id(1), ana = id(2), bo = id(3), D = n => add(today(), n);
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], bo: [bo, 'bo@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', data = data || '{"contactEmail": "ana@x.com"}' returning id`)).rows[0].id;
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']);
  const S = (sql, a) => as('service_role', null, sql, a), A = (sql, a) => as('authenticated', ana, sql, a);
  const r = (await S(`select request_stay($1, $2, $3, 2, 'Dana Reed', 'dana@guest.com', '555 010 9999', 'Is there a crib?') r`, [home, D(60), D(66)]))[0].r;
  const page = async () => (await as('anon', null, 'select guest_stay($1) s', [r.key]))[0].s, waits = async () => unanswered(await A('select * from letters')).map(l => l.body);
  const guest = (t, team = false) => S('select guest_write($1, $2, $3)', [r.key, t, team]);
  const owner = async (t, sent = true) => { const k = (await S('select write_letter($1, $2) k', [r.id, t]))[0].k; if (sent) await S('update letters set sent_at = now() where id = $1', [k]); };
  return { db, as, S, A, r, page, waits, guest, owner };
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
  await w.owner(`Thank you. Your payment has arrived.\nhttps://site/stay/${w.r.key}`); assert.equal((await w.waits()).length, 1); // ready-made, so it answers nothing
  await w.owner('Yes, from noon.'); assert.deepEqual(await w.waits(), []);
  await w.guest(sentWords(500)); await w.guest('They asked me to wire it', true); assert.deepEqual(await w.waits(), []);
  await w.guest('Thank you!'); await w.as('authenticated', bo, 'select heard($1)', [w.r.id]); assert.deepEqual(await w.waits(), ['Thank you!']);
  await assert.rejects(w.as('anon', null, 'select heard($1)', [w.r.id]), /permission denied/); await assert.rejects(w.A('update letters set seen_at = null'), /permission denied/);
  await w.A('select heard($1)', [w.r.id]); assert.deepEqual(await w.waits(), []); assert.equal((await w.page()).said.length, 6);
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
  assert.match(confirmation({ ...b, advisor: { name: 'Ag Ent' } }, 'Casa', '', p, true), /Reply to this email/);
});
