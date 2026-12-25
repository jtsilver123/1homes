// The gaps closed before going live: sample prices, sample terms, test keys, AI costs and words that belong to phase 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { database, id, migrate } from '../testing/db.js';
import { SAMPLE, ownTerms, sampleNote } from '../lib/site.ts';
import { refuseBots } from '../lib/server/turnstile.ts';
import { aiLimit } from '../lib/server/limit.ts';
import { handler as draft } from '../lib/server/draft.ts';
import { handler as assist } from '../lib/server/assist.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', ANTHROPIC_API_KEY: 'key' });
const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), ana = id(2), OWN = 'Write to us 45 days before and we return everything.';
const OLD = 'Full refund up to 60 days before arrival, half up to 30 days, none after that.';

test('every guest page that shows a starting price says when it is a sample', () => {
  assert.equal(sampleNote({ sample: true }).trim(), 'Sample rates.'); assert.equal(sampleNote({ sample: false }), '');
  const pages = fs.readdirSync(new URL('../components/guest', import.meta.url)).map(f => `components/guest/${f}`).filter(f => /usd\(fromRate/.test(read(f)));
  assert.deepEqual(pages.sort(), ['components/guest/Booking.tsx', 'components/guest/Browse.tsx', 'components/guest/HomePage.tsx']);
  for (const f of pages) for (const line of read(f).split('\n').filter(l => /usd\((fromRate|q\.total)/.test(l))) assert.match(line, /sampleNote\(/, f);
});

test('the site and the database agree on which terms are the owner’s own', async () => {
  const { db } = await database();
  for (const [t, own] of [['', false], [null, false], ['  \n', false], ['...', false], [SAMPLE.cancellation, false], [OLD, false], [OLD.toUpperCase().replaceAll(',', ' ,\n'), false], [`${OLD} Ask us.`, true], [OWN, true]]) {
    assert.equal(ownTerms(t), own, `site: ${t}`); assert.equal((await db.query('select own_terms($1) o', [t])).rows[0].o, own, `database: ${t}`);
  }
});

test('booking opens only on the owner’s own terms, and closes by itself when they go', async () => {
  const { db, as } = await database({ people: { ana: [ana, 'ana@x.com'] } }), home = (await db.query(`update homes set status = 'live' returning id`)).rows[0].id;
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']);
  const put = (x, who = ana) => as('authenticated', who, 'update homes set data = data || $1 where id = $2 returning data', [JSON.stringify(x), home]).then(r => r[0].data);
  const ask = n => as('service_role', null, `select request_stay($1, current_date + $2::int, current_date + $2::int + 8, 2, 'Bo', 'bo@x.com')`, [home, n]);
  await ask(100);
  for (const gone of ['', '   ', OLD, SAMPLE.cancellation]) {
    await put({ sample: false, cancellation: OWN }); assert.equal((await put({ cancellation: gone })).sample, true, gone);
    await assert.rejects(ask(130), /not final yet/); await assert.rejects(put({ sample: false }), /own cancellation terms/); // and it cannot be switched back on
  }
  const { data } = (await db.query('select data from homes')).rows[0]; delete data.sample; // leaving the setting out is no way round
  await assert.rejects(as('authenticated', ana, 'update homes set data = $1', [JSON.stringify(data)]), /own cancellation terms/);
  await assert.rejects(as('service_role', null, `insert into homes (slug, data) values ('x', '{"sample": false}')`), /own cancellation terms/);
  assert.equal((await put({ sample: false, cancellation: OWN })).sample, false); await ask(130);
});

test('a home already taking bookings on sample terms is closed by the update, and one with its own terms stays open', async () => {
  for (const [terms, closed] of [[OLD, true], [OWN, false]]) {
    const { db } = await database({ upTo: '0030' }); await db.query('update homes set data = data || $1', [JSON.stringify({ sample: false, cancellation: terms })]);
    await migrate(db, '0030', '0031'); assert.equal((await db.query('select data from homes')).rows[0].data.sample, closed);
  }
});

test('Turnstile test keys work only on localhost, and a check done elsewhere does not count', async t => {
  const was = { ...process.env }; t.after(() => { for (const k of ['SITE_URL', 'TURNSTILE_SECRET_KEY']) if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k]; });
  t.mock.method(console, 'error', () => {}); let on = 'our.site', asked = 0;
  t.mock.method(globalThis, 'fetch', async () => { asked++; return Response.json({ success: true, hostname: on }); });
  const go = async (at, site, secret) => { Object.assign(process.env, { SITE_URL: site, TURNSTILE_SECRET_KEY: secret }); return (await refuseBots(new Request(`${at}/api/request`, { method: 'POST', headers: { 'x-turnstile-token': 'x' } })))?.status ?? 'ok'; };
  for (const n of [1, 2, 3]) { const key = `${n}x0000000000000000000000000000000AA`;
    for (const [at, site] of [['https://our.site', 'https://our.site'], ['https://our.site', 'http://localhost:3000'], ['http://localhost:3000', 'https://our.site'], ['https://localhost.our.site', 'http://localhost:3000']]) assert.equal(await go(at, site, key), 503, `${key} ${at} ${site}`);
  }
  assert.equal(asked, 0); on = 'example.com'; assert.equal(await go('http://localhost:3000', 'http://localhost:3000', '1x0000000000000000000000000000000AA'), 'ok');
  assert.equal(await go('https://our.site', 'https://our.site/', 'real'), 403); on = undefined; assert.equal(await go('https://our.site', 'https://our.site', 'real'), 403);
  on = 'our.site'; assert.equal(await go('https://our.site', 'https://our.site/', 'real'), 'ok'); assert.equal(await go('https://our.site', 'our.site', 'real'), 503); // not a full address
});

test('60 uses of AI a day for each home, counted by our server alone', async () => {
  const { db, as } = await database({ people: { ana: [ana, 'ana@x.com'] } }), home = (await db.query('select id from homes')).rows[0].id, other = (await db.query(`insert into homes (slug, data) values ('b', '{"sample": true}') returning id`)).rows[0].id;
  const use = h => as('service_role', null, 'select use_ai($1) r', [h]).then(r => r[0].r);
  for (let i = 1; i <= 60; i++) assert.equal(await use(home), true, i);
  assert.equal(await use(home), false); assert.equal(await use(home), false); assert.equal(await use(other), true);
  await db.exec(`update ai_uses set day = day - 1`); assert.equal(await use(home), true); // a new day
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']);
  for (const [role, who] of [['anon', null], ['authenticated', ana]]) { await assert.rejects(as(role, who, 'select use_ai($1)', [home]), /permission denied/); await assert.rejects(as(role, who, 'select * from ai_uses'), /permission denied/); }
});

test('at the limit, or when it cannot be counted, AI is never asked', async t => {
  t.mock.method(console, 'error', () => {}); const HOME = id(7); let count, ai = 0;
  t.mock.method(globalThis, 'fetch', async u => { u = String(u); if (u.includes('anthropic.com')) { ai++; return Response.json({}, { status: 400 }); } if (u.endsWith('/use_ai')) return count(); if (u.includes('/rpc/')) return Response.json([HOME]); return Response.json(u.includes('/homes') ? [{ id: HOME, data: SAMPLE, status: 'live' }] : []); });
  const go = async (h, body) => { const r = await h(new Request('https://site/x', { method: 'POST', headers: { authorization: 'Bearer me' }, body: JSON.stringify({ home: HOME, ...body }) })); return [r.status, (await r.json()).error]; };
  const both = [() => go(draft, { text: 'A three-bedroom condo above the beach, with a covered terrace.' }), () => go(assist, { turns: [{ role: 'user', content: 'Who is next?' }] })];
  for (const f of both) {
    count = () => Response.json(false); const [status, words] = await f(); assert.equal(status, 429); assert.match(words, /60 times.*starts again tomorrow/);
    for (const c of [() => Response.json({ message: 'no' }, { status: 500 }), () => { throw new Error('down'); }, () => Response.json(null)]) { count = c; assert.equal((await f())[0], 503); }
    assert.equal(ai, 0);
  }
  count = () => Response.json(true); for (const f of both) await f(); assert.ok(ai >= 2); assert.equal(await aiLimit(HOME), null);
});

test('phase 1 never shows the word Superadmin', () => {
  const files = ['app', 'components', 'lib'].flatMap(d => fs.readdirSync(new URL(`../${d}`, import.meta.url), { recursive: true }).map(f => `${d}/${f}`)).filter(f => /\.tsx?$/.test(f));
  for (const f of files) for (const line of read(f).split('\n')) if (/Superadmin/.test(line.replace(/\/\*.*?\*\/|\/\/ .*|^\s*(\/?\*).*/g, ''))) assert.match(line, /OPEN/, `${f}: ${line.trim().slice(0, 100)}`);
  assert.match(read('components/admin/Setup.tsx'), /draft: OPEN \? '[^']*Superadmins[^']*' : '[^']*'/);
});

test('nobody signed in can empty a table, even with the rights Supabase gives by default', async () => {
  const { db } = await database({ upTo: '0031' });
  await db.exec('grant truncate, references, trigger on all tables in schema public to anon, authenticated'); await migrate(db, '0031', '0032'); await db.exec('create table later (id int)');
  const left = await db.query(`select c.relname, r, p from pg_class c, unnest(array['anon', 'authenticated']) r, unnest(array['truncate', 'references', 'trigger']) p where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v') and has_table_privilege(r, c.oid, p)`);
  assert.deepEqual(left.rows, []);
});
