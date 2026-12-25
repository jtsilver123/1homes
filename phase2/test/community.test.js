import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { database, id } from '../../testing/db.js';
import { NEW, cardOf, firstOf, initials, roomFor, shared } from '../lib/community.ts';
import { add, today } from '../../lib/pricing.ts';
import { handler as photo } from '../server/profile-photo.ts';

const D = n => add(today(), n), us = id(1), ana = id(2), ben = id(3), alex = id(4), guest = id(5), faker = id(6);
const people = { us: [us, 'us@x.com'], ana: [ana, 'Ana@x.com'], ben: [ben, 'ben@x.com'], alex: [alex, 'alex@x.com'], guest: [guest, 'guest@x.com'], faker: [faker, 'late@x.com', false] };
const TABLES = ['profiles', 'profile_members', 'visits', 'rooms', 'messages', 'events', 'rsvps', 'reports', 'community_actions', 'community_log', 'friendships', 'blocks'];

/** Ana and Alex own the first home; Ben owns the second, a draft. Ana and Ben show their profiles. */
async function world() {
  const { db, as } = await database({ people, team: [us] });
  const first = (await db.query('select id from homes')).rows[0].id, second = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h;
  await db.query(`insert into owners values ($1, 'ana@x.com'), ($1, 'alex@x.com'), ($2, 'ben@x.com'), ($1, 'late@x.com')`, [first, second]);
  const call = who => async (f, ...a) => Object.values((await as('authenticated', who, `select ${f}(${a.map((_, i) => '$' + (i + 1))})`, a))[0])[0];
  const w = { db, as, first, second, us: call(us), ana: call(ana), ben: call(ben), alex: call(alex), guest: call(guest), faker: call(faker) };
  await w.ana('save_profile', { ...NEW, kind: 'couple', name: 'Ana and Alex', first: 'Ana', place: 'Lisbon', contact: 'secret-phone', languages: 'Portuguese', share: ['place'], homes: [first, second], units: [{ home: first, property: 'one', unit: '803' }, { home: second, property: 'one', unit: '1' }], open: true });
  await w.ben('save_profile', { ...NEW, name: 'Ben', about: 'Hi', open: true });
  w.welcome = (await w.ana('community')).rooms[0].id;
  return w;
}
const party = (o = {}) => ({ title: 'Dinner', starts: D(3) + 'T18:00', place: 'Beach', details: '', most: null, ...o });

test('outsiders, unconfirmed emails and signed-out people get nothing', async () => {
  const w = await world(); await w.ana('post_message', w.welcome, 'hello');
  for (const who of [w.guest, w.faker]) {
    assert.equal(await who('community'), null); assert.equal(await who('room_messages', w.welcome), null); assert.equal(await who('may_add_photo'), false);
    for (const [f, ...a] of [['save_profile', { ...NEW, name: 'X', open: true }], ['post_message', w.welcome, 'x'], ['save_event', null, party()], ['report_post', id(9), null], ['add_visit', D(1), D(3)]]) await assert.rejects(who(f, ...a), /for owners here|Set up your profile/, f);
  }
  const open = (await w.db.query(`select p.proname n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`)).rows.map(r => r.n);
  const ours = ['0007_community', '0011_friends'].map(f => fs.readFileSync(new URL(`../../supabase/migrations/${f}.sql`, import.meta.url), 'utf8')).join().matchAll(/create function public\.(\w+)/g);
  assert.deepEqual([...ours].map(m => m[1]).filter(n => open.includes(n)), []);
  for (const role of ['anon', 'authenticated']) for (const t of TABLES) for (const sql of [`select * from ${t}`, `delete from ${t}`]) await assert.rejects(w.as(role, role === 'anon' ? null : ana, sql), /permission denied/, sql);
  // The helpers that skip the privacy checks are not callable by members either
  for (const f of [`homes_of('${ana}')`, `who('${id(1)}')`, 'speaker()', `spend('x', 1, 1)`, 'my_profile()', `can_join('${id(1)}')`, `profile_open('${id(1)}')`, `friend_state('${id(1)}')`, `may_ask('${id(1)}')`, `property_of('${w.first}')`, `title_of('${id(1)}')`]) await assert.rejects(w.as('authenticated', ben, `select ${f}`), /permission denied/, f);
});

