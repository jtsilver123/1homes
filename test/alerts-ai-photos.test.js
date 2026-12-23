import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { parse, handler as sync } from '../lib/server/sync.ts';
import { handler as request } from '../lib/server/request.ts';
import { handler as notify } from '../lib/server/notify.ts';
import { handler as assist } from '../lib/server/assist.ts';
import { handler as photos } from '../lib/server/photos.ts';
import { clashes, mailer, paid } from '../lib/server/email.ts';
import { SITE } from '../lib/site.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SYNC_KEY: 'cron', SITE_URL: 'https://home.example/' });
const post = (headers = {}, body = '{}') => new Request('https://site/x', { method: 'POST', headers, body });
const OWNER = { authorization: 'Bearer owner' };
const stay = { id: 'b1', status: 'confirmed', checkin: '2027-03-01', checkout: '2027-03-08', guests: 4, name: 'Ana Guest', email: 'ana@guest.example', phone: '555-0100', message: 'Is there a crib?', notes: '', total: 7000, paid: 0, channel: 'c1', fee_pct: 10 };

/** A small stand-in: owner check, site, owners, one stay. */
function world(t, { booking = stay, contactEmail = 'hello@home.example', other = () => new Response(null, { status: 204 }) } = {}) {
  const calls = [], sent = [];
  t.mock.method(console, 'error', () => {});
  t.mock.method(mailer, 'send', async m => { sent.push(m); });
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u?.url ?? u); calls.push([u, o]);
    if (u.endsWith('is_admin')) return Response.json(new Headers(o.headers).get('authorization') === 'Bearer owner');
    if (u.endsWith('get_site')) return Response.json({ settings: { ...SITE.demo, contactEmail }, blocks: [] });
    if (u.endsWith('owner_emails')) return Response.json(['one@owner.example', 'two@owner.example']);
    if (u.endsWith('request_stay')) return Response.json({ id: 'b1', total: 7000 });
    if (o.method === 'PATCH') return new Response(null, { status: 204 });
    if (/bookings\?(id=eq|status=eq|checkout)/.test(u)) return Response.json([booking]);
    if (u.includes('channels?select=*')) return Response.json([{ id: 'c1', name: 'Airbnb', live: true, fee: 10, import_url: 'https://secret-calendar', export_key: 'secret-key', last_sync: null, last_error: '' }]);
    return other(u, o);
  });
  return { calls, sent };
}

test('Booking.com bookings block dates even though it labels them "Not available"', () => {
  const ics = s => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20270301\r\nDTEND:20270305\r\nSUMMARY:${s}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  assert.equal(parse(ics('CLOSED - Not available'))[0].block, false);
  assert.equal(parse(ics('Reserved'))[0].block, false);
  for (const s of ['Airbnb (Not available)', 'Blocked', 'Not available']) assert.equal(parse(ics(s))[0].block, true, s);
});

test('a request alerts every owner and tells the guest, and a mail failure never loses it', async t => {
  const { sent } = world(t);
  assert.equal((await request(post())).status, 200);
  assert.deepEqual(sent.map(m => m.to), [['one@owner.example', 'two@owner.example'], 'ana@guest.example']);
  assert.match(sent[0].text, /crib/);
  assert.doesNotMatch(sent[1].text, /Ana|crib/); // the form cannot be used to message a stranger
  mailer.send.mock.mockImplementation(async () => { throw new Error('down'); });
  const r = await request(post());
  assert.equal(r.status, 200);
  assert.equal((await r.json()).total, 7000);
});

test('approval email: owners only, confirmed stays only, and it needs a reply address', async t => {
  const id = JSON.stringify({ id: 'b1' });
  let w = world(t);
  assert.equal((await notify(post({}, id))).status, 403);
  assert.equal((await notify(post({ authorization: 'Bearer stranger' }, id))).status, 403);
  assert.equal(w.sent.length, 0);
  assert.equal((await notify(post(OWNER, id))).status, 200);
  assert.deepEqual([w.sent[0].to, w.sent[0].replyTo], ['ana@guest.example', 'hello@home.example']);
  t.mock.restoreAll(); w = world(t, { booking: { ...stay, status: 'request' } });
  assert.equal((await notify(post(OWNER, id))).status, 502);
  t.mock.restoreAll(); w = world(t, { contactEmail: '' });
  assert.match((await (await notify(post(OWNER, id))).json()).error, /contact email/);
  assert.equal(w.sent.length, 0);
});

