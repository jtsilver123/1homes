import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { parse, handler as sync } from '../lib/server/sync.ts';
import { handler as request } from '../lib/server/request.ts';
import { handler as notify } from '../lib/server/notify.ts';
import { handler as assist } from '../lib/server/assist.ts';
import { handler as photos } from '../lib/server/photos.ts';
import { clashes, mailer, paid } from '../lib/server/email.ts';
import { SAMPLE } from '../lib/site.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SYNC_KEY: 'cron', SITE_URL: 'https://home.example/' });
const post = (headers = {}, body = '{}') => new Request('https://site/x', { method: 'POST', headers, body });
const OWNER = { authorization: 'Bearer owner' };
const HOME = id(10), STAY = id(11);
const home = { id: HOME, slug: 'x', status: 'live', data: { ...SAMPLE, contactEmail: 'hello@home.example' }, direct_pct: 10 };
const stay = { id: STAY, home: HOME, status: 'confirmed', checkin: '2027-03-01', checkout: '2027-03-08', guests: 4, name: 'Ana Guest', email: 'ana@guest.example', phone: '555-0100', message: 'Is there a crib?', notes: '', total: 7000, paid: 0, channel: 'c1', fee_pct: 10, our_pct: 0 };

/** A small stand-in: owner check, site, owners, one stay. */
function world(t, { booking = stay, contactEmail = 'hello@home.example', other = () => new Response(null, { status: 204 }) } = {}) {
  const calls = [], sent = [];
  t.mock.method(console, 'error', () => {});
  t.mock.method(mailer, 'send', async m => { sent.push(m); });
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u?.url ?? u); calls.push([u, o]);
    if (u.endsWith('my_homes')) return Response.json(new Headers(o.headers).get('authorization') === 'Bearer owner' ? [HOME] : []);
    if (u.includes('homes?id=eq') && o.method !== 'PATCH') return Response.json([{ ...home, data: { ...home.data, contactEmail } }]);
    if (u.endsWith('owner_emails')) return Response.json(['one@owner.example', 'two@owner.example']);
    if (u.endsWith('request_stay')) return Response.json({ id: STAY, total: 7000 });
    if (o.method === 'PATCH') return new Response(null, { status: 204 });
    if (/bookings\?(id=eq|status=eq|home=eq)/.test(u)) return Response.json([booking]);
    if (u.includes('channels?home=eq')) return Response.json([{ id: 'c1', name: 'Airbnb', live: true, fee: 10, import_url: 'https://secret-calendar', export_key: 'secret-key', last_sync: null, last_error: '' }]);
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
  assert.equal((await request(post({}, '{"phone":"555 010 9999"}'))).status, 200);
  assert.deepEqual(sent.map(m => m.to), [['one@owner.example', 'two@owner.example'], 'ana@guest.example']);
  assert.match(sent[0].text, /crib/);
  assert.doesNotMatch(sent[1].text, /Ana|crib/); // the form cannot be used to message a stranger
  mailer.send.mock.mockImplementation(async () => { throw new Error('down'); });
  const r = await request(post({}, '{"phone":"555 010 9999"}'));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).total, 7000);
});

test('approval email: owners only, confirmed stays only, and it needs a reply address', async t => {
  const id = JSON.stringify({ id: STAY });
  let w = world(t);
  assert.equal((await notify(post({}, id))).status, 403);
  assert.equal((await notify(post({ authorization: 'Bearer stranger' }, id))).status, 403);
  assert.equal(w.sent.length, 0);
  assert.equal((await notify(post(OWNER, id))).status, 200);
  assert.deepEqual([w.sent[0].to, w.sent[0].replyTo], ['ana@guest.example', 'hello@home.example']);
  t.mock.restoreAll(); w = world(t, { booking: { ...stay, status: 'request' } });
  assert.equal((await notify(post(OWNER, id))).status, 502);
  t.mock.restoreAll(); w = world(t, { booking: { ...stay, status: 'declined' } });
  assert.equal((await notify(post(OWNER, id))).status, 200);
  assert.match(w.sent[0].text, /cannot take.*Nothing was charged/s);
  t.mock.restoreAll(); w = world(t, { contactEmail: '' });
  assert.match((await (await notify(post(OWNER, id))).json()).error, /contact email/);
  assert.equal(w.sent.length, 0);
});

test('emails go through Resend, and stay off until it is set up', async t => {
  const calls = [], m = { to: 'ana@guest.example', subject: 'Hi', text: 'Hello', replyTo: 'hello@home.example' };
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, o) => { calls.push([url, o]); return calls.length > 1 ? Response.json({ message: 'no' }, { status: 422 }) : Response.json({ id: 'x' }); });
  const was = { ...process.env }; t.after(() => { process.env = was; });
  delete process.env.RESEND_API_KEY; process.env.EMAIL_FROM = 'Home <hello@home.example>';
  await assert.rejects(mailer.send(m), /not set up/); assert.equal(calls.length, 0);
  process.env.RESEND_API_KEY = 'test-key'; await mailer.send(m);
  const [url, o] = calls[0]; assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(o.headers.authorization, 'Bearer test-key'); assert.ok(o.headers['user-agent']);
  const { html, ...plain } = JSON.parse(o.body); assert.match(html, /Hello/); assert.deepEqual(plain, { from: 'Home <hello@home.example>', to: m.to, subject: 'Hi', text: 'Hello', reply_to: m.replyTo });
  await assert.rejects(mailer.send(m), /could not be sent/);
});

