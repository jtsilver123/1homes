import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { csvOf, gridOf, notesOf, pasteOf, yearly, yearsOf } from '../lib/yearly.ts';

const NOW = '2026-07-01', channels = [{ id: 'a', name: 'Airbnb' }];
let k = 0;
const stay = o => ({ id: `b${++k}`, home: 'h', status: 'confirmed', checkin: '2026-03-01', checkout: '2026-03-05', name: 'Dana Secret', email: 'dana@secret.com', total: 1000, paid: 1000, card_paid: 0, channel: null, fee_pct: 0, our_pct: 0, ...o });
const pay = (b, o) => ({ booking: b.id, home: 'h', gross: 1000, card_fee: 30, our_fee: 100, credit: 0, net: 870, ...o });
const cost = o => ({ id: `c${++k}`, home: 'h', paid_on: '2026-02-01', kind: 'Cleaning', what: '', amount: 100, ...o });
const of = (bookings, o = {}, year = '2026') => yearly({ bookings, payouts: [], costs: [], channels, ...o }, year, NOW);

test('income, fees and costs add up, to the cent', () => {
  const card = stay({ card_paid: 1000, our_pct: 10 }), y = of([card, stay({ channel: 'a', total: 333.33, fee_pct: 16, paid: 0 }), stay({ total: 0.1, paid: 0.1 }), stay({ total: 0.2, paid: 0.2, advisor_fee: 0.05 })], { payouts: [pay(card)], costs: [cost({ amount: 0.1 }), cost({ amount: 0.2 }), cost({ kind: 'Repairs', amount: 50 })] });
  assert.deepEqual(y.totals, { income: 1333.63, refund: 0, siteFee: 53.33, ourFee: 100, cardFee: 30, advisor: 0.05, costs: 50.3, left: 1099.95 });
  assert.deepEqual(y.bySource, [{ source: 'Direct', stays: 3, income: 1000.3 }, { source: 'Airbnb', stays: 1, income: 333.33 }]);
  assert.deepEqual(y.byKind, [{ kind: 'Repairs', amount: 50 }, { kind: 'Cleaning', amount: 0.3 }]);
  assert.equal(y.unpaid, 0); // a booking site pays the owner itself
});

test('a stay counts in the year the guest arrives, and only once they have', () => {
  const l = [stay({ checkin: '2025-12-31', checkout: '2026-01-04' }), stay({ checkin: '2026-01-01' }), stay({ checkin: NOW, checkout: '2026-07-04' }), stay({ checkin: '2026-07-02', checkout: '2026-07-04' })], costs = [cost({ paid_on: '2025-12-31' }), cost({ paid_on: '2023-05-01' })];
  assert.equal(of(l, {}, '2025').stays.length, 1); const y = of(l, { costs }); assert.equal(y.stays.length, 2); assert.equal(y.ahead, 1); assert.equal(y.totals.costs, 0);
  assert.deepEqual(yearsOf({ bookings: l, costs }, NOW), ['2026', '2025', '2023']); assert.deepEqual(yearsOf({ bookings: [stay({ checkin: '2027-01-01' })], costs: [] }, NOW), ['2026']);
});

test('what was really taken wins over the estimate, and an unknown card charge is never guessed', () => {
  const b = stay({ card_paid: 1000, our_pct: 10 }), before = of([b]); assert.equal(before.stays[0].cardFee, null); assert.equal(before.totals.ourFee, 100); assert.equal(before.cardUnknown, 1); assert.match(notesOf(before).join(), /card charge on 1 stay/);
  assert.equal(of([b], { payouts: [pay(b, { our_fee: 40, credit: 60, net: 930 })] }).totals.left, 930); // credit covered 60
  const part = of([b], { payouts: [pay(b, { gross: 800, our_fee: 80, net: 690 })] }).totals; assert.deepEqual([part.income, part.refund, part.left], [1000, 200, 690]);
});

