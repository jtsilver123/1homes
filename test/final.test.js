import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { homeOf } from '../lib/site.ts';

const us = id(1), ana = id(2), alex = id(3), D = n => add(today(), n), HOW = 'Zelle to Ana';
/** Ana is the main owner, Alex the second. */
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], alex: [alex, 'alex@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', direct_pct = 10, data = data || '{"payOnline": true}' returning id`)).rows[0].id, S = (sql, a) => as('service_role', null, sql, a);
  for (const e of ['ana@x.com', 'alex@x.com']) await S('select add_owner($1, $2, true)', [home, e]);
  const ask = async (a, b, email = 'g@x.com') => (await S(`select request_stay($1, $2, $3, 2, 'Sam Guest', $4) r`, [home, D(a), D(b), email]))[0].r;
  const hold = (a, email) => S(`select id from add_stay($1, 'hold', $2, $3, 2, 'Sam', $4, '', '')`, [home, D(a), D(a + 7), email]);
  return { db, as, S, home, ask, hold };
}
const pay = async w => (await w.db.query('select pay from guides where home = $1', [w.home])).rows[0]?.pay;

test('a new main owner starts with no payment words, whoever makes the change', async () => {
  for (const who of [ana, us]) {
    const w = await world(); await w.as('authenticated', ana, 'insert into guides (home, pay, wifi) values ($1, $2, $3)', [w.home, HOW, 'net']);
    await w.as('authenticated', ana, `select make_main($1, 'ana@x.com')`, [w.home]); assert.equal(await pay(w), HOW); // no change of owner, nothing lost
    await w.as('authenticated', who, `select make_main($1, 'alex@x.com')`, [w.home]); assert.equal(await pay(w), '');
    assert.equal((await w.db.query('select wifi from guides')).rows[0].wifi, 'net');
    await assert.rejects(w.as('authenticated', ana, 'update guides set pay = $2 where home = $1', [w.home, HOW]), /Only the main owner/);
    await w.as('authenticated', alex, 'update guides set pay = $2 where home = $1', [w.home, 'Zelle to Alex']); assert.equal(await pay(w), 'Zelle to Alex');
  }
});

test('payment words cannot be carried from one home to another', async () => {
  const w = await world(), other = (await w.as('authenticated', us, `select add_home('B', 'b') h`))[0].h; await w.S('select add_owner($1, $2, true)', [other, 'alex@x.com']);
  await w.as('authenticated', alex, `insert into guides (home, pay) values ($1, 'Pay Alex')`, [other]);
  await assert.rejects(w.as('authenticated', alex, 'update guides set home = $1 where home = $2', [w.home, other]), /stays with its home/); assert.equal(await pay(w), undefined);
});

test('moving a stay into the past does not open a review or a payout early', async () => {
  const w = await world(), r = await w.ask(100, 110), move = (a, b) => w.as('authenticated', alex, `update bookings set status = 'confirmed', checkin = $2, checkout = $3 where id = $1`, [r.id, D(a), D(b)]);
  const review = () => w.S(`select leave_review($1, 'Maria', 'We loved every day of it') r`, [r.key]), kept = async () => (await w.db.query('select real_in::text, real_out::text from bookings where id = $1', [r.id])).rows[0];
  await move(-9, -2); assert.deepEqual(await kept(), { real_in: D(100), real_out: D(110) }); await assert.rejects(review(), /has left/);
  await move(-12, -3); await assert.rejects(review(), /has left/);
  await w.as('authenticated', alex, `update bookings set real_in = null, real_out = null where id = $1`, [r.id]); await assert.rejects(review(), /has left/); // nobody can wipe them
  await move(5, 9); assert.deepEqual(await kept(), { real_in: null, real_out: null }); // a real change of plan starts afresh
  // A guest who really stayed can still write, even after an owner corrects the last day.
  await w.db.query('alter table bookings disable trigger watch_stay'); await move(-9, -2); await w.db.query('alter table bookings enable trigger watch_stay'); await move(-9, -3); await review();
});

test('nobody can hold the calendar with unpaid card bookings', async () => {
  const w = await world(); await w.hold(20, 'x@x.com'); await w.hold(40, 'x@x.com'); await assert.rejects(w.hold(60, 'X@x.com'), /waiting for payment/); await w.hold(60, 'y@x.com');
  for (let i = 0; i < 4; i++) { await w.db.query(`update bookings set hold_until = now() - interval '1 minute' where email = 'x@x.com' and status = 'hold'`); await w.hold(80 + i * 10, 'x@x.com'); }
  await w.db.query(`update bookings set hold_until = now() - interval '1 minute' where status = 'hold'`); await assert.rejects(w.hold(130, 'x@x.com'), /tomorrow/);
  await w.ask(150, 157, 'x@x.com'); // asking still works
});

test('a double booking that is settled and happens again is told again', async () => {
  const w = await world(), ch = (await w.db.query(`update channels set live = true where name in ('Airbnb', 'Vrbo') returning id, name`)).rows, at = n => ch.find(c => c.name === n).id;
  const sync = (n, uid, a, b) => w.S('select sync_channel($1, $2)', [at(n), JSON.stringify([{ uid, start: D(a), end: D(b), block: false, name: 'x' }])]), v = async () => (await w.db.query(`select status, alerted_at is not null told from bookings where uid = 'v'`)).rows[0];
  await sync('Airbnb', 'a', 50, 60); await sync('Vrbo', 'v', 55, 70); assert.deepEqual(await v(), { status: 'conflict', told: false });
  await w.db.query(`update bookings set alerted_at = now() where uid = 'v'`); await sync('Vrbo', 'v', 55, 70); assert.deepEqual(await v(), { status: 'conflict', told: true }); // the same news is told once
  await sync('Vrbo', 'v', 80, 90); await sync('Vrbo', 'v', 52, 58); assert.deepEqual(await v(), { status: 'conflict', told: false });
});

test('a home with a broken page is refused, and could not break the site if it were not', async () => {
  const w = await world();
  for (const v of ['null', '"x"', '[null]']) await assert.rejects(w.as('authenticated', alex, `update homes set data = jsonb_set(data, '{home,photos}', $2::jsonb) where id = $1`, [w.home, v]), /could not be saved/);
  await w.as('authenticated', alex, `update homes set data = jsonb_set(data, '{home,photos}', '[]') where id = $1`, [w.home]);
  assert.deepEqual(homeOf({ home: { photos: null, name: 'A' } }).photos, []);
});
