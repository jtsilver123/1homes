import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as legal from '../lib/legal.ts';
import { TERMS, UPDATED } from '../lib/legal.ts';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), said = w => JSON.stringify(w);

test('guests can reach the terms', () => {
  for (const { path } of [TERMS]) {
    assert.match(read(`app${path}/page.tsx`), /<Legal /);
    assert.ok(read('components/guest/Frame.tsx').split('export function Footer')[1].includes(`href="${path}"`), `${path} is not in the footer`);
    assert.ok(read('components/guest/Booking.tsx').includes(`href="${path}"`), `${path} is not by the request button`);
    assert.ok(read('app/sitemap.ts').includes(`'${path}'`), `${path} is not in the sitemap`);
  }
  assert.match(UPDATED, /^20\d\d-\d\d-\d\d$/);
});

test('nothing private or unfinished is written on them', () => {
  for (const w of [TERMS]) {
    const words = [w.lead, w.about, ...w.parts.flatMap(p => [p.h, ...p.p ?? [], ...(p.list ?? []).flat()])].join('\n');
    assert.doesNotMatch(words, /[[\]]|\S@\S|TODO|—/);
  }
  assert.doesNotMatch(read('components/guest/Legal.tsx'), /[\w.]@[\w-]+\.\w/); // the address comes from the home's settings
});

test('the terms say how asking and paying work', () => {
  const t = said(TERMS);
  assert.match(t, /not a booking yet/); assert.match(t, /booked when we say yes/);
  assert.match(t, /pay us directly, for example by Zelle, Venmo or bank transfer/); assert.match(t, /pay only in the way your private stay page says/);
});

test('the privacy page stays off the site until the owners say so', () => {
  assert.equal('PRIVACY' in legal, false); assert.equal(fs.existsSync(new URL('../app/privacy', import.meta.url)), false);
  for (const f of ['components/guest/Frame.tsx', 'components/guest/Booking.tsx', 'app/sitemap.ts']) assert.doesNotMatch(read(f), /\/privacy/, f);
});
