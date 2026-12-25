import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from '../testing/db.js';
import { refuseBots } from '../lib/server/turnstile.ts';
import { calendar } from '../lib/server/calendar.ts';
import { handler as sync } from '../lib/server/sync.ts';
import { handler as request } from '../lib/server/request.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SYNC_KEY: 'cron' });
const HOME = '00000000-0000-0000-0000-0000000000aa', OTHER = '00000000-0000-0000-0000-0000000000bb';
const post = (headers = {}, body = '{}') => new Request('https://site/x', { method: 'POST', headers, body });
const stub = (t, f) => t.mock.method(globalThis, 'fetch', async (u, o) => f(String(u), o));

test('the database refuses requests that skip our server', async () => {
  const { db } = await database();
  const ask = `select request_stay((select id from homes), current_date + 200, current_date + 210, 2, 'Guest', 'g@x.com')`;
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query(ask), /permission denied/);
    await db.query('select get_sites()');
    await db.exec('reset role');
  }
  await db.exec('set role service_role');
  assert.equal((await db.query(ask)).rows.length, 1);
});

test('Turnstile refuses when it is unset, missing, failing or down', async t => {
  delete process.env.TURNSTILE_SECRET_KEY;
  t.mock.method(console, 'error', () => {});
  assert.equal((await refuseBots(post({ 'x-turnstile-token': 'x' }))).status, 503);
  process.env.TURNSTILE_SECRET_KEY = 'secret'; const was = process.env.SITE_URL; process.env.SITE_URL = 'https://our.site'; t.after(() => { process.env.SITE_URL = was; });
  let answer = () => Response.json({ success: false });
  const f = stub(t, () => answer());
  assert.equal((await refuseBots(post())).status, 403);
  assert.equal(f.mock.callCount(), 0);
  assert.equal((await refuseBots(post({ 'x-turnstile-token': 'x' }))).status, 403);
  answer = () => { throw new Error('down'); };
  assert.equal((await refuseBots(post({ 'x-turnstile-token': 'x' }))).status, 403);
  answer = () => Response.json({ success: true, hostname: 'our.site' });
  assert.equal(await refuseBots(post({ 'x-turnstile-token': 'x' })), null);
});

test('guests see our own messages, never database internals', async t => {
  t.mock.method(console, 'error', () => {});
  let err = { code: 'P0001', message: 'Those dates were just taken.' };
  stub(t, () => Response.json(err, { status: 400 }));
  assert.match(await (await request(post())).text(), /phone number/);
  assert.deepEqual(await (await request(post({}, '{"phone":"555 010 9999"}'))).json(), { error: 'Those dates were just taken.' });
  err = { code: '42P01', message: 'relation "secret" does not exist' };
  assert.doesNotMatch(await (await request(post({}, '{"phone":"555 010 9999"}'))).text(), /secret/);
});

test('calendar link: dates only, and an error is never an empty calendar', async t => {
  t.mock.method(console, 'error', () => {});
  const key = '00000000-0000-0000-0000-000000000001';
  let answer = () => Response.json([{ id: 'a', start: '2027-01-02', end: '2027-01-05' }]);
  stub(t, () => answer());
  const r = await calendar(key + '.ics');
  assert.match(r.headers.get('content-type'), /text\/calendar/);
  assert.match(await r.text(), /DTSTART;VALUE=DATE:20270102\r\nDTEND;VALUE=DATE:20270105/);
  answer = () => Response.json({ message: 'down' }, { status: 500 });
  assert.equal((await calendar(key + '.ics')).status, 503);
  answer = () => Response.json(null);
  assert.equal((await calendar(key + '.ics')).status, 404);
  assert.equal((await calendar('nope.ics')).status, 404);
});

test('sync runs for the schedule or an owner, and one bad calendar does not stop the rest', async t => {
  let mine = []; const calls = [];
  stub(t, (u, o) => {
    calls.push([u, o]);
    if (u.endsWith('my_homes')) return Response.json(mine);
    if (u.includes('channels?import_url')) return Response.json([{ id: '1', home: HOME, name: 'Bad', import_url: 'https://bad' }, { id: '2', home: HOME, name: 'Good', import_url: 'https://good' }]);
    if (u.includes('bookings?channel=eq')) return Response.json([]);
    if (u === 'https://bad') return new Response('<html>Sign in</html>');
    if (u === 'https://good') return new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR');
    return new Response(null, { status: 204 });
  });
  assert.equal((await sync(post())).status, 403);
  assert.equal((await sync(post({ 'x-sync-key': 'wrong' }))).status, 403);
  assert.equal((await sync(post({ authorization: 'Bearer stranger' }, JSON.stringify({ home: HOME })))).status, 403);
  assert.ok(calls.every(([, o]) => o.headers.apikey !== 'svc')); // nobody above reached the service role key
  mine = [HOME];
  assert.equal((await sync(post({ authorization: 'Bearer owner' }, JSON.stringify({ home: OTHER })))).status, 403);
  assert.equal((await sync(post({ authorization: 'Bearer owner' }))).status, 403);
  for (const h of [{ 'x-sync-key': 'cron' }, { authorization: 'Bearer owner' }]) {
    const r = await (await sync(post(h, JSON.stringify({ home: HOME })))).json();
    assert.deepEqual(r.map(x => [x.name, x.ok]), [['Bad', false], ['Good', true]]);
  }
  assert.equal(calls.filter(([u]) => u.includes('channels?import') && u.includes(`&home=eq.${HOME}`)).length, 1); // the schedule covers every home, the button just theirs
  assert.ok(calls.some(([u, o]) => u.includes('channels?id=eq.1') && /not a calendar link/.test(o.body)));
});