test('members never receive hidden facts, hidden profiles, private dates, reports or emails', async () => {
  const w = await world();
  await w.ana('add_visit', D(100), D(105)); await w.ana('add_visit', D(2), D(6), 'owners'); await w.ana('post_message', w.welcome, 'hello'); await w.ana('save_event', null, party());
  const seen = async () => JSON.stringify([await w.ben('community'), await w.ben('room_messages', w.welcome)]);
  let c = await w.ben('community'), text = await seen();
  const card = c.people.find(p => p.name === 'Ana and Alex');
  assert.equal(card.place, 'Lisbon'); assert.equal(card.contact, ''); assert.equal(card.languages, '');
  assert.deepEqual(card.homes, ['Cabo Private Stays']); // only a home they own, whatever they sent
  assert.deepEqual(c.visits.map(v => v.arrive), [D(2)]);
  assert.doesNotMatch(text, /secret-phone|Portuguese|@x\.com/); assert.ok(!text.includes(D(100)));
  assert.equal((await w.ana('community')).visits.length, 2);
  // The preview people see before saving is what the database then shows others
  const { profile, homes } = await w.ana('community'), units = homes.map(h => ({ ...h, home: h.id }));
  assert.deepEqual(cardOf({ ...profile, units }, homes, false, false), card); assert.deepEqual(card.units, [{ property: 'one', unit: '' }]); assert.equal(homes[0].unit, '803');
  // Going private takes away the card at once. What they shared with every owner stays, under a first name only.
  await w.ana('save_profile', { ...profile, open: false });
  c = await w.ben('community');
  assert.deepEqual(c.people.map(p => p.name), ['Ben']); const plain = { id: null, name: 'Ana', kind: 'person', photo: '' }; assert.deepEqual(c.events[0].host, plain); assert.deepEqual([c.visits[0].who.id, c.visits[0].who.name, c.visits[0].profile], [null, 'Ana', null]); assert.equal(firstOf(profile), 'Ana');
  assert.doesNotMatch(await seen(), /Ana and Alex|Lisbon|"803"/);
  // Reports reach Superadmins only
  await w.ben('report_post', (await w.ben('room_messages', w.welcome))[0].id, null, 'odd');
  for (const who of [w.ben, w.ana]) assert.equal((await who('community')).reports, 0);
  assert.equal((await w.us('community')).reports, 1); const r = (await w.us('community_monitor')).reports[0];
  assert.deepEqual([r.reason, r.text, r.name, r.reporter], ['odd', 'hello', 'Ana and Alex', 'Ben']);
});

test('a hidden photo, or an address that is not ours, never shows', async () => {
  const w = await world(), src = `/photos/people/${id(7)}.jpg`;
  await w.ben('save_profile', { ...NEW, name: 'Ben', photo: src, share: [], open: true }); await w.ben('post_message', w.welcome, 'hi');
  assert.ok(!JSON.stringify([await w.ana('community'), await w.ana('room_messages', w.welcome)]).includes(src));
  await w.ben('save_profile', { ...NEW, name: 'Ben', photo: src, open: true });
  assert.equal((await w.ana('room_messages', w.welcome))[0].who.photo, src);
  for (const bad of ['https://track.example/x.png', '/photos/people/../x.jpg', 'javascript:alert(1)']) await assert.rejects(w.ben('save_profile', { ...NEW, name: 'Ben', photo: bad }), /check constraint/);
});

test('people speak only as themselves, and only with a profile', async () => {
  const w = await world();
  await assert.rejects(w.alex('post_message', w.welcome, 'hi'), /Set up your profile/);
  await w.ana('post_message', w.welcome, '  <b>hi</b>\n'); await w.ana('save_event', null, party());
  const [m] = await w.ben('room_messages', w.welcome), e = (await w.ben('community')).events[0];
  assert.equal(m.body, '<b>hi</b>'); assert.equal(m.who.name, 'Ana and Alex'); assert.equal(m.mine, false); assert.ok(Math.abs(Date.now() - Date.parse(m.at)) < 60000);
  await assert.rejects(w.ben('delete_message', m.id), /Only the person who wrote it/);
  await assert.rejects(w.ben('save_event', e.id, party({ title: 'Mine' })), /Only the host/); await assert.rejects(w.ben('cancel_event', e.id), /Only the host/);
  await w.ana('add_visit', D(1), D(2)); const v = (await w.ana('community')).visits[0].id;
  await assert.rejects(w.ben('share_visit', v, 'owners'), /no longer here/); await assert.rejects(w.ben('remove_visit', v), /no longer here/);
  for (const [f, ...a] of [['clear_report', id(9)], ['hold_profile', id(9), true], ['add_room', 'X'], ['remove_room', w.welcome], ['remove_event', e.id]]) await assert.rejects(w.ben(f, ...a), /Only our team/, f);
  for (const bad of ['', ' \n ', 'x'.repeat(2001)]) await assert.rejects(w.ana('post_message', w.welcome, bad), /2,000 characters/);
  await w.ana('delete_message', m.id); assert.deepEqual(await w.ben('room_messages', w.welcome), []);
});

test('too many posts at once are refused, even after deleting some', async () => {
  const w = await world();
  for (let i = 0; i < 8; i++) await w.ana('post_message', w.welcome, 'm' + i);
  await w.ana('delete_message', (await w.ana('room_messages', w.welcome))[0].id);
  await assert.rejects(w.ana('post_message', w.welcome, 'more'), /a lot at once/);
  await w.ben('post_message', w.welcome, 'fine'); // each person has their own limit
  assert.deepEqual((await w.ben('room_messages', w.welcome)).map(m => m.body), ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'fine']);
});