test('gifts, owner stays, requests, missing amounts and cancelled stays', () => {
  const sent = stay({ status: 'cancelled', card_paid: 1000 }), y = of([stay({ total: 0, gift: { from: 'Sam' } }), stay({ status: 'blocked', total: 0 }), stay({ status: 'request' , paid: 0 }), stay({ channel: 'a', total: 0 }), stay({ paid: 400 }), sent,
    stay({ status: 'cancelled', card_paid: 700, paid: 700 }), stay({ status: 'cancelled', card_paid: 700, paid: 700, refunded_at: '2026-03-02' }), stay({ status: 'cancelled', paid: 0 })], { payouts: [pay(sent)] });
  assert.deepEqual([y.gifts, y.missing, y.unpaid, y.uncounted.length, y.stays.length], [1, 1, 1, 2, 3]);
  assert.equal(y.totals.income, 2000); assert.deepEqual(y.uncounted.map(u => u.why.includes('not marked')), [true, false]); assert.match(notesOf(y).join(), /1 stay has no amount typed in yet/);
  assert.equal(of([{ ...sent, refunded_at: '2026-04-01' }], { payouts: [pay(sent)] }).totals.income, 0);
});

test('the file is safe to open, keeps its shape and names no guest', () => {
  const g = gridOf(of([stay({ card_paid: 1000 })], { costs: [cost({ what: '=HYPERLINK("http://x")' }), cost({ kind: '@SUM(1)', what: 'a "b", c\nd' }), cost({ what: ' +1' }), cost({ what: '\t=1' })] }), '-Home'), csv = csvOf(g);
  assert.ok(csv.startsWith("\uFEFF\"'-Home")); assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`)); assert.ok(csv.includes(`'@SUM(1),"a ""b"", c\nd"`)); assert.ok(csv.includes(`' +1`)); assert.ok(csv.includes(`"'\t=1"`));
  assert.ok(csv.includes('Not known yet')); assert.ok(csv.includes('-100.00')); assert.ok(csv.endsWith('\r\n')); assert.doesNotMatch(csv, /Dana|secret/i);
  const lines = pasteOf(g).split('\n'); assert.equal(lines.length, g.length); assert.ok(lines.slice(1, 7).every(l => l.split('\t').length === 13));
});

test('only the people who run a home see or change its costs', async () => {
  const us = id(1), ana = id(2), ben = id(3), cleo = id(4), { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], ben: [ben, 'ben@x.com'], cleo: [cleo, 'cleo@x.com'] }, team: [us] });
  const home = (await db.query('select id from homes')).rows[0].id, other = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h;
  await db.query(`insert into owners values ($1, 'ana@x.com'), ($2, 'ben@x.com')`, [home, other]); await as('service_role', null, 'select add_helper($1, $2)', [home, 'cleo@x.com']);
  const A = who => (q, a) => as('authenticated', who, q, a), put = (who, h = home, amount = 10, on = '2026-01-01', kind = 'Cleaning') => A(who)('insert into costs (home, paid_on, kind, amount) values ($1, $2, $3, $4) returning id', [h, on, kind, amount]);
  const [{ id: one }] = await put(ana); await put(us); await put(ben, other);
  const see = async who => (await A(who)('select id from costs')).length; assert.deepEqual([await see(ana), await see(ben), await see(us), await see(cleo)], [2, 1, 3, 0]);
  for (const who of [ben, cleo]) { await assert.rejects(put(who), /row-level security/); assert.equal((await A(who)('delete from costs where id = $1 returning id', [one])).length, 0); }
  for (const q of ['select * from costs', 'delete from costs']) await assert.rejects(as('anon', null, q), /permission denied/);
  await assert.rejects(A(ana)('update costs set amount = 1'), /permission denied/);
  for (const [n, d, w] of [[0], [-5], [1, '1999-01-01'], [1, '2026-01-01', ''], [1e11]]) await assert.rejects(put(ana, home, n, d, w));
  // The owner's own AI assistant gets nothing, even with their sign-in.
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: ana, client_id: 'app' })]);
  assert.equal(await see(ana), 0); await assert.rejects(put(ana), /row-level security/); await db.query(`select set_config('request.jwt.claims', '', false)`);
  assert.equal((await A(ana)('delete from costs where id = $1 returning id', [one])).length, 1);
});