test('payments and double bookings are reported once', async t => {
  let w = world(t);
  await paid('b1');
  assert.equal(w.sent.length, 2);
  assert.ok(w.calls.some(([u, o]) => o.method === 'PATCH' && u.includes('bookings') && /alerted_at/.test(o.body)));
  t.mock.restoreAll(); w = world(t, { booking: { ...stay, alerted_at: '2027-01-01' } });
  await paid('b1');
  assert.equal(w.sent.length, 0);
  t.mock.restoreAll(); w = world(t, { booking: { ...stay, status: 'conflict' } });
  await clashes();
  assert.match(w.sent[0].subject, /Double booked/);
  mailer.send.mock.mockImplementation(async () => { throw new Error('down'); });
  w.calls.length = 0; await clashes();
  assert.ok(!w.calls.some(([, o]) => o.method === 'PATCH')); // not marked as told, so the next sync tries again
});

test('a calendar down for hours alerts once; a brief blip does not', async t => {
  const run = async c => {
    t.mock.restoreAll();
    const w = world(t, { booking: { ...stay, alerted_at: 'x' }, other: u => u.includes('channels?import_url') ? Response.json([{ id: '1', name: 'Vrbo', import_url: 'https://bad', alerted_at: null, ...c }]) : new Response('gone', { status: 500 }) });
    await sync(post({ 'x-sync-key': 'cron' }));
    return w.sent.filter(m => /not syncing/.test(m.subject)).length;
  };
  const ago = h => new Date(Date.now() - h * 36e5).toISOString();
  assert.equal(await run({ last_sync: ago(1) }), 0);
  assert.equal(await run({ last_sync: ago(4) }), 1);
  assert.equal(await run({ last_sync: ago(9), alerted_at: ago(5) }), 0);
});

test('AI help: owners only, and contact details and calendar links never leave', async t => {
  const ask = JSON.stringify({ turns: [{ role: 'user', content: 'How is March?' }] });
  let body, headers, answer = () => Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', stop_sequence: null, usage: {}, content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: 'Busy.' }] });
  const w = world(t, { other: (u, o) => { assert.match(u, /^https:\/\/api\.anthropic\.com\/v1\/messages/); body = String(o.body); headers = new Headers(o.headers); return answer(); } });
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal((await assist(post(OWNER, ask))).status, 503);
  process.env.ANTHROPIC_API_KEY = 'key';
  assert.equal((await assist(post({}, ask))).status, 403);
  assert.equal(body, undefined);
  assert.deepEqual(await (await assist(post(OWNER, ask))).json(), { text: 'Busy.' });
  assert.match(body, /crib/);
  assert.match(body, /\\"kept\\":6300/);
  assert.doesNotMatch(body, /ana@guest|555-0100|secret-calendar|secret-key|hello@home/);
  assert.equal(headers.get('authorization'), 'Bearer key');
  assert.equal((await assist(post(OWNER, JSON.stringify({ id: 'nope' })))).status, 404);
  assert.equal((await assist(post(OWNER, JSON.stringify({ id: 'b1', note: 'We have a crib' })))).status, 200);
  assert.match(body, /The owner wants it to say: We have a crib/);
  answer = () => Response.json({ type: 'error', error: { type: 'authentication_error', message: 'bad' } }, { status: 401 });
  assert.match((await (await assist(post(OWNER, ask))).json()).error, /key was not accepted/);
  assert.ok(w.calls.length);
});

test('photos: owners only, real JPEGs only, under a name we choose', async t => {
  world(t);
  const put = [], bucket = { put: async (...a) => { put.push(a); } }, jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  assert.equal((await photos(post({ 'x-room': 'pool' }, jpg), bucket)).status, 403);
  assert.equal((await photos(post({ ...OWNER, 'x-room': '../x' }, jpg), bucket)).status, 400);
  assert.equal((await photos(post({ ...OWNER, 'x-room': 'pool' }, '<svg onload=x>'), bucket)).status, 400);
  assert.equal((await photos(post({ ...OWNER, 'x-room': 'pool' }, ''), bucket)).status, 400);
  assert.equal(put.length, 0);
  const { url } = await (await photos(post({ ...OWNER, 'x-room': 'pool' }, jpg), bucket)).json();
  assert.match(url, /^\/photos\/pool-[0-9a-f-]{36}\.jpg$/);
  assert.equal('/photos/' + put[0][0], url);
});

test('only our server can read the owners’ email addresses', async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const f of fs.readdirSync(dir).sort()) await db.exec(fs.readFileSync(new URL(f, dir), 'utf8'));
  await db.exec(`insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'o@x.com'), ('00000000-0000-0000-0000-000000000002', 'stranger@x.com'); insert into admins values ('00000000-0000-0000-0000-000000000001')`);
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query('select owner_emails()'), /permission denied/);
    await db.exec('reset role');
  }
  await db.exec('set role service_role');
  assert.deepEqual((await db.query('select owner_emails() r')).rows[0].r, ['o@x.com']);
});