test('only a co-owner of the same home can join, and only a couple’s profile with a free place', async () => {
  const w = await world(), theirs = (await w.ana('community')).profile.id;
  assert.deepEqual((await w.alex('community')).offers, [{ id: theirs, name: 'Ana and Alex' }]);
  assert.deepEqual((await w.us('community')).offers, []);
  await w.ben('leave_profile'); // now without a profile, but still not a co-owner
  assert.deepEqual((await w.ben('community')).offers, []);
  for (const who of [w.ben, w.us, w.guest, w.faker]) await assert.rejects(who('join_profile', theirs, 'X'), /Only a co-owner/);
  await assert.rejects(w.alex('join_profile', theirs, ' '), /first name/); await w.alex('join_profile', theirs, 'Alex');
  assert.equal((await w.alex('community')).profile.contact, 'secret-phone'); assert.equal((await w.ana('community')).profile.partner.first, 'Alex');
  await w.alex('post_message', w.welcome, 'ours'); assert.equal((await w.ana('room_messages', w.welcome))[0].mine, true);
  await assert.rejects(w.ana('save_profile', { ...NEW, name: 'Ana' }), /Remove them first/);
  await w.ana('leave_profile', true); // takes Alex off
  assert.equal((await w.alex('community')).profile, null); assert.deepEqual((await w.alex('community')).offers, []); // one person's profile is not offered
  await assert.rejects(w.alex('join_profile', theirs, 'Alex'), /Only a co-owner/);
  await w.ana('leave_profile'); // the last one out deletes it all
  assert.equal((await w.db.query('select count(*)::int n from messages')).rows[0].n, 0);
});

test('a couple shares one card, and each is named on what they write', async () => {
  const w = await world(), theirs = (await w.ana('community')).profile.id, say = async () => (await w.ben('room_messages', w.welcome)).map(m => [m.by, m.who.name]);
  await w.ben('post_message', w.welcome, 'one'); await w.ana('post_message', w.welcome, 'two');
  assert.deepEqual(await say(), [['', 'Ben'], ['Ana', 'Ana and Alex']]);
  await assert.rejects(w.ana('save_profile', { ...NEW, kind: 'couple', name: 'Us' }), /first name/);
  await w.alex('join_profile', theirs, 'Alex'); await w.alex('post_message', w.welcome, 'three'); await w.alex('save_event', null, party());
  assert.deepEqual((await say()).slice(1), [['Ana', 'Ana & Alex'], ['Alex', 'Ana & Alex']]);
  let c = await w.ben('community'); assert.deepEqual([c.events[0].by, c.events[0].host.name], ['Alex', 'Ana & Alex']);
  for (const who of [w.ana, w.alex]) { const own = await who('community'); assert.deepEqual(cardOf({ ...own.profile, units: own.homes.map(h => ({ ...h, home: h.id })) }, own.homes, false, false), c.people.find(p => p.id === theirs)); }
  const sent = JSON.stringify([c, await w.ben('room_messages', w.welcome), await w.us('community_feed'), await w.us('community_monitor')]); assert.ok(![ana, alex, ben].some(x => sent.includes(x)), 'no sign-in ids leave the database');
  const mine = (await w.ana('room_messages', w.welcome)).map(m => [m.mine, m.me]); assert.deepEqual(mine, [[false, false], [true, true], [true, false]]);
  assert.deepEqual((await w.us('community_feed')).map(x => [x.by, x.name]), [['Alex', 'Ana & Alex'], ['Alex', 'Ana & Alex'], ['Ana', 'Ana & Alex'], ['', 'Ben']]);
  await w.ben('rsvp', c.events[0].id, 2); await assert.rejects(w.ana('rsvp', c.events[0].id, 1), /hosting/); await w.ana('cancel_event', c.events[0].id);
  await w.ana('delete_message', (await w.ana('room_messages', w.welcome))[2].id); assert.equal((await say()).length, 2);
});

test('when a couple parts, the profile and its posts stay with the other, and the one who left can start again', async () => {
  const w = await world(), theirs = (await w.ana('community')).profile.id; await w.alex('join_profile', theirs, 'Alex'); await w.alex('post_message', w.welcome, 'by Alex');
  await w.alex('leave_profile'); let c = await w.ben('community');
  assert.deepEqual(c.people.map(p => p.name), ['Ana', 'Ben']); const [m] = await w.ben('room_messages', w.welcome); assert.deepEqual([m.by, m.who.name, m.who.kind], ['Alex', 'Ana', 'person']);
  assert.equal((await w.alex('community')).profile, null); await w.alex('save_profile', { ...NEW, name: 'Alex', open: true });
  assert.equal((await w.ben('room_messages', w.welcome))[0].who.id, theirs); assert.deepEqual((await w.ben('community')).people.map(p => p.name), ['Ana', 'Ben', 'Alex']);
  // Taken off the home by its main owner: the same, without either of them pressing anything here
  await w.alex('leave_profile'); await w.ana('save_profile', { ...NEW, kind: 'couple', name: 'Ana and Alex', first: 'Ana', open: true }); await w.alex('join_profile', theirs, 'Alex');
  await w.db.exec(`delete from owners where email = 'alex@x.com'`);
  assert.equal(await w.alex('community'), null); assert.deepEqual((await w.ben('community')).people.map(p => p.name), ['Ana', 'Ben']); assert.equal((await w.ana('community')).profile.partner, null);
});

