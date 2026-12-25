import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PRIVACY, TERMS, UPDATED } from '../lib/legal.ts';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), said = w => JSON.stringify(w);

test('guests can reach the terms and privacy pages', () => {
  for (const { path } of [TERMS, PRIVACY]) {
    assert.match(read(`app${path}/page.tsx`), new RegExp(`<Legal page="${path.slice(1)}"`));
    assert.ok(read('components/guest/Frame.tsx').split('export function Footer')[1].includes(`href="${path}"`), `${path} is not in the footer`);
    assert.ok(read('components/guest/Booking.tsx').includes(`href="${path}"`), `${path} is not by the request button`);
    assert.ok(read('app/sitemap.ts').includes(`'${path}'`), `${path} is not in the sitemap`);
  }
  assert.match(UPDATED, /^20\d\d-\d\d-\d\d$/);
});

test('nothing private or unfinished is written on them', () => {
  for (const w of [TERMS, PRIVACY]) {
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

test('the privacy page names every company that handles details, and still has no ads or analytics to tell of', () => {
  const t = said(PRIVACY);
  for (const [name, used] of [['Supabase', 'lib/server/db.ts'], ['Turnstile', 'lib/server/turnstile.ts'], ['Cloudflare', 'lib/server/turnstile.ts'], ['Resend', 'lib/server/email.ts'], ['Google', 'lib/store/remote.ts'], ['Stripe', 'lib/server/stripe.ts'], ['Anthropic', 'lib/server/assist.ts'], ['Beds24', 'lib/server/direct.ts']]) {
    assert.ok(t.includes(name), `${name} is missing`); assert.match(read(used), new RegExp(name, 'i'));
  }
  // It says there are no analytics and that we set no cookies. If this fails, change the page too.
  const files = ['app', 'components', 'lib'].flatMap(d => fs.readdirSync(new URL(`../${d}`, import.meta.url), { recursive: true }).map(f => `${d}/${f}`)).filter(f => /\.tsx?$/.test(f) && f !== 'lib/legal.ts');
  for (const f of files) assert.doesNotMatch(read(f), /document\.cookie|set-cookie|gtag\(|googletagmanager|posthog|plausible|sendBeacon/i, f);
});
