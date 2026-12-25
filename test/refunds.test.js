// Only non-refundable stays, prices on request, and a price that says nothing about tax or cleaning unless it charges them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { database } from '../testing/db.js';
import { beside } from '../lib/advice.ts';
import { confirmation, received } from '../lib/messages.ts';
import { add, today } from '../lib/pricing.ts';
import { NO_REFUND, SAMPLE, hasTerms, publicSettings, termsOf } from '../lib/site.ts';

const D = n => add(today(), n), read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('an owner can offer only non-refundable stays, at the same price', async () => {
  const { db, as } = await database(), home = (await db.query('select id from homes')).rows[0].id, data = async () => (await db.query('select data from homes')).rows[0].data;
  const set = x => db.query('update homes set data = data || $1', [x]);
  const ask = async (a, off = false) => { const { r } = (await as('service_role', null, `select request_stay($1,$2,$3,2,'Guest','g@x.com','','',null,$4) r`, [home, D(a), D(a + 9), off]))[0]; return (await db.query('select * from bookings where id = $1', [r.id])).rows[0]; };
  const own = await ask(40); assert.deepEqual([own.no_refund, own.terms], [false, 'Test terms: write to us.']);
  await set({ noRefund: 10, noRefundOnly: true }); assert.equal((await data()).noRefund, 0); // no second, lower price
  const firm = await ask(200); assert.deepEqual([firm.no_refund, firm.terms], [true, NO_REFUND]);
  assert.equal(+firm.total, +(await db.query('select quote($1,$2,$3,2) q', [home, D(200), D(209)])).rows[0].q); await assert.rejects(ask(230, true), /not offered/);
  assert.equal((await as('anon', null, 'select guest_stay($1) s', [firm.guest_key]))[0].s.cancellation, NO_REFUND);
  // A stay asked for before the change keeps its own terms, also when the owner says yes.
  await db.query(`update bookings set status = 'confirmed' where id = $1`, [own.id]); assert.equal((await db.query('select terms from bookings where id = $1', [own.id])).rows[0].terms, own.terms);
  // Booking stays open without terms of their own, and closes if they go back to none.
  await set({ cancellation: '' }); assert.equal((await data()).sample, false); await set({ noRefundOnly: false }); assert.equal((await data()).sample, true);
  await assert.rejects(set({ noRefundOnly: 'yes' }), /yes or no/); await assert.rejects(set({ sample: false }), /Write your own cancellation terms/);
});
test('the page shows the same terms as the database keeps', () => {
  assert.equal(termsOf({ ...SAMPLE, noRefundOnly: true }), NO_REFUND); assert.equal(termsOf(SAMPLE), SAMPLE.cancellation);
  assert.ok(hasTerms({ cancellation: '', noRefundOnly: true })); assert.ok(!hasTerms({ cancellation: '' })); assert.ok(!hasTerms(SAMPLE));
});
test('non-refundable stays are compared with the building’s prepaid price', () => {
  const S = { baseRate: 900, cleaningFee: 0, minNights: 3, seasons: [] }, row = { id: 'a', home: 'h', checkin: '2027-06-10', checkout: '2027-06-14', nightly: 800, service: 120, flex: 1000, flex_service: 150, seen_on: '2027-01-10', auto: true };
  assert.equal(beside(S, [row], '2027-01-10')[0].theirs, 1150); assert.equal(beside({ ...S, noRefundOnly: true }, [row], '2027-01-10')[0].theirs, 920);
});
test('guests read nothing about tax or cleaning that is not charged', () => {
  const b = { name: 'Bo', checkin: D(5), checkout: D(9), guests: 2, total: 500, paid: 0 };
  assert.doesNotMatch(received(b, 'H', 'https://p') + confirmation({ ...b, sent: true }, 'H', '', 'https://p', true) + confirmation(b, 'H'), /tax|cleaning/i);
  const pages = ['Booking', 'HomePage', 'Browse', 'Stay', 'Advisors'].map(f => read(`components/guest/${f}.tsx`)).join('\n');
  assert.doesNotMatch(pages, /before tax|taxes (are )?not included|cleaning included/i);
  assert.match(pages, /taxRate > 0 && <Line l="Taxes"/); assert.match(pages, /good\.cleaning > 0 && <Line l="Cleaning"/);
});

test('with prices on request, nobody outside can read a price until the owner says yes with one', async () => {
  const { db, as } = await database(), home = (await db.query('select id from homes')).rows[0].id, anon = async (q, a) => (await as('anon', null, q, a))[0];
  await db.query(`update homes set status = 'live', data = data || '{"askPrice": true, "payDays": 7, "baseRate": 1771, "cleaningFee": 353}'`);
  const { data, slug } = (await db.query('select data, slug from homes')).rows[0], { s } = await anon('select get_site($1) s', [slug]), { l } = await anon('select get_sites() l');
  assert.deepEqual(s.settings, publicSettings(data)); assert.deepEqual(l[0].settings, s.settings); assert.equal(s.settings.seasons.length, data.seasons.length);
  assert.doesNotMatch(JSON.stringify([s, l]), new RegExp(`1771|353|"rate": ?[1-9]`));
  const { r } = (await as('service_role', null, `select request_stay($1,$2,$3,2,'Guest','g@x.com','555 010 9999') r`, [home, D(200), D(209)]))[0]; assert.ok(r.key); assert.ok(!('total' in r));
  const page = async () => (await anon('select guest_stay($1) s', [r.key])).s;
  assert.equal((await page()).total, null); assert.ok(+(await db.query('select total from bookings where id = $1', [r.id])).rows[0].total > 0); // the owner sees what their rates come to
  await assert.rejects(anon('select guest_stay_all($1)', [r.key]), /permission denied/); await assert.rejects(anon('select public_settings($1)', [data]), /permission denied/);
  await db.query(`update bookings set status = 'declined' where id = $1`, [r.id]); assert.equal((await page()).total, null);
  await db.query(`update bookings set status = 'request' where id = $1`, [r.id]); await db.query(`update bookings set status = 'confirmed', total = 9000 where id = $1`, [r.id]);
  const p = await page(); assert.equal(+p.total, 9000); assert.ok(p.pay_by);
  await db.query(`update homes set data = data || '{"askPrice": false}'`); assert.equal((await anon('select get_site($1) s', [slug])).s.settings.baseRate, 1771);
  await db.query(`update homes set data = data || '{"askPrice": true, "instantBook": true}'`); assert.equal((await anon('select get_site($1) s', [slug])).s.settings.baseRate, 1771);
});
test('the emails say no price at first, then the price, the terms and that they owe nothing if they pass', () => {
  const b = { name: 'Bo', checkin: D(50), checkout: D(57), guests: 2, total: 9000, paid: 0, no_refund: true };
  const first = received(b, 'H', 'https://p', true); assert.doesNotMatch(first, /\$/); assert.match(first, /with your price and the cancellation terms/); assert.doesNotMatch(first, /refundable/); // said with the price, not before it
  const yes = confirmation({ ...b, sent: true }, 'H', '', 'https://p', true, true); assert.match(yes, /Your price for the whole stay: \$9,000\. Once you have paid, it is non-refundable/); assert.match(yes, /you owe nothing/); assert.match(yes, /1\. Pay us directly: \$9,000/);
});
