import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { beside } from '../lib/advice.ts';
import { add, season } from '../lib/pricing.ts';
import { officialRooms } from '../lib/properties.ts';
import { SAMPLE } from '../lib/site.ts';
import { handler, lowest, toAsk } from '../lib/server/official.ts';

const S = { baseRate: 1000, cleaningFee: 0, minNights: 3, seasons: [{ name: 'High', from: '01-05', to: '04-30', rate: 2000, minNights: 4 }] }, now = '2027-01-10';
const row = (o, i) => ({ id: String(i), home: 'h', checkout: '2027-06-20', ...o });

test('the building’s rate sits beside the owner’s rate for the same season', () => {
  const l = beside(S, [row({ checkin: '2027-06-10', nightly: 1200, seen_on: '2027-01-02' }, 1), row({ checkin: '2027-02-10', nightly: 4000, seen_on: '2027-01-09' }, 2), row({ checkin: '2027-03-10', nightly: 9000, seen_on: '2027-01-01' }, 3)], now);
  assert.deepEqual(l.map(x => [x.name, x.theirs, x.yours, x.saves, x.idea]), [['High', 4000, 2000, 2000, 2300], ['Standard', 1200, 1000, 200, 1125]]); // the newest for each, and a rise is never more than 15% at once
});
test('an old price says so, and one close to theirs suggests nothing', () => {
  const at = (nightly, seen_on) => beside(S, [row({ checkin: '2027-06-10', nightly, seen_on }, 1)], now)[0];
  assert.equal(at(1060, now).idea, null); assert.equal(at(700, now).idea, 650); assert.equal(at(1200, '2026-12-01').old, true); assert.equal(at(1200, '2026-06-01'), undefined);
});
test('their service charge and our cleaning fee both count, and the idea always comes out cheaper', () => {
  const T = { ...S, cleaningFee: 350 }, [x] = beside(T, [row({ checkin: '2027-06-10', checkout: '2027-06-14', nightly: 1000, service: 150, full_price: 1350, seen_on: now }, 1)], now);
  assert.deepEqual([x.theirs, x.yours, x.saves, x.full], [1150, 1087.5, 63, 1350]);
  for (const rate of [500, 900, 1000, 1200, 3000]) for (const nightly of [600, 1000, 1700]) { const [y] = beside({ ...T, baseRate: rate }, [row({ checkin: '2027-06-10', checkout: '2027-06-14', nightly, service: nightly * .15, seen_on: now }, 1)], now); if (y.idea) assert.ok(y.idea + 87.5 < y.theirs, `${rate} ${nightly}`); else assert.ok(y.saves > 0, `${rate} ${nightly}`); }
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
test('the weekly look asks about whole stays inside each of the owner’s seasons, and only a few', () => {
  const l = toAsk(S, now); assert.deepEqual(l.length, 2);
  for (const dates of l) { assert.ok(dates.length <= 3); for (const d of dates) { const name = x => season(S, x)?.name; for (let x = d.checkin; x < d.checkout; x = add(x, 1)) assert.equal(name(x), name(d.checkin)); } }
  assert.ok(toAsk(SAMPLE, now).flat().length <= 27); // Cloudflare allows 50 requests for one run
});
test('the lowest price for the closest room is used, a night, before tax, in dollars', () => {
  const rate = (roomTypeCode, amountBeforeTax, currencyCode = 'USD') => ({ roomTypeCode, rates: [{ total: { amountBeforeTax, currencyCode, decimals: 2 } }] });
  const answer = [{ roomRates: [rate('B', 400000), rate('A', 800000), rate('A', 675524), rate('A', 100, 'MXN'), rate('C', 100)] }];
  assert.deepEqual(lowest(answer, ['A', 'B'], 4), { nightly: 1688.81, service: 0, full: 1688.81 }); assert.equal(lowest(answer, ['X', 'B'], 4).nightly, 1000);
  answer[0].roomRates[2].rates[0].total = { ...answer[0].roomRates[2].rates[0].total, amountAfterTax: 912632, taxes: { tax: [{ type: '19', amount: 27021 }, { type: '14', amount: 25332 }] } }; // as the building sends it
  assert.deepEqual(lowest(answer, ['A'], 4), { nightly: 1688.81, service: 253.32, full: 2281.58 }); 
  const night = (from, to, amount) => ({ type: '14', amount, effectiveDate: from, expireDate: to }); // two prices in one stay: three nights at one, one at the other
  answer[0].roomRates[2].rates[0].total.taxes.tax = [night('2027-07-06', '2027-07-08', 25000), night('2027-07-09', '2027-07-09', 29000), { type: '19', amount: 1, effectiveDate: '2027-07-06', expireDate: '2027-07-09' }];
  assert.equal(lowest(answer, ['A'], 4).service, 260);
  assert.equal(lowest(answer, ['X'], 4), null); assert.equal(lowest(null, ['A'], 4), null);
  assert.ok(officialRooms({ property: 'one', bedrooms: 3 })); assert.equal(officialRooms({ property: 'one', bedrooms: 9 }), undefined); assert.equal(officialRooms({ property: 'hacienda', bedrooms: 3 }), undefined);
});
test('only our server saves a price as looked up, and old ones are cleared', async () => {
  const ana = id(2), { db, as } = await database({ people: { ana: [ana, 'ana@x.com'] } }), home = (await db.query('select id from homes')).rows[0].id, rows = JSON.stringify([{ checkin: '2027-06-08', checkout: '2027-06-12', nightly: 1688.81, service: 253.32, full: 2281.58 }]);
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']);
  await assert.rejects(as('authenticated', ana, 'select save_official($1, $2)', [home, rows]), /permission denied/);
  await assert.rejects(as('authenticated', ana, `insert into official_rates (home, checkin, checkout, nightly, auto) values ($1, '2027-02-01', '2027-02-08', 2900, true)`, [home]), /permission denied/);
  await db.query(`insert into official_rates (home, checkin, checkout, nightly, auto, seen_on) values ($1, '2027-02-01', '2027-02-08', 1, true, '2025-01-01'), ($1, '2027-02-01', '2027-02-08', 2, false, '2025-01-01')`, [home]);
  await as('service_role', null, 'select save_official($1, $2)', [home, rows]);
  assert.deepEqual((await as('authenticated', ana, 'select nightly::float n, auto from official_rates order by nightly')), [{ n: 2, auto: false }, { n: 1688.81, auto: true }]);
});
test('the look answers only the schedule or the home’s own people, and never twice in an hour', async () => {
  process.env.SYNC_KEY = 'k'; const was = globalThis.fetch, hits = []; let last = [];
  globalThis.fetch = async (u, i = {}) => { u = String(u); hits.push(u); const j = x => Response.json(x);
    if (u.includes('rpc/my_homes')) return j(i.headers.authorization === 'Bearer ana' ? [id(9)] : []);
    if (u.includes('/homes?')) return j([{ id: id(9), data: { ...SAMPLE, home: { property: 'one', bedrooms: 3 } } }]);
    if (u.includes('/official_rates?')) return j(last);
    if (u.includes('/tokens')) return j({ accessToken: 't' });
    if (u.includes('/room-stays')) return j([{ roomRates: [{ roomTypeCode: 'H3OVBC', rates: [{ total: { amountBeforeTax: 400000, currencyCode: 'USD', decimals: 2 } }] }] }]);
    return j(1); };
  try {
    const go = (h, body) => handler(new Request('https://x.co/api/official', { method: 'POST', headers: h, body: JSON.stringify(body ?? {}) }));
    assert.equal((await go({ authorization: 'Bearer bo' }, { home: id(9) })).status, 403); assert.equal((await go({ 'x-sync-key': 'no' })).status, 403);
    assert.equal((await (await go({ 'x-sync-key': 'k' })).json()).found, 9); assert.ok(hits.some(u => u.includes('rpc/save_official')));
    last = [{ created_at: new Date().toISOString() }]; hits.length = 0;
    assert.equal((await (await go({ authorization: 'Bearer ana' }, { home: id(9) })).json()).recent, true); assert.ok(!hits.some(u => u.includes('dolli')));
  } finally { globalThis.fetch = was; }
});
