import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { hidesContact } from '../lib/found.ts';

const us = id(1), ana = id(2), D = n => add(today(), n), read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('other owners stay hidden until the switch is on', async () => {
  delete process.env.NEXT_PUBLIC_OPEN_TO_OWNERS; const off = await import('../lib/phase.ts?off'); assert.equal(off.OPEN, false); assert.equal(off.notYet().status, 404);
  process.env.NEXT_PUBLIC_OPEN_TO_OWNERS = 'yes'; const on = await import('../lib/phase.ts?on'); assert.equal(on.OPEN, true); assert.equal(on.notYet(), undefined); delete process.env.NEXT_PUBLIC_OPEN_TO_OWNERS;
  for (const f of ['app/api/apply/route.ts', 'app/api/join/route.ts', 'app/api/join/decide/route.ts', 'app/api/join/proof/route.ts', 'app/api/bank/route.ts', 'app/api/payout/route.ts', 'app/api/profile-photo/route.ts']) for (const line of read(f).split('\n').filter(l => /export const (GET|POST|DELETE)/.test(l))) assert.match(line, /notYet\(\) \?\?/, f);
  for (const f of ['app/owners/page.tsx', 'app/join/page.tsx']) assert.match(read(f), /if \(!OPEN\) notFound\(\)/, f);
  for (const f of ['app/[place]/page.tsx', 'app/[place]/cabo/page.tsx', 'app/[place]/cabo/[guide]/page.tsx']) assert.match(read(f), /OPEN \? PROPERTIES\.find/, f);
  // Links to those two pages are written only where the switch is read. Their own pages, and those only they lead to, are left out.
  const files = fs.readdirSync(new URL('../', import.meta.url), { recursive: true }).filter(f => /^(app|components)\/.*\.tsx?$/.test(f) && !/^app\/(join|owners)\/|guest\/Invitation/.test(f));
  for (const f of files) for (const line of read(f).split('\n')) if (/["'`]\/(owners|join)["'`]/.test(line)) assert.match(line, /OPEN/, `${f}: ${line.trim().slice(0, 90)}`);
});

test('phase 1 meets phase 2 only in the places we know about', () => {
  // A new place here is fine if it needs phase 2: read the switch there, then add it to this list and to phase2/README.md.
  const doors = ['app/api/apply/route.ts', 'app/api/bank/route.ts', 'app/api/join/decide/route.ts', 'app/api/join/proof/route.ts', 'app/api/join/route.ts', 'app/api/payout/route.ts', 'app/api/profile-photo/route.ts', 'app/api/sync/route.ts', 'app/join/page.tsx', 'app/owners/page.tsx',
    'components/admin/AdminApp.tsx', 'components/admin/Payouts.tsx', 'components/admin/Setup.tsx', 'components/admin/Today.tsx', 'lib/server/email.ts'];
  const files = ['app', 'components', 'lib'].flatMap(d => fs.readdirSync(new URL(`../${d}`, import.meta.url), { recursive: true }).map(f => `${d}/${f}`)).filter(f => /\.tsx?$/.test(f));
  assert.deepEqual(files.filter(f => /['"][^'"\n]*\/phase2\//.test(read(f))).sort(), doors.sort());
  const told = read('phase2/README.md'); for (const f of doors) assert.ok(told.includes(f.startsWith('app/api/') ? f.slice(3).replace('/route.ts', '') : f), `phase2/README.md does not mention ${f}`);
});

test('our own home has no fee, shows its guests at once, and only we can say it is ours', async () => {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'] }, team: [us] });
  const h = (await db.query('select * from homes')).rows[0]; assert.deepEqual([+h.direct_pct, h.data.ours], [0, true]);
  await db.query(`update homes set status = 'live', data = data || '{"payOnline": true, "contactEmail": "ana@x.com"}'`);
  await as('service_role', null, 'select add_owner($1, $2, true)', [h.id, 'ana@x.com']);
  const r = (await as('service_role', null, `select request_stay($1, $2, $3, 2, 'Dana Reed', 'dana@guest.com', '555 010 9999', 'Hello') r`, [h.id, D(60), D(66)]))[0].r;
  const b = (await as('authenticated', ana, 'select * from my_bookings where id = $1', [r.id]))[0]; assert.deepEqual([+b.our_pct, b.hidden, b.email], [0, false, 'dana@guest.com']);
  assert.equal(hidesContact(b, true, today()), false);
  const page = (await as('anon', null, 'select guest_stay($1) s', [r.key]))[0].s; assert.deepEqual([page.email, page.write, page.hidden, page.found], ['ana@x.com', true, false, false]);
  await assert.rejects(as('authenticated', ana, `update homes set data = data - 'ours'`), /Only our team/);
  await as('authenticated', ana, `update homes set data = data || '{"maxGuests": 7}'`); await as('authenticated', us, `update homes set data = data - 'ours'`);
  // A home added later starts as someone else's, with our usual fee.
  const two = (await as('authenticated', us, `select add_home('Two', 'two') id`))[0].id, n = (await db.query('select * from homes where id = $1', [two])).rows[0]; assert.deepEqual([+n.direct_pct, n.data.ours], [10, undefined]);
  await as('service_role', null, 'select add_owner($1, $2, true)', [two, 'ana@x.com']); await assert.rejects(as('authenticated', ana, `update homes set data = data || '{"ours": true}' where id = $1`, [two]), /Only our team/);
});
