import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { beside } from '../lib/advice.ts';

const S = { baseRate: 1000, minNights: 3, seasons: [{ name: 'High', from: '01-05', to: '04-30', rate: 2000, minNights: 4 }] }, now = '2027-01-10';
const row = (o, i) => ({ id: String(i), home: 'h', checkout: '2027-06-20', ...o });

test('the building’s rate sits beside the owner’s rate for the same season', () => {
  const l = beside(S, [row({ checkin: '2027-06-10', nightly: 1200, seen_on: '2027-01-02' }, 1), row({ checkin: '2027-02-10', nightly: 4000, seen_on: '2027-01-09' }, 2), row({ checkin: '2027-03-10', nightly: 9000, seen_on: '2027-01-01' }, 3)], now);
  assert.deepEqual(l.map(x => [x.name, x.theirs, x.yours, x.gap, x.idea]), [['High', 4000, 2000, -50, 2300], ['Standard', 1200, 1000, -17, 1075]]); // the newest for each, and never more than 15% at once
});
test('an old price says so, and one close to theirs suggests nothing', () => {
  const at = (nightly, seen_on) => beside(S, [row({ checkin: '2027-06-10', nightly, seen_on }, 1)], now)[0];
  assert.equal(at(1110, now).idea, null); assert.equal(at(700, now).idea, 850); assert.equal(at(1200, '2026-12-01').old, true); assert.equal(at(1200, '2026-06-01'), undefined);
});
test('only a home’s own people see its official rates, never guests', async () => {
  const us = id(1), ana = id(2), bo = id(3), { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], bo: [bo, 'bo@x.com'] }, team: [us] }), home = (await db.query('select id from homes')).rows[0].id;
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']);
  const put = who => as('authenticated', who, `insert into official_rates (home, checkin, checkout, nightly) values ($1, '2027-02-01', '2027-02-08', 2900) returning id`, [home]);
  await put(ana); await assert.rejects(put(bo), /row-level security/);
  assert.equal((await as('authenticated', ana, 'select * from official_rates')).length, 1); assert.equal((await as('authenticated', bo, 'select * from official_rates')).length, 0);
  await assert.rejects(as('anon', null, 'select * from official_rates'), /permission denied/);
  await assert.rejects(as('authenticated', ana, `insert into official_rates (home, checkin, checkout, nightly, seen_on) values ($1, '2027-02-01', '2027-02-08', 2900, '2030-01-01')`, [home]), /permission denied/);
});
