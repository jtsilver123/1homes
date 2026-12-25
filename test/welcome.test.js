import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { records } from '../lib/server/assist.ts';
import { add, today } from '../lib/pricing.ts';
import { SAMPLE } from '../lib/site.ts';

const D = n => add(today(), n), us = id(1), ana = id(2), alex = id(3), ben = id(4);
const people = { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], alex: [alex, 'alex@x.com'], ben: [ben, 'ben@x.com'] };
/** Ana is the main owner of the first home and Alex the second; Ben owns another. */
async function world() {
  const { db, as } = await database({ people, team: [us] }), first = (await db.query('select id from homes')).rows[0].id;
  const second = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h;
  for (const [h, e] of [[first, 'ana@x.com'], [first, 'alex@x.com'], [second, 'ben@x.com']]) await as('service_role', null, 'select add_owner($1, $2, true)', [h, e]);
  await db.query(`update homes set status = 'live' where id = $1`, [first]);
  const stay = async (a, b, status = 'confirmed') => (await db.query(`insert into bookings (home, status, checkin, checkout, name, email, total) values ($1, $2, $3, $4, 'Dana Whitlock', 'dana@x.com', 900) returning id, guest_key`, [first, status, D(a), D(b)])).rows[0];
  const guest = async key => (await as('anon', null, 'select guest_stay($1) s', [key]))[0].s;
  return { db, as, first, second, stay, guest };
}

test('a guest’s page shows the welcome guide only for a confirmed stay, from a week before', async () => {
  const w = await world();
  await w.as('authenticated', alex, `insert into guides (home, address, wifi) values ($1, 'Tower 1', 'secret-wifi')`, [w.first]);
  const soon = await w.stay(3, 6), later = await w.stay(20, 24), asked = await w.stay(4, 5, 'request'), gone = await w.stay(-6, -2), off = await w.stay(5, 6, 'cancelled');
  assert.equal((await w.guest(soon.guest_key)).guide.wifi, 'secret-wifi'); assert.equal((await w.guest(soon.guest_key)).name, 'Dana');
  for (const s of [later, asked, gone, off]) assert.doesNotMatch(JSON.stringify(await w.guest(s.guest_key)), /secret-wifi|Tower 1/);
  assert.doesNotMatch(JSON.stringify(await w.guest(asked.guest_key)), /Dana|dana@/); // whoever typed the address may not be its owner
  assert.equal(await w.guest(id(99)), null); assert.equal(await w.guest(soon.id), null);
  await assert.rejects(w.as('anon', null, 'select * from guides'), /permission denied/);
  assert.equal((await w.as('authenticated', ben, 'select * from guides')).length, 0);
  for (const f of ['get_sites()', `get_site('cabo-private-stays')`]) assert.doesNotMatch(JSON.stringify(await w.as('anon', null, `select ${f} s`)), /secret-wifi|guest_key/);
  await w.as('anon', null, 'select guest_note($1, $2)', [soon.guest_key, { occasion: 'A birthday', status: 'cancelled' }]);
  assert.deepEqual((await w.db.query('select trip, status from bookings where id = $1', [soon.id])).rows[0], { trip: { arriving: '', occasion: 'A birthday', wishes: '' }, status: 'confirmed' });
  await assert.rejects(w.as('anon', null, `select guest_note($1, '{}')`, [asked.guest_key]), /no longer/); await assert.rejects(w.as('anon', null, `select guest_note($1, '{}')`, [gone.guest_key]), /no longer/);
  const [row] = (await w.db.query('select *, checkin::text checkin, checkout::text checkout from bookings where id = $1', [soon.id])).rows;
  assert.ok(!JSON.stringify(records(SAMPLE, [row], [])).includes(row.guest_key), 'the AI helper never sees the private link');
});

