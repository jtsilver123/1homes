import test from 'node:test';
import assert from 'node:assert/strict';
import { OURS, SITES, compare, evenAt, mixed } from '../lib/compare.ts';

test('the savings calculator adds up, and never hides what our help costs', () => {
  const c = compare(90000, 40, 16);
  assert.deepEqual([c.building, c.site, c.direct], [{ keep: 54000, cost: 36000 }, { keep: 75600, cost: 14400 }, { keep: 78390, cost: 11610 }]);
  assert.deepEqual(mixed(90000, 16, 10), c.direct);
  assert.equal(mixed(90000, 16, 0).cost, 90000 * (16 + OURS.other) / 100); // all on Airbnb costs more with us, and we say so
  assert.ok(mixed(90000, 16, 0).keep < c.site.keep);
  for (const { fee } of SITES) { const n = evenAt(fee); if (n === null) assert.ok(mixed(1e6, fee, 10).keep < 1e6 * (1 - fee / 100)); else { assert.ok(mixed(1e6, fee, n).keep >= 1e6 * (1 - fee / 100)); if (n) assert.ok(mixed(1e6, fee, n - 1).keep < 1e6 * (1 - fee / 100)); } }
  assert.deepEqual(SITES.map(s => evenAt(s.fee)), [7, null]);
});