test('payments and double bookings are reported once', async t => {
  let w = world(t);
  await paid(STAY);
  assert.equal(w.sent.length, 2);
  assert.ok(w.calls.some(([u, o]) => o.method === 'PATCH' && u.includes('bookings') && /alerted_at/.test(o.body)));
  t.mock.restoreAll(); w = world(t, { booking: { ...stay, alerted_at: '2027-01-01' } });
  await paid(STAY);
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
    const w = world(t, { booking: { ...stay, alerted_at: 'x' }, other: u => u.includes('channels?import_url') ? Response.json([{ id: '1', home: HOME, name: 'Vrbo', import_url: 'https://bad', alerted_at: null, ...c }]) : new Response('gone', { status: 500 }) });
    await sync(post({ 'x-sync-key': 'cron' }));
    return w.sent.filter(m => /needs a look/.test(m.subject)).length;
  };
  const ago = h => new Date(Date.now() - h * 36e5).toISOString();
  assert.equal(await run({ last_sync: ago(1) }), 0);
  assert.equal(await run({ last_sync: ago(4) }), 1);
  assert.equal(await run({ last_sync: ago(9), alerted_at: ago(5) }), 0);
});

test('a calendar that suddenly comes back empty is believed only the second time', async t => {
  const run = async (last_error, stays) => {
    t.mock.restoreAll();
    const w = world(t, { other: u => u.includes('channels?import_url') ? Response.json([{ id: '1', home: HOME, name: 'Vrbo', import_url: 'https://cal.example', alerted_at: null, last_sync: null, last_error }]) : u.includes('bookings?channel=eq') ? Response.json(stays) : u === 'https://cal.example' ? new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR') : new Response(null, { status: 204 }) });
    const [r] = await (await sync(post({ 'x-sync-key': 'cron' }))).json();
    return [r, w.calls.some(([u]) => u.endsWith('sync_channel'))];
  };
  const two = [{ id: 'a' }, { id: 'b' }], [first, wrote] = await run('', two);
  assert.equal(first.ok, false); assert.equal(wrote, false);
  assert.deepEqual(await run(first.error, two), [{ name: 'Vrbo', ok: true }, true]);
  assert.equal((await run('', [{ id: 'a' }]))[1], false);
  assert.deepEqual(await run('', []), [{ name: 'Vrbo', ok: true }, true]);
});

test('AI help: owners only, and contact details and calendar links never leave', async t => {
  const ask = JSON.stringify({ home: HOME, turns: [{ role: 'user', content: 'How is March?' }] });
  let body, headers, answer = () => Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', stop_sequence: null, usage: {}, content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: 'Busy.' }] });
  const w = world(t, { other: (u, o) => { if (u.endsWith('/rpc/use_ai')) return Response.json(true); if (u.includes('letters?booking=eq')) return (assert.match(u, /from_guest=is\.true&to_team=is\.false/), Response.json([{ body: 'And parking? https://site/stay/secret-key' }, { body: 'Lovely.' }])); assert.match(u, /^https:\/\/api\.anthropic\.com\/v1\/messages/); body = String(o.body); headers = new Headers(o.headers); return answer(); } });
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
  assert.equal((await assist(post(OWNER, JSON.stringify({ home: HOME, id: 'nope' })))).status, 404);
  assert.equal((await assist(post(OWNER, JSON.stringify({ home: HOME, id: STAY, note: 'We have a crib' })))).status, 200);
  assert.match(body, /The owner wants it to say: We have a crib/);
  assert.match(body, /Guest: Lovely\.\\nGuest: And parking\? \(link\)/); assert.doesNotMatch(body, /secret-key/);
  answer = () => Response.json({ type: 'error', error: { type: 'authentication_error', message: 'bad' } }, { status: 401 });
  assert.match((await (await assist(post(OWNER, ask))).json()).error, /not working right now/);
  assert.ok(w.calls.length);
});

test('photos: owners only, real JPEGs only, under a name we choose', async t => {
  world(t);
  const put = [], bucket = { put: async (...a) => { put.push(a); } }, jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  assert.equal((await photos(post({ 'x-home': HOME }, jpg), bucket)).status, 403);
  assert.equal((await photos(post({ ...OWNER, 'x-home': '../x' }, jpg), bucket)).status, 403);
  assert.equal((await photos(post({ ...OWNER, 'x-home': HOME }, '<svg onload=x>'), bucket)).status, 400);
  assert.equal((await photos(post({ ...OWNER, 'x-home': HOME }, ''), bucket)).status, 400);
  assert.equal(put.length, 0);
  const { url } = await (await photos(post({ ...OWNER, 'x-home': HOME }, jpg), bucket)).json();
  assert.match(url, /^\/photos\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/);
  assert.equal('/photos/' + put[0][0], url);
});

test('only our server can read the owners’ email addresses', async () => {
  const { db } = await database({ people: { a: [id(1), 'Us@x.com'], b: [id(2), 'stranger@x.com'] }, team: [id(1)] });
  await db.exec(`insert into owners select id, 'host@x.com' from homes`);
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query('select owner_emails((select id from homes))'), /permission denied/);
    await db.exec('reset role');
  }
  await db.exec('set role service_role');
  assert.deepEqual((await db.query('select owner_emails((select id from homes)) r')).rows[0].r, ['host@x.com', 'us@x.com']);
});
