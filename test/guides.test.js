import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ASKED, GUIDES, MONTHLY, anchor } from '../lib/guides.ts';

test('every Cabo guide can be found and read', () => {
  const once = k => assert.equal(new Set(GUIDES.map(g => g[k])).size, GUIDES.length, `two guides share a ${k}`);
  ['slug', 'title', 'about', 'h1', 'name'].forEach(once);
  for (const g of GUIDES) {
    assert.match(g.slug, /^[a-z]+(-[a-z]+)*$/);
    assert.ok(g.title.length <= 60, `${g.slug}: title is cut off in search`);
    assert.ok(g.about.length >= 70 && g.about.length <= 160, `${g.slug}: description is ${g.about.length} long`);
    assert.ok(g.answer.length <= 320, `${g.slug}: answer first, and short`);
    assert.match(g.checked, /^20\d\d-\d\d-\d\d$/);
    assert.ok(g.next.length && g.next.every(n => n !== g.slug && GUIDES.some(o => o.slug === n)), `${g.slug}: a link leads nowhere`);
    if (g.photo) assert.ok(fs.existsSync('public' + g.photo.src), `${g.slug}: photo is missing`);
    const spots = [...g.parts.map(p => p.h), ASKED].map(anchor); assert.ok(spots.every(Boolean) && new Set(spots).size === spots.length, `${g.slug}: two parts share an address`);
    for (const [, u] of g.sources) assert.match(u, /^https:\/\//);
  }
  assert.ok(GUIDES.every(g => GUIDES.some(o => o.next.includes(g.slug))), 'each guide is linked from another');
  assert.equal(MONTHLY.length, 12);
});

test('guides keep our words', () => {
  const text = JSON.stringify(GUIDES.map(({ sources, ...g }) => g));
  assert.doesNotMatch(text, /\b(cheap|bargain|deal|discount|luxur\w*|villas?|stunning|paradise|nestled)\b|—/i);
});
