// Only non-refundable stays, and a price that says nothing about tax or cleaning unless it charges them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { database } from '../testing/db.js';
import { beside } from '../lib/advice.ts';
import { confirmation, received } from '../lib/messages.ts';
import { add, today } from '../lib/pricing.ts';
import { NO_REFUND, SAMPLE, hasTerms, termsOf } from '../lib/site.ts';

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