test('events: people answer for themselves, room is limited, and the host or a Superadmin can change it', async () => {
  const w = await world(); await w.us('save_profile', { ...NEW, name: 'Lia', open: true });
  await w.ana('save_event', null, party({ most: 4 })); let e = (await w.ben('community')).events[0];
  assert.deepEqual([e.starts, e.host.name, e.mine], [D(3) + 'T18:00:00', 'Ana and Alex', false]);
  await w.ben('rsvp', e.id, 3); await assert.rejects(w.us('rsvp', e.id, 2), /not enough room/); await w.us('rsvp', e.id, 1); await w.ben('rsvp', e.id, 2);
  await assert.rejects(w.ana('rsvp', e.id, 1), /hosting/); await assert.rejects(w.ben('rsvp', e.id, 11), /up to 10/); await assert.rejects(w.alex('rsvp', e.id, 1), /Set up your profile/);
  e = (await w.ben('community')).events[0];
  assert.deepEqual([e.count, e.coming, e.going.map(g => g.name).sort(), roomFor(e)], [3, 2, ['Ben', 'Lia'], 3]);
  await assert.rejects(w.ana('save_event', e.id, party({ most: 2 })), /already going/);
  await assert.rejects(w.ana('save_event', e.id, party({ starts: D(-1) + 'T10:00' })), /not passed/);
  await w.us('save_event', e.id, party({ title: 'Supper' })); await w.ben('rsvp', e.id, 0);
  e = (await w.ana('community')).events[0]; assert.deepEqual([e.title, e.count, e.host.name], ['Supper', 1, 'Ana and Alex']);
  await w.ana('cancel_event', e.id); await assert.rejects(w.ben('rsvp', e.id, 1), /no longer on/);
  await w.us('remove_event', e.id); assert.deepEqual((await w.ana('community')).events, []);
});

test('Superadmins can remove posts, pause a profile and manage rooms', async () => {
  const w = await world(); await w.ben('post_message', w.welcome, 'rude');
  const m = (await w.ana('room_messages', w.welcome))[0]; await w.ana('report_post', m.id, null, ''); await w.ana('report_post', m.id, null, 'again');
  const [r, ...rest] = (await w.us('community_monitor')).reports; assert.equal(rest.length, 0);
  await w.us('hold_profile', r.profile, true);
  assert.ok(!(await w.ana('community')).people.some(p => p.name === 'Ben')); assert.equal((await w.us('community_monitor')).members.find(p => p.name === 'Ben').state, 'paused');
  await assert.rejects(w.ben('post_message', w.welcome, 'again'), /paused/); await assert.rejects(w.ben('leave_profile'), /paused/);
  await w.ben('save_profile', { ...NEW, name: 'Ben', open: true, held: false }); assert.ok(!(await w.ana('community')).people.some(p => p.name === 'Ben'));
  await w.us('delete_message', m.id); assert.deepEqual((await w.us('community_monitor')).reports, []);
  await w.us('hold_profile', r.profile, false); await w.ben('post_message', w.welcome, 'sorry');
  await w.us('add_room', 'Boats', 'On the water'); await assert.rejects(w.us('add_room', 'Boats'), /already a room/);
  assert.equal((await w.ana('community')).rooms.at(-1).name, 'Boats');
});

test('Monitor is refused to owners, and shows Superadmins every room without a profile of their own', async () => {
  const w = await world(), rooms = (await w.ana('community')).rooms;
  for (const f of ['community_monitor', 'community_feed']) { for (const who of [w.ana, w.alex, w.guest, w.faker]) await assert.rejects(who(f), /Only our team/); await assert.rejects(w.as('anon', null, `select ${f}()`), /permission denied/); }
  for (const role of ['authenticated', 'service_role']) for (const sql of [`update community_actions set about = ''`, 'delete from community_actions']) await assert.rejects(w.as(role, us, sql), /permission denied/);
  await assert.rejects(w.as('authenticated', us, `select log_action('x', 'y')`), /permission denied/);
  for (const [i, r] of rooms.entries()) await w[i % 2 ? 'ben' : 'ana']('post_message', r.id, `Note 100% ${i}`);
  await w.ana('save_event', null, party({ title: 'Morning sail' }));
  assert.equal((await w.us('community')).profile, null);
  const all = await w.us('community_feed'); assert.deepEqual(all.map(x => x.room_name), ['Events', ...rooms.map(r => r.name).reverse()]);
  const ben = all.find(x => x.name === 'Ben').profile, feed = (room = null, who = null, words = '', events = false, before = null) => w.us('community_feed', room, who, words, events, before).then(l => l.map(x => x.text.split('\n')[0]));
  assert.deepEqual(await feed(rooms[1].id), ['Note 100% 1']); assert.deepEqual(await feed(null, ben), ['Note 100% 3', 'Note 100% 1']); assert.deepEqual(await feed(null, null, ' SAIL '), ['Morning sail']);
  assert.deepEqual(await feed(null, null, '100% 2'), ['Note 100% 2']); assert.deepEqual(await feed(null, null, '%%'), []); assert.deepEqual(await feed(null, null, '', true), ['Morning sail']); assert.deepEqual(await feed(null, null, '', false, all[3].at), ['Note 100% 0']);
  const m = (await w.us('community_monitor')).members; assert.deepEqual(m.map(x => [x.name, x.state, x.posts, x.homes]), [['Ana and Alex', 'public', 3, ['Cabo Private Stays']], ['Ben', 'public', 2, ['Second']]]); assert.ok(m[0].joined && m[0].last);
});