test('an invitation opens for its reader, belongs to its home and is linked to what came of it', async () => {
  const w = await world(), make = (who, home, kind = 'guest') => w.as('authenticated', who, `insert into invites (kind, home, sender, name, note) values ($1, $2, 'Ana', 'Dana', 'Come') returning key`, [kind, home]).then(r => r[0].key);
  const key = await make(ana, w.first), open = k => w.as('anon', null, 'select open_invite($1) i', [k]).then(r => r[0].i);
  assert.equal((await open(key)).name, 'Dana'); assert.equal(await open(id(9)), null);
  await assert.rejects(make(ana, w.second, 'owner'), /row-level security/); await assert.rejects(make(ben, w.second), /once this home is live/);
  await assert.rejects(w.as('anon', null, 'select * from invites'), /permission denied/); assert.equal((await w.as('authenticated', ben, 'select * from invites')).length, 0);
  const b = await w.stay(30, 33, 'request'); await w.as('service_role', null, 'select use_invite($1, $2)', [key, b.id]);
  assert.equal((await w.db.query('select invite from bookings where id = $1', [b.id])).rows[0].invite, key);
  const friend = await make(ana, w.first, 'owner'), a = (await w.as('service_role', null, `select apply('Sam', 's@x.com', '', 'both', '') i`))[0].i;
  await w.as('service_role', null, 'select use_invite($1, null, $2)', [friend, a]);
  assert.match((await w.as('authenticated', us, 'select invited_by from applications'))[0].invited_by, /^Ana, Cabo Private Stays/);
  await w.as('authenticated', ana, 'delete from invites where key = $1', [key]); assert.equal(await open(key), null);
});

test('each home keeps one main owner, who looks after the bank and the second owner', async () => {
  const w = await world(), main = () => w.db.query('select email from owners where home = $1 and main', [w.first]).then(r => r.rows.map(x => x.email)), leads = who => w.as('authenticated', who, 'select main_homes() h').then(r => r.length);
  assert.deepEqual(await main(), ['ana@x.com']); assert.equal(await leads(ana), 1); assert.equal(await leads(alex), 0); assert.equal(await leads(us), 2);
  assert.equal((await w.as('authenticated', alex, 'select id from homes')).length, 1);
  for (const n of [3, 4, 5, 6]) await w.as('service_role', null, 'select add_owner($1, $2, false)', [w.first, `kin${n}@x.com`]);
  for (const team of [true, false]) await assert.rejects(w.as('service_role', null, `select add_owner($1, 'seventh@x.com', $2)`, [w.first, team]), /up to 6 owners/);
  assert.equal((await w.db.query('select 1 from owners where home = $1 and main', [w.first])).rows.length, 1); await w.db.query(`delete from owners where email like 'kin%'`);
  await assert.rejects(w.as('authenticated', ana, `select add_owner($1, 'third@x.com', true)`, [w.first]), /permission denied/);
  await assert.rejects(w.as('authenticated', ana, `update owners set main = true where email = 'alex@x.com'`), /permission denied/);
  const drop = (who, e) => w.as('authenticated', who, 'delete from owners where email = $1 returning email', [e]).then(r => r.length);
  assert.equal(await drop(alex, 'alex@x.com'), 0); assert.equal(await drop(ana, 'ana@x.com'), 0); assert.equal(await drop(us, 'ana@x.com'), 0); assert.equal(await drop(ben, 'alex@x.com'), 0);
  await assert.rejects(w.as('authenticated', alex, `select make_main($1, 'alex@x.com')`, [w.first]), /Only the main owner/);
  await w.as('authenticated', ana, `select make_main($1, 'alex@x.com')`, [w.first]); assert.deepEqual(await main(), ['alex@x.com']);
  assert.equal(await drop(alex, 'ana@x.com'), 1); assert.equal((await w.as('authenticated', ana, 'select id from homes')).length, 0);
  await w.db.query('delete from homes where id = $1', [w.second]); // a home can still be removed with its owners
});

test('how to get in stays hidden until a stay booked here is paid in full', async () => {
  const w = await world(); await w.as('authenticated', alex, `insert into guides (home, address, entry) values ($1, 'Tower 1', 'code 4321')`, [w.first]);
  const b = await w.stay(3, 6), see = async () => { const g = await w.guest(b.guest_key); return [g.locked, g.guide.address, g.guide.entry]; };
  await w.db.query('update bookings set total = 1000, paid = 400 where id = $1', [b.id]); assert.deepEqual(await see(), [true, 'Tower 1', '']);
  await w.db.query('update bookings set paid = 1000 where id = $1', [b.id]); assert.deepEqual(await see(), [false, 'Tower 1', 'code 4321']);
  // Another site takes the payment itself
  await w.db.query(`update bookings set paid = 0, channel = (select id from channels where home = $2 limit 1) where id = $1`, [b.id, w.first]); assert.deepEqual(await see(), [false, 'Tower 1', 'code 4321']);
});
