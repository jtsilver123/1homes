import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../../testing/db.js';
import { NEW, WORK, hrefOf } from '../lib/community.ts';

const us = id(1), ana = id(2), ben = id(3), guest = id(4), cleo = id(5), alex = id(6);
const people = { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], ben: [ben, 'ben@x.com'], guest: [guest, 'guest@x.com'], cleo: [cleo, 'cleo@x.com'], alex: [alex, 'alex@x.com'] };
const HELP = { work: 'clean', name: 'Marta Cleans', phone: '+52 000 111 2233', site: '', words: 'Always on time.' };
/** Ana and Alex own the first home, Ben the second. Cleo cleans for Ana. Ana and Ben have profiles. */
async function world() {
  const { db, as } = await database({ people, team: [us] });
  const first = (await db.query('select id from homes')).rows[0].id, second = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h;
  await db.query(`insert into owners values ($1, 'ana@x.com'), ($1, 'alex@x.com'), ($2, 'ben@x.com')`, [first, second]);
  await as('service_role', null, 'select add_helper($1, $2)', [first, 'cleo@x.com']);
  const call = who => async (f, ...a) => Object.values((await as('authenticated', who, `select ${f}(${a.map((_, i) => '$' + (i + 1))})`, a))[0])[0];
  const w = { db, as, us: call(us), ana: call(ana), ben: call(ben), guest: call(guest), cleo: call(cleo), alex: call(alex) };
  await w.ana('save_profile', { ...NEW, name: 'Ana Reyes', open: true }); await w.ben('save_profile', { ...NEW, name: 'Ben Quietman' });
  w.anaId = (await w.ana('community')).profile.id; w.benId = (await w.ben('community')).profile.id;
  w.add = async (who = w.ana, o = {}) => { await who('save_local', null, { ...HELP, ...o }); return (await who('local_list')).find(l => l.name === (o.name ?? HELP.name)).id; };
  return w;
}

test('only owners here see or change the list', async () => {
  const w = await world(), l = await w.add();
  for (const who of [w.guest, w.cleo]) {
    assert.equal(await who('local_list'), null);
    for (const [f, ...a] of [['save_local', null, HELP], ['use_local', l, true], ['report_local', l, ''], ['remove_local', l]]) await assert.rejects(who(f, ...a), /for owners here|Only the owner/, f);
  }
  for (const f of ['local_list()', `save_local(null, '{}')`, `use_local('${l}', true)`, `remove_local('${l}')`, `report_local('${l}', '')`]) await assert.rejects(w.as('anon', null, `select ${f}`), /permission denied/, f);
  for (const role of ['anon', 'authenticated']) for (const t of ['locals', 'local_uses']) for (const q of [`select * from ${t}`, `delete from ${t}`]) await assert.rejects(w.as(role, role === 'anon' ? null : ana, q), /permission denied/, q);
  // An AI assistant signed in as Ana is nobody here, too
  await w.db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: ana, client_id: id(9) })]);
  assert.equal(await w.ana('local_list'), null); await assert.rejects(w.add(w.ana, { name: 'Bot', phone: '+52 999 999 9999' })); await assert.rejects(w.ana('remove_local', l));
  await w.db.query(`select set_config('request.jwt.claims', '', false)`); assert.equal((await w.ana('local_list')).length, 1);
});

test('people change only their own, and a removal by our team is on the log', async () => {
  const w = await world(), l = await w.add();
  await assert.rejects(w.ben('save_local', l, { ...HELP, name: 'Mine now' }), /Only the owner who added/); await assert.rejects(w.ben('remove_local', l), /Only the owner who added/);
  await assert.rejects(w.us('save_local', l, HELP)); // our team removes, and never rewrites
  await w.ana('save_local', l, { ...HELP, words: 'Brilliant.' }); assert.equal((await w.ben('local_list'))[0].words, 'Brilliant.');
  await w.us('remove_local', l); assert.deepEqual(await w.ben('local_list'), []);
  const log = (await w.us('community_monitor')).log; assert.equal(log.length, 1); assert.equal(log[0].action, 'Removed local help'); assert.match(log[0].about, /Ana Reyes/); assert.match(log[0].copy, /Marta Cleans\nBrilliant/);
  await w.ana('remove_local', await w.add()); assert.equal((await w.us('community_monitor')).log.length, 1);
});

