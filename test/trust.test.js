import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AGREEMENT, agreed, blanks } from '../lib/agreement.ts';
import { guideOf } from '../lib/guides.ts';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const booking = read('components/guest/Booking.tsx'), home = read('components/guest/HomePage.tsx'), stay = read('components/guest/Stay.tsx'), terms = read('components/admin/Terms.tsx');
const trust = booking.slice(booking.indexOf('function Trust('), booking.indexOf('export function Booking('));

test('guests hear about signing only while an agreement is live', () => {
  assert.equal(agreed({ agreement: { text: 'Words', live: false } }), ''); assert.equal(agreed({}), ''); assert.equal(agreed({ agreement: { text: 'Words', live: true } }), 'Words');
  assert.match(booking, /const words = agreed\(S\), sign = words \? \[SIGN\] : \[\]/); assert.match(home, /agreed\(S\) \? \[\['You sign the rental agreement'/);
});

test('signing comes after the yes and before paying, or after a card payment taken straight away', () => {
  const steps = booking.slice(booking.indexOf('What happens next'));
  for (const pay of ['DIRECT', 'EITHER', 'S.payOnline ? CARD : DIRECT']) assert.ok(steps.includes(`[...(priced ? ASK : QUOTED), ...sign, ${pay}]`), pay);
  assert.ok(steps.includes('[...PAY, ...(words ? [SIGN_LAST] : [])]'));
  const how = home.slice(home.indexOf('function How('), home.indexOf('How booking works'));
  assert.ok(how.indexOf('pay, ...sign(') > 0 && how.indexOf('pay, ...sign(') < how.indexOf('before you pay.\'), pay]'));
});

test('the block beside the form promises only what is built, and never scares', () => {
  assert.ok(trust.length > 500); assert.doesNotMatch(trust, /verified|secure|protected|guarantee|rating|trusted|non-refundable|\bhouse\b|\bvilla\b|luxur|usd\(|—/i);
  assert.ok(guideOf('renting-from-an-owner')); assert.match(trust, /\$\{cabo\}\/renting-from-an-owner/); assert.match(home, /id="hosts"/);
});

test('a guest can read, save and print what they signed, with the name and date', () => {
  assert.match(stay, /Read it again/); assert.match(stay, /Save a copy/); assert.match(stay, /Print it/); assert.equal(stay.match(/Signed by (\{s\.agreement\.name\}|\$\{name\}) on /g).length, 3);
  assert.match(read('app/guest.css'), /@media print \{ \.s-printing/);
});

test('an owner is taken to each part still to fill in', () => {
  assert.ok(blanks(AGREEMENT).length > 3); assert.match(terms, /Show me where/); assert.match(terms, /\{!left\.length && <Sure label="Turn it on"/);
});
