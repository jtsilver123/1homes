import test from 'node:test';
import assert from 'node:assert/strict';
import { letterhead, signInEmail } from '../lib/server/letterhead.ts';
import { automatic, confirmed, guestWrote, invited, letter, mailer, nudge, requested } from '../lib/server/email.ts';
import { arrived } from '../lib/messages.ts';
import { SAMPLE } from '../lib/site.ts';
import { id } from '../testing/db.js';

const SITE = 'https://home.example', KEY = id(12), PAGE = `${SITE}/stay/${KEY}`;
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: `${SITE}/`, EMAIL_FROM: 'Home <hello@home.example>', RESEND_API_KEY: 'test' });
const stay = { id: id(11), home: id(10), guest_key: KEY, status: 'confirmed', checkin: '2028-03-01', checkout: '2028-03-08', guests: 4, name: 'Dana Example', email: 'dana@guest.example', phone: '555-0100', message: 'Is there a crib?', total: 12600, paid: 0, channel: null, our_pct: 0, no_refund: true, pay_by: '2027-12-30', advisor: {}, needs_sign: false };
const words = h => h.replace(/<style>.*?<\/style>|<!--.*?-->|<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, ' ');
const dress = (text, more) => letterhead({ subject: 'Hello', text, ...more }, SITE);

/** Every email exactly as Resend gets it. */
async function sent(t, booking, run) {
  const mail = [], data = { ...SAMPLE, contactEmail: 'hello@home.example', askPrice: true, noRefundOnly: true, home: { ...SAMPLE.home, name: 'Cabo Private Stays' } };
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u?.url ?? u);
    if (u.includes('api.resend.com')) { mail.push(JSON.parse(o.body)); return Response.json({}); }
    if (u.includes('homes?id=eq')) return Response.json([{ id: id(10), slug: 'x', status: 'live', data }]);
    if (u.endsWith('_emails')) return Response.json(['owner@home.example']);
    if (u.includes('guides?')) return Response.json([{ pay: 'Zelle' }]);
    if (u.endsWith('guest_stay')) return Response.json({ locked: false });
    return Response.json(u.includes('bookings?') ? [booking] : []);
  });
  await run(); t.mock.restoreAll(); return mail;
}

test('one design for every email: the plain words, a heading, one button, and the link in full', () => {
  const h = dress(`Hi Dana,\n\nYour dates are held.\nStill to pay: $500\n\nWhat to do next:\n${PAGE}\n\n1. Read it.\n2. Pay by “the day”.\n\nSee you soon.`, { title: 'It is a yes', facts: [['Arrive', 'Wed, Mar 1']] }), t = words(h);
  assert.match(t, /It is a yes Hi Dana, Your dates are held\. Arrive Wed, Mar 1 Still to pay \$500 What to do next: 1 Read it\. 2 Pay by “the day”\. Open your private page See you soon\./);
  assert.equal(h.match(/<h1/g).length, 1); assert.equal(h.match(/Open your private page/g).length, 1); assert.ok(t.includes(`use this link: ${PAGE}`)); assert.ok(h.includes(`${SITE}/brand/email-mark.png`)); assert.match(t, /Cabo Private Stays/); // the name is text, so dark mode can lighten it
  assert.doesNotMatch(h, /undefined|null|<script|<form/);
});

test('nothing a guest types can become a link, a button or code', () => {
  const h = dress(`Dana wrote:\n\n“Hi <img src=x onerror=alert(1)>\n\nhttps://bad.example/pay\n\n${SITE}/admin”\n\nTo answer:\n${SITE}/admin?home=1&stay=2`);
  assert.ok(!h.includes('<img src=x') && !h.includes('href="https://bad')); assert.ok(words(h).includes('https://bad.example/pay')); assert.equal(h.match(/border-radius:99px"><a/g).length, 1); assert.match(h, /Open this stay/);
  assert.ok(!dress('Look: "><b>', { title: '<b>x</b>', facts: [['<i>', '"<u>']], photo: '"><script>' }).match(/<b>|<i>|<u>|<script/));
  assert.match(dress('Our map: https://maps.example/a?b=1&c=2.'), /href="https:\/\/maps\.example\/a\?b=1&#38;c=2"/);
  assert.ok(dress(`${SITE}.bad.example/x`).match(/border-radius:99px"><a/) === null);
});

test('guests and owners get it on every email, with the words kept for plain readers', async t => {
  const all = [
    ...await sent(t, { ...stay, status: 'request' }, () => requested(stay.id)), ...await sent(t, stay, () => confirmed(stay.id)),
    ...await sent(t, { ...stay, status: 'declined' }, () => confirmed(stay.id)), ...await sent(t, { ...stay, status: 'cancelled' }, () => confirmed(stay.id)),
    ...await sent(t, stay, () => letter(stay, 'Yes, there is a crib.')), ...await sent(t, stay, () => letter(stay, arrived(stay, 12600, PAGE))),
    ...await sent(t, stay, () => automatic({ booking: stay.id, kind: 'arrival', body: 'See you.' })), ...await sent(t, stay, () => guestWrote(stay.id, 'Is there parking?', false)),
    ...await sent(t, { ...stay, status: 'request' }, () => nudge(stay.id, 'wait')), ...await sent(t, stay, () => invited(id(10), 'new@home.example')),
  ];
  assert.equal(all.length, 11);
  for (const m of all) { assert.ok(m.text && m.html, m.subject); assert.ok(m.html.length < 40000); assert.doesNotMatch(m.html, /undefined|NaN|\[object/); for (const u of m.text.match(/https:\S+/g) ?? []) assert.ok(m.html.includes(u.replaceAll('&', '&#38;')), u); }
  const [owner, asked, yes, no, , wrote, paid] = all;
  assert.match(words(owner.html), /Arrive Wed, Mar 1, 2028 Leave Wed, Mar 8, 2028 Guests 4/); assert.match(words(asked.html), /We have your request/); assert.doesNotMatch(asked.html, /\$|refund/i); // no price before the owners set one
  assert.match(words(yes.html), /Good news: your dates are held .*Your price \$12,600 Pay by Thu, Dec 30/); assert.match(words(yes.html), /non-refundable/); assert.doesNotMatch(yes.html, /Zelle/);
  assert.doesNotMatch(no.html, /home\/hero/); assert.match(words(wrote.html), /Read and answer/); assert.match(words(paid.html), /Your payment arrived/);
  if (process.env.MAILS) (await import('node:fs')).writeFileSync(process.env.MAILS, JSON.stringify(all));
});
test('an email still goes if its design cannot be made', async t => {
  t.mock.method(console, 'error', () => {}); const mail = []; t.mock.method(globalThis, 'fetch', async (_, o) => { mail.push(JSON.parse(o.body)); return Response.json({}); });
  await mailer.send({ to: 'a@b.example', subject: 'Hi', text: 'Hello', facts: 5 && [null] }); assert.equal(mail[0].text, 'Hello'); assert.equal(mail[0].html, undefined);
});

test('the sign-in email Supabase sends has the same design', async () => {
  const { readFileSync, writeFileSync } = await import('node:fs'), at = 'supabase/templates/sign-in.html', now = `${signInEmail('https://caboprivatestays.com')}\n`;
  if (process.env.WRITE) writeFileSync(at, now);
  assert.equal(readFileSync(at, 'utf8'), now, 'Run this test once with WRITE=1, then put the file in Supabase.'); assert.equal(now.split('{{ .ConfirmationURL }}').length, 4); // the button, and the link written out
});
