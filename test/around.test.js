import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { RULE } from '../lib/rules.ts';
import { foundHere, hidesContact, noContacts, sameGuest, whoseGuest } from '../lib/found.ts';
import { WAYS, problem, read, written } from '../lib/howtopay.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site', RESEND_API_KEY: 're', EMAIL_FROM: 'a@site' });
const { handler: message } = await import('../lib/server/message.ts'), { requested, confirmed } = await import('../lib/server/email.ts');
const us = id(1), ana = id(2), bo = id(3), D = n => add(today(), n);
async function world(data = {}) {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], bo: [bo, 'bo@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', direct_pct = 10, data = data || $1 returning id`, [JSON.stringify({ payOnline: true, contactEmail: 'ana@x.com', ...data })])).rows[0].id;
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']);
  const S = (sql, a) => as('service_role', null, sql, a), A = (sql, a) => as('authenticated', ana, sql, a), U = (sql, a) => as('authenticated', us, sql, a);
  const get = async i => (await db.query('select * from bookings where id = $1', [i])).rows[0], sees = async (i, who = ana) => (await as('authenticated', who, 'select * from my_bookings where id = $1', [i]))[0], page = async k => (await as('anon', null, 'select guest_stay($1) s', [k]))[0].s;
  const ask = async (a, x = {}) => (await S(`select request_stay($1, $2, $3, 2, $4, $5, $6, $7) r`, [home, D(a), D(a + 5), x.name ?? 'Dana Reed', x.email ?? 'dana@guest.com', x.phone ?? '+1 (555) 010-9999', x.message ?? 'Call me on 555 010 9999 or dana@guest.com, from 2027-04-10']))[0].r;
  // Something that happened some days ago.
  const ago = (i, days, x = '') => db.query(`alter table bookings disable trigger user; update bookings set created_at = now() - interval '${days} days'${x} where id = '${i}'; alter table bookings enable trigger user`).catch(() => db.exec(`alter table bookings disable trigger user; update bookings set created_at = now() - interval '${days} days'${x} where id = '${i}'; alter table bookings enable trigger user`));
  const type = async (a, x = {}, who = ana) => (await as('authenticated', who, `insert into bookings (home, status, checkin, checkout, name, email, phone, total, channel) values ($1, 'confirmed', $2, $3, $4, $5, $6, 5000, $7) returning id`, [home, D(a), D(a + 5), x.name ?? 'Dana Reed', x.email ?? '', x.phone ?? '', x.channel ?? null]))[0].id;
  return { db, as, home, S, A, U, get, sees, page, ask, ago, type };
}

test('owners see who a found guest is, and how to reach them only once they have paid', async () => {
  const w = await world(), { id: b, key } = await w.ask(60), hidden = async () => { const x = await w.sees(b); return [x.hidden, x.email, x.phone]; };
  await w.db.query(`update bookings set trip = '{"wishes": "Text 555 010 9999"}' where id = $1`, [b]);
  let x = await w.sees(b); assert.deepEqual([x.name, x.hidden, x.email, x.phone, x.total > 0], ['Dana Reed', true, '', '', true]);
  assert.match(x.message, /number left out.*email left out.*2027-04-10/); assert.doesNotMatch(JSON.stringify(x), /dana@|9999/);
  // No other way round to them.
  for (const c of ['email', 'phone', 'message', 'name', 'trip', 'claim', '*']) await assert.rejects(w.A(`select ${c} from bookings`), /permission denied/, c);
  await assert.rejects(w.A(`update bookings set notes = '' where id = $1 returning email`, [b]), /permission denied/); await assert.rejects(w.as('anon', null, 'select * from my_bookings'), /permission denied/); assert.equal((await w.as('authenticated', bo, 'select * from my_bookings')).length, 0);
  await w.A(`update bookings set email = 'ana@x.com', phone = '1', name = 'Z', message = 'x' where id = $1`, [b]); assert.deepEqual([(await w.get(b)).email, (await w.get(b)).name], ['dana@guest.com', 'Dana Reed']);
  // Saying yes, or typing in that they paid, does not show it. A card payment does.
  await w.A(`update bookings set status = 'confirmed', paid = total where id = $1`, [b]); assert.deepEqual(await hidden(), [true, '', '']);
  assert.equal((await w.sees(b, us)).email, 'dana@guest.com');
  assert.deepEqual([(await w.page(key)).email, (await w.page(key)).write], ['', true]);
  await w.db.query('update bookings set card_paid = 100 where id = $1', [b]); assert.deepEqual(await hidden(), [false, 'dana@guest.com', '+1 (555) 010-9999']); assert.deepEqual([(await w.page(key)).email, (await w.page(key)).write], ['ana@x.com', true]);
});

test('where we take no card, saying yes shows how to reach them; an owner’s own guest is never hidden', async () => {
  const w = await world({ payOnline: false }), { id: b, key } = await w.ask(60); assert.equal((await w.page(key)).found, false); // so the page does not tell them to pay by card assert.equal((await w.sees(b)).hidden, true);
  await w.A(`update bookings set status = 'confirmed' where id = $1`, [b]); assert.equal((await w.sees(b)).email, 'dana@guest.com');
  const own = await w.ask(80, { email: 'own@x.com', name: 'Own Guest', phone: '' }); await w.S('select sent_by_owner($1)', [own.id]); assert.deepEqual([(await w.sees(own.id)).hidden, (await w.sees(own.id)).email], [false, 'own@x.com']);
});

test('a guest we found is remembered for a year, however they are typed in', async () => {
  const w = await world(), f = await w.ask(60), fee = async i => { const b = await w.get(i); return [b.sent, +b.our_pct, b.claim?.why, !!b.claim?.flag]; }; await w.A(`update bookings set status = 'declined' where id = $1`, [f.id]);
  assert.deepEqual(await fee(await w.type(70, { email: ' DANA@guest.com ', name: 'D' })), [false, 10, 'email', false]);
  assert.deepEqual(await fee(await w.type(80, { phone: '555-010-9999', name: 'D' })), [false, 10, 'phone', false]);
  const n = await w.type(90, { name: 'dana  reed' }); assert.deepEqual(await fee(n), [false, 10, 'name', false]);
  assert.deepEqual(await fee(await w.type(100, { name: 'Dana' })), [true, 0, undefined, false]); // one name is too common to go by
  assert.deepEqual(await fee(await w.type(60, { name: 'Someone Else' })), [true, 0, 'dates', true]); // the same nights: only for us to look at
  // Added first, and the name filled in afterwards.
  const late = await w.type(110, { name: '' }); assert.deepEqual(await fee(late), [true, 0, undefined, false]); await w.A(`update bookings set email = 'dana@guest.com' where id = $1`, [late]); assert.deepEqual(await fee(late), [false, 10, 'email', false]);
  // Put under a booking site.
  const channel = (await w.A(`insert into channels (home, name) values ($1, 'Other site') returning id`, [w.home]))[0].id;
  assert.deepEqual(await fee(await w.type(120, { channel })), [true, 0, 'name', true]);
  await assert.rejects(w.A('update bookings set channel = $2 where id = $1', [n, channel]), /Our fee applies/); await assert.rejects(w.A('update bookings set channel = $2 where id = $1', [f.id, channel]), /found the home here/);
  // The owner's own link does not change who found them.
  const link = await w.ask(130); await w.S('select sent_by_owner($1)', [link.id]); assert.deepEqual(await fee(link.id), [false, 10, 'email', false]);
  // An owner cannot clear it or move it into the past. They are told why the fee is there, but never about a guess.
  await w.A(`update bookings set claim = null, claim_ok = now(), sent = true, our_pct = 0, created_at = '2020-01-01' where id = $1`, [n]); assert.deepEqual(await fee(n), [false, 10, 'name', false]); assert.equal((await w.get(n)).claim_ok, null); assert.ok((await w.get(n)).created_at > new Date(Date.now() - 1e6));
  const x = await w.sees(n); assert.deepEqual([x.claim.why, x.claim.of, x.claim.until > D(360)], ['name', undefined, true]); assert.equal((await w.A(`select claim from my_bookings where name = 'Someone Else'`))[0].claim, null);
  // Another home is another story.
  const other = (await w.db.query(`insert into homes (slug, data) select 'other', data from homes limit 1 returning id`)).rows[0].id; await w.S('select add_owner($1, $2, true)', [other, 'bo@x.com']);
  assert.equal((await w.as('authenticated', bo, `insert into bookings (home, status, checkin, checkout, name) values ($1, 'confirmed', $2, $3, 'Dana Reed') returning sent`, [other, D(70), D(75)]))[0].sent, true);
});

test('we settle it either way, and it stays settled', async () => {
  const w = await world(); await w.A(`update bookings set status = 'declined' where id = $1`, [(await w.ask(60)).id]); const b = await w.type(70), settle = (i, ours) => w.U('update bookings set sent = $2, claim_ok = now() where id = $1', [i, !ours]);
  await settle(b, false); let x = await w.get(b); assert.deepEqual([x.sent, +x.our_pct], [true, 0]);
  await w.A(`update bookings set email = 'dana@guest.com' where id = $1`, [b]); assert.deepEqual([(await w.get(b)).sent, +(await w.get(b)).our_pct], [true, 0]);
  const guess = await w.type(60, { name: 'Some One' }); await settle(guess, true); x = await w.get(guess); assert.deepEqual([x.sent, +x.our_pct], [false, 10]);
});

test('someone the owner already knew is theirs, and so is anyone a year after we found them', async () => {
  const w = await world(), known = await w.type(20, { email: 'dana@guest.com' }); await w.ago(known, 30);
  await w.A(`update bookings set status = 'declined' where id = $1`, [(await w.ask(60)).id]); assert.equal((await w.get(await w.type(70, { email: 'dana@guest.com' }))).sent, true);
  const y = await world(), old = await y.ask(60); await y.ago(old.id, 370, ", status = 'confirmed', checkin = current_date - 300, checkout = current_date - 295");
  assert.equal((await y.get(await y.type(70))).sent, true); const again = await y.get((await y.ask(80)).id); assert.deepEqual([again.sent, +again.our_pct], [true, 0]);
  // Just under a year is still ours, and asking without ever staying never makes them the owner's.
  const z = await world(), near = await z.ask(60); await z.ago(near.id, 360, ", status = 'confirmed', checkin = current_date - 300, checkout = current_date - 295"); assert.equal((await z.get(await z.type(70))).sent, false); assert.equal((await z.get((await z.ask(80)).id)).sent, false);
});

test('an advisor’s contact details do not tie their clients together', async () => {
  const w = await world(), a = await w.ask(60, { name: 'First Client', email: 'agent@x.com' }); await w.db.query(`update bookings set advisor = '{"name": "Ag Ent"}' where id = $1`, [a.id]);
  assert.equal((await w.get(await w.type(70, { name: 'Second Client', email: 'agent@x.com' }))).sent, true); assert.equal((await w.get(await w.type(80, { name: 'First Client' }))).sent, false);
});

test('guests write from their page, and a warning comes to us alone', async t => {
  const w = await world(), { id: b, key } = await w.ask(60), mail = []; t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, o = {}) => {
    const u = new URL(url), name = u.pathname.split('/').pop(), body = o.body ? JSON.parse(o.body) : {}, k = Object.keys(body);
    if (u.host === 'api.resend.com') { mail.push(body); return Response.json({}); }
    if (u.pathname.includes('/rpc/')) { const r = await w.S(`select ${name}(${k.map((x, i) => `${x} => $${i + 1}`)}) r`, k.map(x => body[x])).catch(e => e); return r instanceof Error ? Response.json({ code: r.code, message: r.message }, { status: 400 }) : Response.json(r[0]?.r ?? null); }
    const [c, v] = [...u.searchParams].find(([, v]) => v.startsWith('eq.')) ?? []; return Response.json((await w.db.query(`select * from ${name}${c ? ` where ${c}::text = $1` : ''}`, c ? [v.slice(3)] : [])).rows);
  });
  const say = async x => { const r = await message(new Request('https://site/api/message', { method: 'POST', body: JSON.stringify({ key, ...x }) })); return [r.status, (await r.json()).error]; }, all = () => JSON.stringify(mail);
  await requested(b); const own = mail.find(m => [m.to].flat().includes('ana@x.com')); assert.doesNotMatch(JSON.stringify(own), /dana@|9999/); assert.match(own.text, /once they have paid/); assert.doesNotMatch(JSON.stringify(mail.find(m => [m.to].flat().includes('dana@guest.com'))), /ana@x\.com/); mail.length = 0;
  assert.deepEqual(await say({ text: 'Is there a crib? dana@guest.com' }), [200, undefined]); assert.match(all(), /crib/); assert.doesNotMatch(all(), /dana@/); assert.ok(mail.every(m => [m.to].flat().includes('ana@x.com'))); mail.length = 0;
  assert.deepEqual(await say({ text: 'They asked me to wire it to them', team: true }), [200, undefined]); assert.ok(mail.length && mail.every(m => [m.to].flat().join() === 'us@x.com')); mail.length = 0;
  assert.equal((await w.A('select * from letters')).length, 1); assert.equal((await w.U('select * from letters')).length, 2); const said = (await w.page(key)).said; assert.equal(said.length, 1); assert.doesNotMatch(JSON.stringify(said), /wire it/); // an owner can open this page too
  assert.equal((await say({ text: ' ' }))[0] >= 400, true); assert.equal((await say({ key: 'nope', text: 'Hi there' }))[0], 404); for (let i = 0; i < 18; i++) await say({ text: `Note ${i}` }); assert.match((await say({ text: 'One more' }))[1], /tomorrow/); assert.equal((await say({ text: 'I have sent $1,200.50.' }))[0], 200); // a long talk never stops them saying they paid
  await assert.rejects(w.as('anon', null, `select guest_write($1, 'Hi there')`, [key]), /permission denied/);
  // The owner's reply goes the same way.
  await assert.rejects(w.S(`select write_letter($1, 'Call me on +1 555 010 1234')`, [b]), /leave out phone numbers/); await w.S(`select write_letter($1, 'Yes, from 2027-04-10')`, [b]);
  mail.length = 0; await w.db.query(`update bookings set status = 'confirmed' where id = $1`, [b]); await confirmed(b); assert.doesNotMatch(all(), /ana@x\.com|Reply to this email/); assert.match(all(), /never pay for it any other way/);
});

test('owners agree to one rule, in the words the database keeps', async () => {
  const w = await world(); assert.equal((await w.db.query('select owner_rule() r')).rows[0].r, RULE);
  assert.equal((await w.A('select agreed_rule() r'))[0].r, false); await assert.rejects(w.A(`select agree_rule('Something else')`), /just changed/); await w.A('select agree_rule($1)', [RULE]); await w.A('select agree_rule($1)', [RULE]);
  assert.equal((await w.A('select agreed_rule() r'))[0].r, true); assert.equal((await w.as('authenticated', bo, 'select * from owner_rules')).length, 0); assert.equal((await w.A('select words from owner_rules'))[0].words, RULE);
  await assert.rejects(w.A('delete from owner_rules'), /permission denied/); await assert.rejects(w.as('anon', null, 'select agree_rule($1)', [RULE]), /permission denied/); await assert.rejects(w.as('authenticated', bo, 'select send_application()'));
});

test('the preview and the emails follow the same rules as the database', async () => {
  const w = await world(); await w.ask(60); await w.ask(70, { name: 'Lee Ito', email: 'lee@x.com', phone: '' }); await w.type(80); await w.type(90, { name: 'New Person' }); await w.type(100, { name: 'X', email: 'lee@x.com' }); await w.type(110, { name: 'Lee  Ito' });
  await w.db.query(`update bookings set status = 'confirmed' where name = 'Lee Ito'`); await w.type(60, { name: 'Other One' });
  const day = d => new Date(d).toLocaleDateString('en-CA'), all = (await w.db.query(`select to_jsonb(b) j, hides_contact(b) h, found_here(b) f from bookings b`)).rows.map(r => ({ ...r, b: { ...r.j, created_at: new Date(r.j.created_at).toISOString() } }));
  for (const { b, h, f } of all) { assert.equal(hidesContact(b, true, today()), h); assert.equal(foundHere(b), f); if (b.typed) { const c = whoseGuest({ ...b, claim: null, sent: true }, all.map(x => x.b), day(new Date())); assert.deepEqual([c?.why, !!c?.flag], [b.claim?.why, !!b.claim?.flag], b.name); } }
  for (const x of all) for (const y of all) assert.equal((await w.db.query('select same_guest(a, b) r from bookings a, bookings b where a.id = $1 and b.id = $2', [x.b.id, y.b.id])).rows[0].r ?? undefined, sameGuest(x.b, y.b));
  for (const t of ['Call +1 (555) 010-9999', 'a@b.co now', '2027-04-10 to 2027-04-15', 'Room for 12, 2 cribs', 'Flight AA 1234 at 10:30']) assert.equal((await w.db.query('select no_contacts($1) r', [t])).rows[0].r, noContacts(t));
});

test('an owner taps how they are paid, and the guest’s words can be opened again as boxes', async () => {
  const w = await world(), f = { bank: { 'Name on the account': 'Ana  Reyes', Bank: 'Sample Bank', 'Account number': '000: sample', 'Routing or transit number': '000' }, card: { 'Pay here': 'https://pay.example.com/ana' } };
  assert.equal(problem(f), undefined); const text = written(f); assert.match(text, /^Bank transfer or wire\nName on the account: Ana Reyes\n/); assert.equal(written(read(text)), text); assert.deepEqual(Object.keys(read(text)), ['bank', 'card']);
  assert.match(problem({ bank: {} }), /Name on the account/); assert.match(problem({ card: { 'Pay here': 'javascript:alert(1)' } }), /https/); assert.equal(read('Please wire it to us'), undefined); assert.equal(WAYS[0].id, 'bank');
  await w.A('insert into guides (home, pay) values ($1, $2)', [w.home, 'a'.repeat(1200)]); await assert.rejects(w.A('update guides set pay = $2 where home = $1', [w.home, 'a'.repeat(1201)]), /guides_pay_check/);
});