test('Monitor never shows unshared dates or private facts', async () => {
  const w = await world(); await w.ana('add_visit', D(100), D(105)); await w.ana('add_visit', D(50), D(55), 'friends'); await w.ana('post_message', w.welcome, 'hello');
  const { profile } = await w.ana('community'), look = async () => { const m = await w.us('community_monitor'); return [m, JSON.stringify([m, await w.us('community'), await w.us('community_feed')])]; };
  let [, text] = await look(); assert.doesNotMatch(text, /secret-phone|Portuguese|"803"|visits?":\s*[1-9]/); for (const d of [D(100), D(50)]) assert.ok(!text.includes(d));
  await w.ana('save_profile', { ...profile, open: false }); let m; [m, text] = await look();
  assert.deepEqual(m.members.find(x => x.name === 'Ana and Alex'), { id: profile.id, name: 'Ana and Alex', homes: ['Cabo Private Stays'], state: 'private', joined: null, last: null, posts: null });
  assert.doesNotMatch(text, /secret-phone|Portuguese|Lisbon/); for (const d of [D(100), D(50)]) assert.ok(!text.includes(d));
  await w.us('hold_profile', profile.id, true); [m, text] = await look(); // pausing a private profile does not open it
  assert.deepEqual([m.members[0].state, m.members[0].joined], ['paused', null]); assert.doesNotMatch(text, /secret-phone|Portuguese|Lisbon/);
});

test('the log keeps what Superadmins did, not what people delete themselves', async () => {
  const w = await world(), ids = async () => (await w.ana('room_messages', w.welcome)).map(m => m.id), log = async () => (await w.us('community_monitor')).log;
  await w.ben('post_message', w.welcome, 'my own words'); await w.ben('delete_message', (await ids())[0]); await w.ben('save_event', null, party()); await w.ben('cancel_event', (await w.ben('community')).events[0].id);
  await w.us('save_profile', { ...NEW, name: 'Lia', open: true }); await w.us('post_message', w.welcome, 'mine too'); await w.us('delete_message', (await ids())[0]);
  assert.deepEqual(await log(), []);
  await w.ben('post_message', w.welcome, 'rude'); const id = (await w.ben('community')).profile.id;
  await w.us('delete_message', (await ids())[0]); await w.us('hold_profile', id, true); await w.us('hold_profile', id, true); await w.us('hold_profile', id, false);
  await w.us('add_room', 'Boats'); await w.us('remove_room', (await w.us('community')).rooms.at(-1).id); await w.us('remove_event', (await w.us('community')).events[0].id);
  assert.deepEqual((await log()).reverse().map(l => [l.by, l.action, l.about, l.copy]), [['Lia', 'Removed a message', 'Ben in Welcome', 'rude'], ['Lia', 'Paused', 'Ben', ''], ['Lia', 'Showed again', 'Ben', ''], ['Lia', 'Added a room', 'Boats', ''], ['Lia', 'Removed a room', 'Boats', ''], ['Lia', 'Removed an event', 'Ben', 'Dinner\nBeach']]);
  await w.db.exec(`update community_actions set at = now() - interval '91 days' where action = 'Paused'`);
  assert.equal((await log()).length, 5); assert.equal((await w.db.query('select 1 from community_actions')).rows.length, 5); // gone, not only hidden
});

test('losing the last home ends access at once, and takes the profile off the page', async () => {
  const w = await world(); await w.ben('add_visit', D(1), D(4), 'owners'); await w.ben('post_message', w.welcome, 'hi');
  await w.db.exec(`delete from owners where email = 'ben@x.com'`);
  assert.equal(await w.ben('community'), null); assert.equal(await w.ben('room_messages', w.welcome), null);
  await assert.rejects(w.ben('post_message', w.welcome, 'still here'), /for owners here/); await assert.rejects(w.ben('add_visit', D(1), D(2)), /Set up/);
  const c = await w.ana('community'); assert.deepEqual([c.people.map(p => p.name), c.visits], [['Ana and Alex'], []]); assert.equal((await w.ana('room_messages', w.welcome))[0].who, null);
  await w.db.query(`insert into owners values ($1, 'ben@x.com')`, [w.second]); assert.equal((await w.ben('community')).profile.name, 'Ben');
});

test('dates: private unless shared, sensible, and gone once past', async () => {
  const w = await world();
  await w.ana('add_visit', D(1), D(4)); assert.equal((await w.ana('community')).visits[0].shared, false); assert.deepEqual((await w.ben('community')).visits, []);
  await assert.rejects(w.ana('share_visit', (await w.ana('community')).visits[0].id, 'guests'), /check constraint/); await w.ana('share_visit', (await w.ana('community')).visits[0].id, 'owners'); assert.equal((await w.ben('community')).visits.length, 1);
  await assert.rejects(w.ana('add_visit', D(4), D(4)), /after arriving/); await assert.rejects(w.ana('add_visit', D(-9), D(-3)), /in the past/);
  await w.db.query('update visits set arrive = $1, leave = $2', [D(-5), D(-1)]);
  for (const who of [w.ana, w.ben]) assert.deepEqual((await who('community')).visits, []);
  assert.equal((await w.db.query('select count(*)::int n from bookings')).rows[0].n, 0); // never touches a calendar
});

test('profile photos: members only, real JPEGs only, under a name we choose', async t => {
  Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub' });
  const put = [], bucket = { put: async (...a) => { put.push(a); } }, jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const send = (who, body = jpg) => photo(new Request('https://site/x', { method: 'POST', headers: who ? { authorization: `Bearer ${who}` } : {}, body }), bucket);
  t.mock.method(globalThis, 'fetch', async (u, o) => { assert.equal(u, 'https://db/rest/v1/rpc/may_add_photo'); const who = o.headers.authorization; return who === 'Bearer busy' ? Response.json({ code: 'P0001', message: 'Wait' }, { status: 400 }) : who === 'Bearer bad' ? Response.json({ code: 'PGRST301' }, { status: 401 }) : Response.json(who === 'Bearer ana'); });
  for (const [who, body, status] of [['', jpg, 403], ['guest', jpg, 403], ['bad', jpg, 403], ['busy', jpg, 429], ['ana', '<svg>', 400], ['ana', '', 400], ['ana', new Uint8Array(2_000_001).fill(255), 413]]) assert.equal((await send(who, body)).status, status, who);
  assert.equal(put.length, 0);
  const { url } = await (await send('ana')).json();
  assert.match(url, /^\/photos\/people\/[0-9a-f-]{36}\.jpg$/); assert.equal('/photos/' + put[0][0], url);
});

// Friends. Ben is private with a unit at the second home; Ana is public; Us (Lia) is a Superadmin who is nobody's friend.
async function circle() {
  const w = await world(); w.anaId = (await w.ana('community')).profile.id; w.benId = (await w.ben('community')).profile.id;
  w.private = { ...NEW, name: 'Ben Quietman', place: 'Hidden Cove', contact: 'ben-phone', about: 'My note', share: ['place', 'contact', 'about'], homes: [w.second], units: [{ home: w.second, property: 'hacienda', unit: 'PH-7 B' }] };
  await w.ben('save_profile', w.private); await w.us('save_profile', { ...NEW, name: 'Lia', open: true });
  /** Everything a person can read through any function, as one text. */
  w.reads = async (who, team) => { const c = await who('community'), all = [c]; for (const r of c.rooms) all.push(await who('room_messages', r.id)); if (team) all.push(await who('community_monitor'), await who('community_feed')); return JSON.stringify(all); };
  return w;
}
const befriend = async w => { await w.ana('ask_friend', w.benId); await w.ben('answer_friend', w.anaId, true); };

test('a private profile, its unit and friends-only trips reach friends and nobody else, by any function', async () => {
  const w = await circle();
  await w.ben('add_visit', D(40), D(44), 'friends'); await w.ben('add_visit', D(60), D(64)); await w.ben('add_visit', D(80), D(84), 'owners');
  await w.ben('post_message', w.welcome, 'hello all'); await w.ben('save_event', null, party()); await w.ana('save_event', null, party({ title: 'Swim' })); await w.ben('rsvp', (await w.ben('community')).events.find(e => e.title === 'Swim').id, 1);
  const secret = [/Quietman/, /Hidden Cove/, /ben-phone/, /My note/, /PH-7/, new RegExp(D(40)), new RegExp(D(60)), new RegExp(w.benId)];
  await w.ben('report_post', (await w.ben('room_messages', w.welcome))[0].id, null);
  for (const text of [await w.reads(w.ana), await w.reads(w.us)]) for (const x of secret) assert.doesNotMatch(text, x);
  const c = await w.ana('community'); assert.deepEqual(c.visits.map(v => [v.who.name, v.who.id, v.profile, v.to]), [['Ben', null, null, undefined]]);
  assert.deepEqual([c.events.find(e => e.title === 'Dinner').host.name, c.events.find(e => e.title === 'Swim').going.map(g => [g.name, g.id])], ['Ben', [['Ben', null]]]);
  // Monitor adds the name and home, and nothing else
  const m = await w.reads(w.us, true); assert.match(m, /Ben Quietman/); for (const x of secret.slice(1, 7)) assert.doesNotMatch(m, x); assert.doesNotMatch(m, /PH-7|"friends": ?\["/);
  // A friend sees the card, the unit and the friends-only trip, but never the private one
  await befriend(w); const f = await w.ana('community'), card = f.people.find(p => p.id === w.benId), own = await w.ben('community');
  assert.deepEqual(card, cardOf({ ...own.profile, units: own.homes.map(h => ({ ...h, home: h.id })) }, own.homes)); assert.deepEqual(card.units, [{ property: 'hacienda', unit: 'PH-7 B' }]); assert.equal(card.contact, 'ben-phone');
  assert.deepEqual(f.visits.map(v => v.arrive), [D(40), D(80)]); assert.equal((await w.ana('room_messages', w.welcome))[0].who.name, 'Ben Quietman');
  for (const x of secret) assert.doesNotMatch(await w.reads(w.us), x); assert.doesNotMatch(await w.reads(w.us, true), /PH-7|ben-phone/); // not a Superadmin's to see either
  // Ending it hides everything again, whoever ends it
  await w.ana('end_friend', w.benId); for (const x of secret) assert.doesNotMatch(await w.reads(w.ana), x); assert.deepEqual((await w.ben('community')).circle.friends, []);
});

test('the unit number has its own choice, and only its owners and Superadmins read it directly', async () => {
  const w = await circle(), unit = async who => (await who('community')).people.find(p => p.id === w.benId)?.units[0].unit; await befriend(w);
  for (const [unit_to, friend, other] of [['friends', 'PH-7 B', ''], ['owners', 'PH-7 B', 'PH-7 B'], ['nobody', '', '']]) { await w.ben('save_profile', { ...w.private, open: true, unit_to }); assert.deepEqual([await unit(w.ana), await unit(w.us)], [friend, other], unit_to); }
  const rows = who => w.as('authenticated', who, 'select home from home_units').then(r => r.map(x => x.home));
  assert.deepEqual(await rows(ana), [w.first]); assert.deepEqual(await rows(alex), [w.first]); assert.deepEqual(await rows(ben), [w.second]); assert.equal((await rows(us)).length, 2); assert.deepEqual(await rows(guest), []);
  await assert.rejects(w.as('anon', null, 'select * from home_units'), /permission denied/); await assert.rejects(w.as('authenticated', ben, `update home_units set unit = 'x'`), /permission denied/);
  await w.ana('save_profile', { ...NEW, name: 'Ana', units: [{ home: w.second, property: 'one', unit: 'stolen' }] }); assert.equal((await w.ben('community')).homes[0].unit, 'PH-7 B'); // not her home
  // Nothing a guest can call mentions it, and it is not in what guests read
  const guestFns = (await w.db.query(`select p.proname n, p.prosrc src from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`)).rows;
  for (const f of guestFns) assert.doesNotMatch(f.src, /home_units|property_of|friendships/, f.n); assert.doesNotMatch(JSON.stringify((await w.db.query('select data from homes')).rows), /PH-7|803/);
  // A home that already says its property fills it in
  await w.db.query(`update homes set data = jsonb_set(data, '{home,property}', '"hacienda"') where id = $1`, [w.first]); await w.db.exec('delete from home_units'); assert.equal((await w.alex('community')).homes[0].property, 'hacienda');
});

test('finding someone needs the exact unit, shows only a name, and can be switched off', async () => {
  const w = await circle(), look = (who = w.ana, p = 'hacienda', u = 'ph7b') => who('find_unit', p, u);
  assert.deepEqual(await look(), [{ id: w.benId, name: 'Ben Quietman', state: 'none' }]);
  for (const [p, u] of [['one', 'PH-7 B'], ['hacienda', 'PH-7']]) assert.deepEqual(await look(w.ana, p, u), []);
  await w.ana('ask_friend', w.benId); assert.equal((await look())[0].state, 'asked');
  await assert.rejects(look(), /a lot at once/); await w.db.exec(`update community_log set at = now() - interval '2 minutes'`);
  await w.ben('save_profile', { ...w.private, findable: false }); assert.deepEqual(await look(), []); // the same answer as an empty unit
  await assert.rejects(w.us('ask_friend', w.benId), /not available/); await assert.rejects(w.us('ask_friend', id(9)), /not available/);
  await assert.rejects(look(w.alex), /Set up your profile/); await assert.rejects(look(w.guest), /for owners here/); await assert.rejects(look(w.us, 'hacienda', '#'), /both the property and the unit/);
  for (let i = 0; i < 5; i++) { await w.db.exec(`update community_log set at = now() - interval '2 minutes'`); await look(); }
  await w.db.exec(`update community_log set at = now() - interval '2 minutes'`); await assert.rejects(look(), /a lot at once/); // ten in a day
});

test('requests: silent declines, 90 days before another try, and a daily limit', async () => {
  const w = await circle(), waiting = async () => (await w.ben('community')).circle.waiting.map(x => x.name), asked = async () => (await w.ana('community')).circle.asked.map(x => x.name);
  await w.ana('ask_friend', w.benId); assert.deepEqual([await waiting(), await asked()], [['Ana and Alex'], ['Ben Quietman']]);
  await assert.rejects(w.ana('answer_friend', w.benId, true), /no longer here/); await assert.rejects(w.us('answer_friend', w.anaId, true), /no longer here/); // only the one who was asked
  await w.ana('withdraw_friend', w.benId); assert.deepEqual([await waiting(), await asked()], [[], []]);
  await w.ana('ask_friend', w.benId); await w.ben('answer_friend', w.anaId, false);
  assert.deepEqual([await waiting(), await asked()], [[], ['Ben Quietman']]); // still looks unanswered
  await w.ana('withdraw_friend', w.benId); assert.deepEqual(await asked(), []); await w.ana('ask_friend', w.benId); assert.deepEqual([await waiting(), await asked()], [[], ['Ben Quietman']]);
  await w.ana('block_profile', w.benId); await w.ana('unblock_profile', w.benId); await w.ana('ask_friend', w.benId); assert.deepEqual(await waiting(), []); // blocking does not reset it
  await assert.rejects(w.ben('answer_friend', w.anaId, true), /no longer here/);
  await w.db.exec(`update friendships set declined_at = now() - interval '91 days', asked_at = now() - interval '92 days'; delete from community_log`); assert.deepEqual(await asked(), []);
  await w.ana('ask_friend', w.benId); assert.deepEqual(await waiting(), ['Ana and Alex']);
  await w.db.exec('delete from friendships'); await w.ben('ask_friend', w.anaId); await w.ana('ask_friend', w.benId); assert.deepEqual((await w.ana('community')).circle.friends, [w.benId]); // both asked
  await w.db.exec(`delete from community_log; insert into community_log select '${us}', 'friend', now() - interval '2 hours' from generate_series(1, 20)`); await assert.rejects(w.us('ask_friend', w.anaId), /a lot at once/);
});

test('blocking works both ways, and is not announced', async () => {
  for (const [blocker, other] of [['ana', 'ben'], ['ben', 'ana']]) {
    const w = await circle(), ids = { ana: w.anaId, ben: w.benId }; await befriend(w); await w.ben('add_visit', D(3), D(6), 'owners'); await w.ana('add_visit', D(3), D(6), 'owners');
    await w[blocker]('block_profile', ids[other]);
    for (const [me, them] of [['ana', 'ben'], ['ben', 'ana']]) {
      const c = await w[me]('community'); assert.ok(!c.people.some(p => p.id === ids[them])); assert.equal(c.visits.length, 1); assert.deepEqual(c.circle.friends, []);
      await assert.rejects(w[me]('ask_friend', ids[them]), /not available/); assert.deepEqual(await w[me]('find_unit', me === 'ana' ? 'hacienda' : 'one', me === 'ana' ? 'PH-7 B' : '803'), []);
      assert.equal(c.circle.blocked.length, me === blocker ? 1 : 0);
    }
    await w[other]('unblock_profile', ids[blocker]); await assert.rejects(w[other]('ask_friend', ids[blocker]), /not available/); // only the blocker can undo it
    await w[blocker]('unblock_profile', ids[other]); assert.deepEqual((await w[blocker]('community')).circle.friends, []); // friendship does not come back by itself
  }
  const w = await circle(); await w.ana('ask_friend', w.benId); await w.ben('block_profile', w.anaId); assert.deepEqual([(await w.ben('community')).circle.waiting, (await w.ana('community')).circle.asked.length], [[], 1]);
});

test('a couple has one list, either of them can answer, and pausing hides a friend too', async () => {
  const w = await circle(); await w.alex('join_profile', w.anaId, 'Alex'); await w.ben('ask_friend', w.anaId); await w.alex('answer_friend', w.benId, true);
  for (const who of [w.ana, w.alex]) assert.deepEqual((await who('community')).circle.friends, [w.benId]);
  await w.alex('leave_profile'); await w.alex('save_profile', { ...NEW, name: 'Alex' }); assert.doesNotMatch(await w.reads(w.alex), /Quietman/); // friends stay with the profile
  await w.us('hold_profile', w.benId, true); assert.doesNotMatch(await w.reads(w.ana), /Quietman|Hidden Cove/); await assert.rejects(w.ben('ask_friend', w.anaId), /paused/); await assert.rejects(w.ben('find_unit', 'one', '803'), /paused/);
});

test('small helpers', () => {
  assert.deepEqual(initials({ name: 'Sam and Alex', kind: 'couple' }), ['S', 'A']); assert.deepEqual(initials({ name: 'Rosa Lind', kind: 'person' }), ['R']); assert.deepEqual(initials({ name: 'Sandy & Bo', kind: 'couple' }), ['S', 'B']);
  assert.equal(shared({ arrive: '2027-01-01', leave: '2027-01-05' }, { arrive: '2027-01-04', leave: '2027-01-09' }), 2);
  assert.equal(shared({ arrive: '2027-01-01', leave: '2027-01-03' }, { arrive: '2027-01-04', leave: '2027-01-09' }), 0);
});

test('the community opens only once someone owns a second home', async () => {
  const { db, as } = await database({ people, team: [us] }), open = who => as('authenticated', who, 'select community_open() o').then(r => r[0].o);
  const first = (await db.query('select id from homes')).rows[0].id;
  await db.query(`insert into owners values ($1, 'ana@x.com')`, [first]); assert.equal(await open(us), false);
  const second = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h; assert.equal(await open(us), false);
  await db.query(`insert into owners values ($1, 'ben@x.com')`, [second]); assert.equal(await open(us), true); assert.equal(await open(ana), true);
});
