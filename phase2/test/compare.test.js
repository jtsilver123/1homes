import test from 'node:test';
import assert from 'node:assert/strict';
import { SITES, compare, mixed } from '../lib/compare.ts';

test('the savings calculator adds up, and never hides when we cost more', () => {
  const c = compare(90000, 40, 16);
  assert.deepEqual([c.building, c.site, c.direct], [{ keep: 54000, cost: 36000 }, { keep: 75600, cost: 14400 }, { keep: 78390, cost: 11610 }]);
  assert.deepEqual(mixed(90000, 16, 10), c.direct);
  for (const { fee } of SITES) assert.deepEqual(mixed(90000, fee, 0), compare(90000, 40, fee).site); // stays from other sites are free
  assert.ok(mixed(90000, 16, 5).keep > c.site.keep);
  assert.ok(mixed(90000, 12, 5).keep < compare(90000, 40, 12).site.keep); // Vrbo's fee is under ours plus the card charge, and we say so
});
