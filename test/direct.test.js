import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { database, id } from '../testing/db.js';
import { bestWeeks, matching, openWeeks, owed, rateAdvice, stayOrRent, toThank } from '../lib/advice.ts';
import { NEW, cardOf, hrefOf, reachOf } from '../phase2/lib/community.ts';
import { add, quote, season, today } from '../lib/pricing.ts';
import { PROPERTIES } from '../lib/properties.ts';
import { SAMPLE } from '../lib/site.ts';
import { handler as pay } from '../lib/server/pay.ts';
import { schedule } from '../lib/server/calendar.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', STRIPE_SECRET_KEY: 'sk', SITE_URL: 'https://site' });
const us = id(1), ana = id(2), ben = id(3), D = n => add(today(), n);
async function world() {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], ben: [ben, 'ben@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', data = data || '{"sample": false, "payOnline": true, "advisorPct": 10}' returning id`)).rows[0].id;
  await db.query(`insert into owners (home, email) values ($1, 'ana@x.com')`, [home]);
  const stay = async (a, b, o = {}) => (await db.query(`insert into bookings (home, status, checkin, checkout, name, email, total, channel, advisor, gift) values ($1, $2, $3, $4, $5, 'g@x.com', $6, $7, $8, $9) returning *`, [home, o.status ?? 'confirmed', D(a), D(b), 'Mia Guest', o.total ?? 1000, o.channel ?? null, o.advisor ?? {}, o.gift ?? {}])).rows[0];
  const page = async k => (await as('anon', null, 'select guest_stay($1) s', [k]))[0].s;
  const get = async i => (await db.query('select * from bookings where id = $1', [i])).rows[0];
  return { db, as, home, stay, page, get, channel: (await db.query(`select id from channels where name = 'Airbnb'`)).rows[0].id };
}
const invite = (w, who, a, b, name = 'Sam') => w.as('authenticated', who, `insert into invites (kind, home, sender, name, checkin, checkout) values ('guest', $1, 'Ana', $4, $2, $3) returning key`, [w.home, D(a), D(b), name]).then(r => r[0].key);
const ask = (w, a, b, key = null) => w.as('service_role', null, `select request_stay($1, $2, $3, 2, 'Sam', 'sam@x.com', '', '', $4) r`, [w.home, D(a), D(b), key]).then(r => r[0].r);

test('dates held for one guest are theirs alone, and free again when the time runs out', async () => {
  const w = await world(), key = await invite(w, ana, 100, 110), other = await invite(w, ana, 100, 110, 'Lee');
  await assert.rejects(w.as('authenticated', ben, 'select hold_for($1, 7)', [key]), /not found/);
  await assert.rejects(w.as('anon', null, 'select hold_for($1, 7)', [key]), /permission denied/);
  await assert.rejects(w.as('authenticated', ana, 'select hold_for($1, 31)', [key]), /30 days/);
  await w.as('authenticated', ana, 'select hold_for($1, 7)', [key]);
  await assert.rejects(w.as('authenticated', ana, 'select hold_for($1, 7)', [other]), /already taken/);
  assert.ok((await w.as('anon', null, 'select open_invite($1) i', [key]))[0].i.held);
  await assert.rejects(ask(w, 100, 110), /just taken/); await assert.rejects(ask(w, 100, 110, other), /just taken/);
  const r = await ask(w, 100, 110, key); await w.as('service_role', null, 'select use_invite($1, $2, null)', [key, r.id]);
  assert.match((await w.as('authenticated', ana, `select assistant_ask($1, 'approve', $2) a`, [w.home, JSON.stringify({ stay: r.id })]))[0].a.says, /^Approve Sam/); // the helper sees that too
  await w.as('authenticated', ana, `update bookings set status = 'confirmed' where id = $1`, [r.id]); // the hold gives way to the guest it was for
  assert.deepEqual((await w.db.query(`select status from bookings where held`)).rows, [{ status: 'expired' }]);

  await w.as('authenticated', ana, `update bookings set status = 'cancelled' where id = $1`, [r.id]);
  await w.as('authenticated', ana, 'select hold_for($1, 7)', [other]);
  await w.db.query(`update bookings set hold_until = now() - interval '1 minute' where held and status = 'hold'`);
  await w.stay(102, 105); // an old hold never blocks a real stay
  const gone = await invite(w, ana, 200, 205); await w.as('authenticated', ana, 'select hold_for($1, 7)', [gone]);
  await w.as('authenticated', ana, 'delete from invites where key = $1', [gone]); await ask(w, 200, 205);
});

test('a stay the owners approved can be paid, once, and a late payment for a cancelled one is flagged', async () => {
  const w = await world(), b = await w.stay(30, 35), wait = await w.stay(50, 55, { status: 'request' }), air = await w.stay(60, 65, { channel: w.channel }), pays = (i, s, n) => w.as('service_role', null, 'select confirm_payment($1, $2, $3) r', [i, s, n]);
  assert.deepEqual([(await w.page(b.guest_key)).payable, (await w.page(wait.guest_key)).payable, (await w.page(air.guest_key)).payable], [true, false, false]);
  await pays(b.id, 'cs_1', 1000); await pays(b.id, 'cs_1', 1000);
  const { paid, card_paid, status } = await w.get(b.id); assert.deepEqual([+paid, +card_paid, status], [1000, 1000, 'confirmed']);
  assert.equal((await w.page(b.guest_key)).payable, false);
  const off = await w.stay(70, 75, { status: 'cancelled' });
  assert.equal((await pays(off.id, 'cs_2', 1000))[0].r, 'conflict');
  await assert.rejects(w.as('authenticated', ana, `update homes set data = data || '{"payOnline": false}' where id = $1`, [w.home]), /our team/);
});

test('the payment route takes the amount from the database, never the browser', async t => {
  const w = await world(), b = await w.stay(30, 35), sent = []; t.mock.method(console, 'error', () => {});
  let page = await w.page(b.guest_key);
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    u = String(u);
    if (u.endsWith('guest_stay')) return Response.json(page);
    if (u.includes('/bookings?')) return Response.json([await w.get(b.id)]);
    if (u.includes('/homes?')) return Response.json((await w.db.query('select * from homes')).rows);
    sent.push([u, o]); return Response.json({ url: 'https://stripe/pay' });
  });
  const go = body => pay(new Request('https://site/x', { method: 'POST', body: JSON.stringify(body) }));
  assert.deepEqual(await (await go({ key: b.guest_key, amount: 1, total: 1 })).json(), { url: 'https://stripe/pay' });
  assert.equal(sent[0][1].body.get('line_items[0][price_data][unit_amount]'), '100000'); assert.equal(sent[0][1].body.get('client_reference_id'), b.id);
  await go({ key: b.guest_key }); assert.equal(sent[0][1].headers['idempotency-key'], sent[1][1].headers['idempotency-key']);
  page = { ...page, payable: false }; assert.equal((await go({ key: b.guest_key })).status, 409); assert.equal((await go({ key: 'x' })).status, 409); assert.equal(sent.length, 2);
});

test('a guest can take back a request, but not an answered one', async () => {
  const w = await world(), b = await w.stay(30, 35, { status: 'request' });
  await w.as('anon', null, 'select guest_withdraw($1)', [b.guest_key]); assert.equal((await w.get(b.id)).status, 'cancelled');
  const c = await w.stay(40, 45); await assert.rejects(w.as('anon', null, 'select guest_withdraw($1)', [c.guest_key]), /already been answered/);
});

test('coming back and passing it on are for direct guests only, never Airbnb’s or an advisor’s', async () => {
  const w = await world(), direct = await w.stay(-10, -5), air = await w.stay(-20, -15, { channel: w.channel }), agent = await w.stay(-30, -25, { advisor: { name: 'Lee', agency: 'Travel' } }), later = await w.stay(20, 25);
  const pass = k => w.as('anon', null, `select pass_on($1, 'Mia', 'Joy') k`, [k]);
  const p = await w.page(direct.guest_key); assert.equal(p.share, true); assert.deepEqual(p.again, { in: D(354), out: D(359) });
  assert.equal(new Date(p.again.in).getUTCDay(), new Date(D(-10)).getUTCDay());
  for (const b of [air, agent, later]) { const q = await w.page(b.guest_key); assert.deepEqual([q.share, q.again], [false, null]); await assert.rejects(pass(b.guest_key), /once you have arrived/); }
  assert.equal((await w.page(agent.guest_key)).name, ''); // the page is passed on by the advisor
  const [{ k }] = await pass(direct.guest_key), i = (await w.as('anon', null, 'select open_invite($1) i', [k]))[0].i;
  assert.deepEqual([i.sender, i.name, i.checkin, i.note], ['Mia', 'Joy', null, '']);
  for (let n = 0; n < 4; n++) await pass(direct.guest_key);
  await assert.rejects(pass(direct.guest_key), /five/);
  await w.stay(355, 357); assert.equal((await w.page(direct.guest_key)).again, null);
  const list = [direct, air, agent, later].map(b => ({ ...b, checkin: b.checkin.toISOString().slice(0, 10), checkout: b.checkout.toISOString().slice(0, 10) }));
  assert.deepEqual(toThank(list, [], today()).map(b => b.id), [direct.id]); assert.deepEqual(toThank(list, [`back:${direct.id}`], today()), []);
});

test('an advisor’s commission is on the nights alone and only our server can record it', async () => {
  const w = await world(); await w.db.query(`update homes set data = data || '{"taxRate": 0.16}'`);
  const S = { ...SAMPLE, taxRate: .16 }, r = await ask(w, 40, 48), call = (role, i = r.id) => w.as(role, null, `select by_advisor($1, ' Lee ', 'Travel')`, [i]);
  await assert.rejects(call('anon'), /permission denied/); await assert.rejects(call('authenticated'), /permission denied/); await call('service_role');
  const b = await w.get(r.id); assert.ok(Math.abs(+b.advisor_fee - quote(S, D(40), D(48), 2).room / 10) < .02); assert.deepEqual(b.advisor, { name: 'Lee', agency: 'Travel' });
  await assert.rejects(w.as('service_role', null, `select by_advisor($1, '', '')`, [r.id]), /name and agency/);
  assert.equal(owed([{ status: 'confirmed', advisor_fee: 5, advisor_paid: null, checkout: D(-1) }, { status: 'confirmed', advisor_fee: 5, advisor_paid: D(0), checkout: D(-1) }, { status: 'confirmed', advisor_fee: 5, checkout: D(1) }], today()).length, 1);
});

test('a gifted stay holds the dates, shows no price and can never carry one', async () => {
  const w = await world(), g = { from: 'Ana', note: 'Happy 40th' };
  const [b] = await w.as('authenticated', ana, `insert into bookings (home, status, checkin, checkout, name, gift) values ($1, 'confirmed', $2, $3, 'Joy', $4) returning id`, [w.home, D(30), D(35), g]);
  const p = await w.page((await w.get(b.id)).guest_key); assert.deepEqual([p.gift, p.total, p.paid, p.payable, p.name], [g, null, null, false, 'Joy']);
  await assert.rejects(ask(w, 31, 36), /just taken/);
  await assert.rejects(w.as('authenticated', ana, 'update bookings set total = 500 where id = $1', [b.id]), /gifts_are_free/);
  await assert.rejects(w.as('authenticated', ben, `insert into bookings (home, status, checkin, checkout, gift) values ($1, 'confirmed', $2, $3, $4)`, [w.home, D(60), D(65), g]), /row-level security/);
});

test('advice put aside belongs to one home', async () => {
  const w = await world(), put = who => w.as('authenticated', who, `insert into hushed values ($1, 'rate:x', $2)`, [w.home, D(30)]);
  await put(ana); await assert.rejects(put(ben), /row-level security/);
  assert.equal((await w.as('authenticated', ana, 'select * from hushed')).length, 1); assert.equal((await w.as('authenticated', ben, 'select * from hushed')).length, 0);
  await assert.rejects(w.as('anon', null, 'select * from hushed'), /permission denied/);
});

test('rate advice comes from this home’s own calendar and changes nothing by itself', () => {
  const S = { ...structuredClone(SAMPLE), seasons: [{ name: 'Christmas', from: '12-20', to: '01-04', rate: 3200, minNights: 7 }, { name: 'High season', from: '01-05', to: '04-30', rate: 1950, minNights: 4 }] }, now = '2027-05-10', before = JSON.stringify(S), all = rateAdvice(S, [], [], now);
  assert.equal(JSON.stringify(S), before); assert.ok(all.length > 0 && all.length <= 3);
  const quiet = all.find(a => a.key === 'rate:Standard'); assert.ok(quiet.to < quiet.from); assert.match(quiet.why, /^Only 0 of 45/);
  const full = rateAdvice(S, [{ status: 'confirmed', checkin: '2027-05-10', checkout: '2027-08-30' }], [], now).find(a => a.key === 'rate:Standard'); assert.ok(full.to > full.from);
  assert.equal(rateAdvice(S, [], ['rate:Standard'], now).some(a => a.key === 'rate:Standard'), false);
  for (const a of all.filter(a => a.when)) assert.equal(season(a.settings, add(a.when[0], 2)).rate, a.to, a.name); // the new rate really applies
  assert.ok(!all.some(a => a.name.startsWith('Christmas'))); // the home’s own Christmas season already covers it
});

test('matching rates leave the owner at least the direct amount', () => {
  const home = { direct_pct: 10 }, { keep, list } = matching(1450, home, [{ name: 'Airbnb', fee: 16 }, { name: 'Vrbo', fee: 12 }, { name: 'Google', fee: 0 }, { name: 'New', fee: null }]);
  assert.equal(keep, 1305); assert.deepEqual(list.map(c => c.name), ['Airbnb', 'Vrbo']);
  for (const c of list) { const left = c.rate * (1 - c.fee / 100); assert.ok(left >= keep && left < keep + 5, c.name); }
});

test('open weeks: free dates only, and gaps too short to book say so', () => {
  const now = '2027-02-01', b = (checkin, checkout, o = {}) => ({ status: 'confirmed', checkin, checkout, ...o });
  const list = openWeeks(SAMPLE, [b('2027-02-01', '2027-02-08'), b('2027-02-15', '2027-03-01'), b('2027-03-03', '2027-04-20', { status: 'request' }), b('2027-04-25', '2027-06-01')], [], now);
  assert.deepEqual(list.map(o => [o.from, o.to, o.nights, o.short]), [['2027-02-08', '2027-02-15', 7, false], ['2027-03-01', '2027-03-03', 2, true], ['2027-04-20', '2027-04-25', 5, false]]);
  assert.equal(list[0].rate, 1950); assert.equal(list[0].why, 'Presidents’ week'); assert.equal(list[2].why, 'whale season');
  // An empty calendar is one stretch at more than one rate, and leaving it open lasts past tomorrow.
  assert.ok(!openWeeks(SAMPLE, [b('2027-02-01', '2027-03-10', { status: 'conflict' })], [], now).some(w => w.from < '2027-03-10' && w.to > '2027-02-01')); // a double booking still fills its nights
  const [whole] = openWeeks(SAMPLE, [], [], '2026-12-22'); assert.deepEqual([whole.key, whole.rate, whole.top], ['open:all', 1950, 3200]);
  assert.equal(openWeeks(SAMPLE, [], ['open:all'], '2026-12-29').length, 0); assert.equal(openWeeks(SAMPLE, [], ['open:all', 'open:to:2027-02-15'], now).length, 0);
  assert.equal(openWeeks(SAMPLE, [b('2027-02-15', '2027-06-01')], ['open:to:2027-02-15'], add(now, 2)).length, 0);
  assert.equal(openWeeks(SAMPLE, [b('2027-02-01', '2027-05-10', { status: 'hold', hold_until: '2020-01-01T00:00:00Z' })], [], now).length, 1);
});

test('socials start private, reach only who they are for, and lead only to the site they name', async () => {
  const w = await world(), save = (who, p) => w.as('authenticated', who, 'select save_profile($1)', [{ ...NEW, ...p }]), club = async who => (await w.as('authenticated', who, 'select community() c'))[0].c;
  await w.as('authenticated', us, `select add_home('Two', 'two')`); await w.db.query(`insert into owners (home, email) select id, 'ben@x.com' from homes where slug = 'two'`);
  const links = [{ kind: 'phone', value: '+1 503 555 0100', to: 'me' }, { kind: 'email', value: 'a@x.com', to: 'friends' }, { kind: 'instagram', value: 'ana', to: 'owners' }];
  await save(ana, { name: 'Ana', open: true, links }); await save(ben, { name: 'Ben' });
  const seen = (await club(ben)).people.find(p => p.name === 'Ana'); assert.deepEqual(seen.links, [{ kind: 'instagram', value: 'ana' }]);
  assert.deepEqual((await club(ana)).profile.links, links);
  assert.deepEqual(cardOf({ ...NEW, links }, [], false, false).links, seen.links); assert.equal(cardOf({ ...NEW, links }, []).links.length, 2);
  for (const bad of [[{ kind: 'x', value: 'a', to: 'me' }], [{ kind: 'phone', value: 'a', to: 'all' }], [links[0], links[0]], {}]) await assert.rejects(save(ana, { name: 'Ana', links: bad }), JSON.stringify(bad));
  assert.equal(reachOf('instagram', 'https://www.instagram.com/ana.b/?hl=en'), 'ana.b'); assert.equal(reachOf('instagram', '@ana'), 'ana'); assert.equal(reachOf('facebook', 'm.facebook.com/ana'), 'ana');
  assert.equal(hrefOf({ kind: 'linkedin', value: reachOf('linkedin', 'linkedin.com/in/ana-b') }), 'https://www.linkedin.com/in/ana-b'); assert.equal(hrefOf({ kind: 'whatsapp', value: '+52 624 555 0100' }), 'https://wa.me/526245550100');
  for (const [k, v] of [['instagram', 'javascript:alert(1)'], ['website', 'javascript:alert(1)'], ['facebook', 'https://evil.com/x'], ['email', 'a@x.com?bcc=b@x.com'], ['phone', 'call me'], ['website', 'https://user:pw@evil.com']]) assert.equal(hrefOf({ kind: k, value: v }), undefined, v);
});

test('every property has its own address and colours, and the switch, pages and looks need nothing else', () => {
  const taken = ['', ...fs.readdirSync(new URL('../app', import.meta.url), { withFileTypes: true }).filter(f => f.isDirectory()).map(f => f.name)];
  assert.equal(new Set(PROPERTIES.map(p => p.id)).size, PROPERTIES.length); assert.equal(new Set(PROPERTIES.map(p => p.path)).size, PROPERTIES.length); assert.equal(PROPERTIES[0].path, '/');
  for (const p of PROPERTIES) { assert.match(p.id, /^[a-z0-9-]{1,30}$/); if (p.path !== '/') { assert.match(p.path, /^\/[a-z0-9-]+$/); assert.ok(!taken.includes(p.path.slice(1)), p.path); } assert.match(p.note, /Not operated by or affiliated/); }
  // Its name or id is written nowhere else in the site's code.
  const files = fs.readdirSync(new URL('..', import.meta.url), { recursive: true }).filter(f => /^(app|components|lib|phase2)\/.*\.(tsx?|css)$/.test(f) && !['lib/properties.ts', 'lib/store/demo.ts', 'phase2/store/community.ts', 'lib/site.ts'].includes(f));
  for (const f of files) assert.doesNotMatch(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /hacienda/i, f);
});

test('an owner’s calendar link says who is there without naming anyone, and ends when they leave', async t => {
  const w = await world(), link = (who, fresh = false) => w.as('authenticated', who, 'select my_schedule_link($1, $2) k', [w.home, fresh]).then(r => r[0].k);
  await assert.rejects(link(ben), /not found/); await assert.rejects(w.as('anon', null, 'select my_schedule_link($1)', [w.home]), /permission denied/);
  await w.stay(5, 9); await w.stay(9, 12, { channel: w.channel }); await w.stay(12, 14, { total: 0, gift: { from: 'Ana', note: 'Secret note' } }); await w.stay(40, 45, { status: 'request' });
  const block = name => (a, b) => w.db.query(`insert into bookings (home, status, checkin, checkout, name) values ($1, 'blocked', $2, $3, $4)`, [w.home, D(a), D(b), name]);
  await block('Owner stay')(20, 25); await block('Paint')(25, 27);
  const key = await link(ana); assert.equal(await link(ana), key); await assert.rejects(w.as('authenticated', ana, 'select export_schedule($1)', [key]), /permission denied/);
  t.mock.method(globalThis, 'fetch', async (u, o) => Response.json((await w.as('service_role', null, 'select export_schedule($1) s', [JSON.parse(o.body).p_key]))[0]?.s ?? null));
  const read = async (k = key) => { const r = await schedule(`${k}.ics`); return [r.status, await r.text()]; }, says = async () => [...(await read())[1].matchAll(/SUMMARY:(.*?) ·/g)].map(m => m[1].replaceAll('\\', ''));
  assert.deepEqual(await says(), ['Guest, booked direct', 'Guest, from Airbnb', 'Guest, your gift', 'You are here', 'Closed']);
  assert.doesNotMatch((await read())[1], /Mia|g@x|1000|Secret|Paint/);
  await w.db.query(`update bookings set status = 'cancelled' where name = 'Paint'`); assert.equal((await says()).length, 4); // a change here shows on the next read
  const next = await link(ana, true); assert.equal((await read())[0], 404); assert.equal((await read(next))[0], 200);
  await w.db.query(`delete from owners where email = 'ana@x.com'`); assert.equal((await read(next))[0], 404); assert.equal((await schedule('nope'))?.status, 404);
});

test('an owner’s own rate comes with their link, for exactly its dates, and only while the link stands', async () => {
  const w = await world(), S = (await w.db.query('select data from homes')).rows[0].data, send = (a, b, rate, who = ana, kind = 'guest') => w.as('authenticated', who, `insert into invites (kind, home, sender, name, checkin, checkout, rate) values ($5, $1, 'Ana', 'Sam', $2, $3, $4) returning key`, [w.home, a === null ? null : D(a), b === null ? null : D(b), rate, kind]).then(r => r[0].key);
  const key = await send(100, 107, 1234.5), priced = (a, b, deal) => quote(S, D(a), D(b), 2, today(), deal).total;
  assert.equal(+(await w.as('anon', null, 'select open_invite($1) i', [key]))[0].i.rate, 1234.5);
  assert.equal(+(await ask(w, 100, 107, key)).total, priced(100, 107, { rate: 1234.5 }));
  for (const [a, b, k] of [[100, 107, null], [101, 108, key]]) { await w.db.query('delete from bookings'); assert.equal(+(await ask(w, a, b, k)).total, priced(a, b)); } // no link, or other dates
  // Dates the owner chose may be shorter than the home's minimum. Nobody else can ask for them.
  await w.db.query('delete from bookings'); // five requests a day for each email
  const short = await send(130, 131, null); assert.equal(+(await ask(w, 130, 131, short)).total, priced(130, 131, {})); await assert.rejects(ask(w, 131, 132), /nights or more/);
  await w.as('authenticated', ana, 'delete from invites where key = $1', [key]); await w.db.query('delete from bookings');
  assert.equal(+(await ask(w, 100, 107, key)).total, priced(100, 107));
  await assert.rejects(send(100, 107, 0)); await assert.rejects(send(null, null, 900)); await assert.rejects(send(100, 107, 900, ana, 'owner')); await assert.rejects(send(100, 107, 900, ben), /row-level security/);
  await assert.rejects(w.as('authenticated', ana, 'update invites set rate = 1'), /permission denied/);
  for (const role of ['anon', 'authenticated']) await assert.rejects(w.as(role, role === 'anon' ? null : ana, 'select quote($1, $2, $3, 2, 1)', [w.home, D(100), D(107)]), /permission denied/);
});

test('stay or rent: owners see what their dates would bring, and a quieter week nearby', () => {
  const S = { ...structuredClone(SAMPLE), baseRate: 1000, seasons: [{ name: 'High', from: '12-15', to: '04-30', rate: 2000, minNights: 3 }] }, b = (checkin, checkout, x) => ({ status: 'confirmed', checkin, checkout, ...x }), now = '2027-01-10';
  const x = stayOrRent(S, 10, [], '2027-04-10', '2027-04-17', now); assert.equal(x.worth, 12600); assert.equal(x.free, true); assert.deepEqual(x.quieter, { from: '2027-05-01', to: '2027-05-08', worth: 6300 });
  assert.equal(stayOrRent(S, 10, [b('2027-05-01', '2027-06-20')], '2027-04-10', '2027-04-17', now).quieter, undefined); // the quieter weeks are taken
  assert.equal(stayOrRent(S, 0, [b('2027-04-17', '2027-04-20')], '2027-04-10', '2027-04-17', now).free, true); assert.equal(stayOrRent(S, 0, [b('2027-04-16', '2027-04-20')], '2027-04-10', '2027-04-17', now).nearest.from, '2027-04-09');
  const w = bestWeeks(S, 0, [b('2027-05-01', '2027-05-09')], now); assert.deepEqual([w.stay.from, w.stay.worth, w.rent.worth], ['2027-05-09', 7000, 14000]);
  assert.equal(bestWeeks({ ...S, seasons: [] }, 0, [], now), null);
});

test('a new season goes above the longer one it falls inside, so its price applies', async () => {
  const { placed, season } = await import('../lib/pricing.ts');
  const S = (name, from, to) => ({ name, from, to, rate: 1, minNights: 1 }), old = [S('Christmas', '12-20', '01-04'), S('High', '12-01', '04-30'), S('Summer', '06-01', '08-31')];
  const all = placed(old, [S('New year', '12-30', '01-02'), S('Easter', '03-20', '04-05'), S('Autumn', '10-01', '10-31')]);
  assert.deepEqual(all.map(s => s.name), ['New year', 'Christmas', 'Easter', 'High', 'Summer', 'Autumn']);
  assert.equal(season({ seasons: all }, '2027-03-25').name, 'Easter'); assert.equal(season({ seasons: all }, '2027-01-01').name, 'New year');
  assert.deepEqual(placed(old, []), old);
});