test('a profile is needed to add, a private one shows a first name, and paused or blocked owners are left out', async () => {
  const w = await world(); await assert.rejects(w.alex('save_local', null, HELP), /Set up your profile/);
  const l = await w.add(w.ben), look = async (who = w.ana) => (await who('local_list'));
  let [x] = await look(); assert.deepEqual([x.who.id, x.who.name, x.mine], [null, 'Ben', false]); assert.doesNotMatch(JSON.stringify(x), new RegExp(`Quietman|${w.benId}|ben@`)); assert.equal((await look(w.ben))[0].mine, true);
  await w.us('hold_profile', w.benId, true); assert.deepEqual(await look(), []); await assert.rejects(w.add(w.ben, { name: 'More' }), /paused/); await w.us('hold_profile', w.benId, false); assert.equal((await look()).length, 1);
  await w.ana('block_profile', w.benId); assert.deepEqual(await look(), []); await w.add(w.ana); assert.equal((await look(w.ben)).length, 1); // and adding the same number does not say who is hidden
  assert.equal((await look(w.ben))[0].id, l);
});

test('one entry for each number, and a count of who else uses them', async () => {
  const w = await world(), l = await w.add(), get = async who => (await who('local_list'))[0];
  await assert.rejects(w.add(w.ben, { name: 'Marta again', phone: '000-111-2233' }), /Marta Cleans is already on the list/); await w.ana('save_local', l, HELP);
  assert.deepEqual([(await get(w.ben)).uses, (await get(w.ben)).used], [0, false]);
  await w.ben('use_local', l, true); await w.ben('use_local', l, true); assert.deepEqual([(await get(w.ben)).uses, (await get(w.ben)).used, (await get(w.ana)).uses, (await get(w.ana)).used], [1, true, 1, false]);
  await assert.rejects(w.ana('use_local', l, true), /no longer on the list/); // their own
  await w.us('hold_profile', w.benId, true); assert.equal((await get(w.ana)).uses, 0); await w.us('hold_profile', w.benId, false);
  await w.ben('use_local', l, false); assert.equal((await get(w.ana)).uses, 0);
});

test('only a real number or website is kept, and a link leads nowhere else', async () => {
  const w = await world(), no = (o, why) => assert.rejects(w.add(w.ana, o), why, JSON.stringify(o));
  await no({ name: ' ' }, /name/); await no({ phone: '' }, /phone number or a website/); await no({ phone: '.......' }, /does not look right/); await w.db.exec('delete from community_log');
  for (const o of [{ phone: '+52 000 111<script>' }, { work: 'spy' }, { words: 'x'.repeat(301) }]) await no(o, /violates check/);
  for (const site of ['javascript:alert(1)', 'https://a.com', 'a.com/"onclick="x', 'a b.com', 'nowhere']) await no({ site }, /violates check/);
  for (const [i, work] of Object.keys(WORK).entries()) { await w.db.exec('delete from community_log'); await w.add(w.ana, { name: work, work, phone: '', site: `a${i}.com/here?x=1` }); }
  assert.equal((await w.ana('local_list')).length, 5);
  assert.equal(hrefOf({ kind: 'phone', value: HELP.phone }), 'tel:+520001112233'); assert.equal(hrefOf({ kind: 'website', value: 'a.com/x' }), 'https://a.com/x'); assert.equal(hrefOf({ kind: 'website', value: 'javascript:alert(1)' }), undefined);
});

test('a report reaches our team only, and can be closed or acted on', async () => {
  const w = await world(), l = await w.add();
  await w.ben('report_local', l, 'Not a cleaner'); await w.ben('report_local', l, 'again'); await assert.rejects(w.ben('report_local', id(99), ''), /already removed/);
  await assert.rejects(w.ben('community_monitor'), /Only our team/); assert.equal((await w.ana('community')).reports, 0); assert.equal((await w.us('community')).reports, 1);
  const [r] = (await w.us('community_monitor')).reports; assert.deepEqual([r.local, r.message, r.event, r.reason, r.text, r.name], [l, null, null, 'Not a cleaner', 'Marta Cleans\nAlways on time.', 'Ana Reyes']);
  await w.us('clear_report', r.id); const m = await w.us('community_monitor'); assert.deepEqual(m.reports, []); assert.equal(m.log[0].copy, 'Marta Cleans');
  await w.ben('report_local', l, ''); await w.us('remove_local', l); assert.deepEqual((await w.us('community_monitor')).reports, []);
});
