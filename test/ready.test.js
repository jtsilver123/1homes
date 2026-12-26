import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { add, today } from '../lib/pricing.ts';
import { AGREEMENT, blanks, filled } from '../lib/agreement.ts';
import { auto } from '../lib/messages.ts';
import { handler as daily } from '../lib/server/daily.ts';
import { close, keep, cardKept } from '../lib/server/deposit.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site', STRIPE_SECRET_KEY: 'sk', RESEND_API_KEY: 're', EMAIL_FROM: 'a@site', SYNC_KEY: 'k' });
const us = id(1), ana = id(2), bo = id(3), D = n => add(today(), n), TEXT = 'We agree. '.repeat(30);
async function world(data = {}) {
  const { db, as } = await database({ people: { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], bo: [bo, 'bo@x.com'] }, team: [us] });
  const home = (await db.query(`update homes set status = 'live', direct_pct = 10, data = data || $1 returning id`, [JSON.stringify({ payOnline: true, contactEmail: 'ana@x.com', ...data })])).rows[0].id;
  const other = (await db.query(`insert into homes (slug, data) select 'other', data from homes limit 1 returning id`)).rows[0].id;
  await as('service_role', null, 'select add_owner($1, $2, true)', [home, 'ana@x.com']); await as('service_role', null, 'select add_owner($1, $2, true)', [other, 'bo@x.com']);
  const S = (sql, a) => as('service_role', null, sql, a), page = async k => (await as('anon', null, 'select guest_stay($1) s', [k]))[0].s;
  const ask = async (a, b, email = 'g@x.com') => { const r = (await S(`select request_stay($1, $2, $3, 2, $5, $4) r`, [home, D(a), D(b), email, email === 'g@x.com' ? 'Sam Guest' : `Guest ${email.split('@')[0]}`]))[0].r; await db.query(`update bookings set status = 'confirmed' where id = $1`, [r.id]); return r; };
  // Dates moved the way time would, without the guard that watches owners move them.
  const move = async (i, a, b) => { await db.exec('alter table bookings disable trigger watch_stay'); await db.query('update bookings set checkin = $2, checkout = $3 where id = $1', [i, D(a), D(b)]); await db.exec('alter table bookings enable trigger watch_stay'); };
  return { db, as, S, home, other, page, ask, move };
}
/** The database and the outside world, as our server sees them. */
function serve(t, w, stripe = () => ({})) {
  const mail = [], charged = [];
  t.mock.method(globalThis, 'fetch', async (url, o = {}) => {
    const u = new URL(url), name = u.pathname.split('/').pop();
    if (u.host === 'api.resend.com') { const m = JSON.parse(o.body); if (serve.down) return Response.json({}, { status: 500 }); mail.push(m); return Response.json({}); }
    if (u.host === 'api.stripe.com') { const f = Object.fromEntries(new URLSearchParams(o.body ?? '')); charged.push([o.method, u.pathname.slice(4), f]); const r = stripe(u.pathname.slice(4), f, o.method); return r.error ? Response.json(r, { status: 402 }) : Response.json(r); }
    const body = o.body ? JSON.parse(o.body) : {}, k = Object.keys(body);
    if (name === 'is_admin') return Response.json(o.headers.authorization === 'Bearer us');
    try {
      if (u.pathname.includes('/rpc/')) { const r = await w.S(`select * from ${name}(${k.map((x, i) => `${x} => $${i + 1}`)})`, k.map(x => body[x])); return Response.json(['take_mails', 'take_nudges', 'cards_done'].includes(name) ? r : name === 'owner_emails' || name === 'team_emails' ? r.map(x => Object.values(x)[0]).flat() : Object.values(r[0] ?? {})[0] ?? null); }
      const [col, v] = [...u.searchParams].find(([, v]) => v.startsWith('eq.')); return Response.json(await w.S(`select * from ${name} where ${col} = $1`, [v.slice(3)]));
    } catch (e) { return Response.json({ code: 'P0001', message: e.message }, { status: 400 }); }
  });
  return { mail, charged };
}
const post = (body, who = 'us') => new Request('https://site/x', { method: 'POST', headers: { authorization: `Bearer ${who}`, 'x-sync-key': 'k' }, body: JSON.stringify(body) });

test('owners are reminded of a request nobody answered and a payment that is late, once each', async t => {
  t.mock.method(console, 'error', () => {});
  const w = await world({ payOnline: false, ours: true, payDays: 7 }), { mail } = serve(t, w), run = () => daily(post({})).then(r => r.json());
  const ask = async (a, email) => (await w.S(`select request_stay($1, $2, $3, 2, 'Sam Guest', $4) r`, [w.home, D(a), D(a + 9), email]))[0].r, one = await ask(40, 'one@x.com'), two = await ask(60, 'two@x.com'), near = await ask(4, 'near@x.com');
  assert.equal((await run()).nudges, 0); // too soon
  const age = (h, id) => w.db.query(`update bookings set created_at = now() - make_interval(hours => $1) where id = $2`, [h, id]);
  await age(20, one.id); assert.equal((await run()).nudges, 1); assert.equal((await run()).nudges, 0);
  await age(70, one.id); assert.equal((await run()).nudges, 1); assert.equal((await run()).nudges, 0);
  assert.match(mail[0].subject, /Sam is waiting/); assert.match(mail[1].text, /last reminder/);
  // The day to pay by is set by the yes, never after the day before arrival, and nobody moves it.
  for (const x of [two, near]) await w.as('authenticated', ana, `update bookings set status = 'confirmed' where id = $1`, [x.id]);
  assert.equal((await w.page(two.key)).pay_by, D(7)); assert.equal((await w.page(near.key)).pay_by, D(3));
  await w.db.query('update bookings set pay_by = $1 where id = $2', [D(-1), two.id]); assert.equal((await w.page(two.key)).pay_by, D(7));
  await w.db.exec('alter table bookings disable trigger set_pay_by'); await w.db.query('update bookings set pay_by = $1 where id = $2', [D(-1), two.id]); await w.db.exec('alter table bookings enable trigger set_pay_by');
  serve.down = true; assert.equal((await run()).nudges, 0); serve.down = false; // one that failed goes on the next try
  assert.equal((await run()).nudges, 1); assert.equal((await run()).nudges, 0); assert.match(mail.at(-1).text, /do not cancel anything/); assert.ok(mail.every(m => String(m.to).includes('ana@x.com')));
  await w.db.query('update bookings set paid = total where id = $1', [near.id]); assert.equal((await w.page(near.key)).pay_by, null);
  await assert.rejects(w.as('authenticated', ana, 'select * from nudged'), /permission/); await assert.rejects(w.as('authenticated', ana, 'select * from take_nudges()'), /permission/);
});

test('emails go by themselves only once turned on, once each, and only to guests who booked here', async t => {
  t.mock.method(console, 'error', () => {});
  const w = await world(), soon = await w.ask(100, 110), last = await w.ask(120, 130, 'l@x.com'), far = await w.ask(140, 150, 'f@x.com'), { mail } = serve(t, w), run = () => daily(post({})).then(r => r.json());
  await w.move(soon.id, 7, 8); await w.move(last.id, -4, 1); await w.move(far.id, 8, 13);
  const put = (who, home, kind, live) => w.as('authenticated', who, 'insert into mails (home, kind, body, live) values ($1, $2, $3, $4) on conflict (home, kind) do update set live = excluded.live', [home, kind, `My ${kind} words`, live]);
  await put(ana, w.home, 'arrival', false); assert.equal((await run()).sent, 0);
  await assert.rejects(put(bo, w.home, 'leaving', true), /row-level security/);
  await put(ana, w.home, 'arrival', true); assert.equal((await run()).sent, 0); // it says their page has the address, so it waits until it does
  await w.as('authenticated', ana, `insert into guides (home, address, entry) values ($1, 'Sample address', 'Code 4321')`, [w.home]); await put(ana, w.home, 'leaving', true);
  serve.down = true; assert.equal((await run()).sent, 0); serve.down = false; // a failure is tried again
  assert.equal((await run()).sent, 2); assert.equal((await run()).sent, 0);
  assert.deepEqual(mail.map(m => m.to).sort(), ['g@x.com', 'l@x.com']); assert.match(mail.find(m => m.to === 'g@x.com').text, /My arrival words[\s\S]*https:\/\/site\/stay\//);
  assert.equal((await daily(new Request('https://site/x', { method: 'POST' }))).status, 403);
  // A stay from a booking site is never written to.
  await w.db.query(`update bookings set channel = (select id from channels where home = $1 limit 1), checkin = $2, checkout = $3 where id = $4`, [w.home, D(3), D(6), far.id]); assert.equal((await run()).sent, 0);
});

test('the email that goes by itself says what is still to do, and never a door code', async t => {
  const w = await world(), a = await w.ask(100, 110), { mail } = serve(t, w); await w.move(a.id, 5, 9);
  await w.as('authenticated', ana, `insert into guides (home, address, entry) values ($1, 'Sample address', 'Code 4321')`, [w.home]); await w.as('authenticated', ana, `insert into mails values ($1, 'arrival', 'Hello', true)`, [w.home]);
  await daily(post({})); assert.match(mail[0].text, /One thing first/); assert.doesNotMatch(mail[0].text, /4321/);
  assert.match(auto('arrival', { name: 'X', checkin: D(1), checkout: D(3), advisor: { name: 'Ana Reyes' } }, 'H', 'B', 'P'), /Hi Ana[\s\S]*Your client’s stay/);
});

test('an unfinished agreement cannot be turned on', async () => {
  const w = await world(), set = a => w.as('authenticated', ana, `update homes set data = data || $2 where id = $1`, [w.home, JSON.stringify({ agreement: a })]);
  assert.ok(blanks(AGREEMENT).length > 3); await set({ text: AGREEMENT, live: false });
  await assert.rejects(set({ text: AGREEMENT, live: true }), /brackets/); await assert.rejects(set({ text: 'Short', live: true }), /Finish/); await assert.rejects(set({ text: 1, live: false }), /could not be saved/);
  await assert.rejects(w.as('authenticated', ana, `update homes set data = data || '{"deposit": 90000}' where id = $1`, [w.home]), /25,000/); await set({ text: TEXT, live: true });
});

test('a guest signs before paying and before they see how to get in', async () => {
  const w = await world({ agreement: { text: TEXT, live: true } }), a = await w.ask(100, 110); await w.move(a.id, 3, 9);
  await w.as('authenticated', ana, `insert into guides (home, entry) values ($1, 'Code 4321')`, [w.home]);
  let p = await w.page(a.key); const b = (await w.db.query('select *, checkin::text, checkout::text, total::float, deposit::float from bookings where id = $1', [a.id])).rows[0], WORDS = filled(b, (await w.db.query('select data from homes where id = $1', [w.home])).rows[0].data);
  assert.deepEqual([p.payable, p.locked, p.agreement.name, p.agreement.who, p.agreement.text], [false, true, '', 'Sam Guest', WORDS]); assert.match(WORDS, /^Your booking\nGuest: Sam Guest\nHome: .+\nDates: \w+ \d+, \d{4} to .+\nGuests: 2\nTotal price: \$[\d,.]+\n\nWe agree/); assert.doesNotMatch(WORDS, /g@x/);
  await w.db.query('update bookings set paid = total where id = $1', [a.id]); assert.equal((await w.page(a.key)).guide.entry, ''); await w.db.query('update bookings set paid = 0 where id = $1', [a.id]);
  const sign = (n, t = WORDS) => w.as('anon', null, 'select sign_stay($1, $2, $3)', [a.key, n, t]);
  await assert.rejects(sign('Sam'), /full name/); await assert.rejects(sign('Sam Guest', 'Other words'), /just changed/); await assert.rejects(sign('Sam Guest', TEXT), /just changed/); await assert.rejects(w.as('anon', null, 'select to_sign(b) from bookings b'), /permission denied/); await sign('Sam Guest'); await assert.rejects(sign('Sam Guest'), /already signed/);
  p = await w.page(a.key); assert.deepEqual([p.payable, p.agreement.name], [true, 'Sam Guest']);
  // Later changes to the wording never touch what was signed, and nobody can edit it.
  await w.as('authenticated', ana, `update homes set data = jsonb_set(data, '{agreement,text}', to_jsonb($2::text)) where id = $1`, [w.home, 'New words. '.repeat(30)]); assert.equal((await w.page(a.key)).agreement.text, WORDS);
  await assert.rejects(w.as('authenticated', ana, `update signed set words = 'x'`), /permission denied/); await assert.rejects(w.as('authenticated', us, 'delete from signed'), /permission denied/); assert.equal((await w.as('authenticated', bo, 'select * from signed')).length, 0);
  await assert.rejects(w.as('anon', null, 'select stay_page($1)', [a.key]), /permission denied/);
});

test('turning on an agreement or a deposit never changes a stay already booked', async () => {
  const w = await world(), a = await w.ask(100, 110); await w.db.query(`update homes set data = data || $1`, [JSON.stringify({ agreement: { text: TEXT, live: true }, deposit: 2000 })]);
  const p = await w.page(a.key); assert.deepEqual([p.agreement, p.deposit, p.payable], [null, null, true]);
  await w.as('authenticated', ana, 'update bookings set needs_sign = true, deposit = 9000 where id = $1', [a.id]); assert.deepEqual((await w.db.query('select needs_sign, deposit::float from bookings where id = $1', [a.id])).rows[0], { needs_sign: false, deposit: 0 });
  assert.equal((await w.page((await w.ask(120, 130)).key)).deposit.amount, 2000);
});

test('a card is kept only for a guest we found, and charged only by us, once, up to what was asked', async t => {
  t.mock.method(console, 'error', () => {});
  const w = await world({ deposit: 2000 }), a = await w.ask(100, 110), own = await w.ask(120, 130, 'o@x.com'); await w.S('select sent_by_owner($1)', [own.id]); let refuse = true;
  const { mail, charged } = serve(t, w, (path, f, m) => path.startsWith('payment_intents/') ? { payment_method: 'pm_1' } : path === 'payment_intents' && m === 'POST' ? refuse ? { error: { message: 'declined' } } : { id: 'pi_9', status: 'succeeded', amount: +f.amount, metadata: {} } : { data: [] });
  assert.equal((await w.page(own.key)).deposit.card, 'owner'); assert.equal((await w.page(a.key)).deposit.card, 'needed');
  for (const x of [a, own]) await keep({ client_reference_id: x.id, customer: 'cus_1', payment_intent: 'pi_1', setup_intent: null });
  assert.equal((await w.db.query('select * from deposits')).rows.length, 1); assert.equal((await w.page(a.key)).deposit.card, 'saved');
  const ask = (who, n, why = 'The lamp in the living room was broken') => w.as('authenticated', who, 'select ask_deposit($1, $2, $3)', [a.id, n, why]);
  await assert.rejects(ask(ana, 100), /once the guest has arrived/); await w.move(a.id, -9, -2);
  await assert.rejects(ask(bo, 100), /not found/); await assert.rejects(ask(ana, 2001), /up to the damage deposit/); await assert.rejects(ask(ana, 100, 'x'), /what was damaged/);
  await ask(ana, 300); await assert.rejects(ask(ana, 300), /already asked/); await assert.rejects(w.as('authenticated', ana, `select customer from deposits`), /permission denied/); await assert.rejects(w.as('authenticated', us, `select close_deposit($1, 1, 'abc', 'pi')`, [a.id]), /permission denied/);
  const go = (amount, who) => close(post({ id: a.id, amount, answer: 'The photos show it' }, who));
  assert.equal((await go(300, 'ana')).status, 403); assert.equal((await go(301)).status, 409);
  assert.match((await (await go(250)).json()).error, /refused, so nothing was charged/); assert.equal((await w.page(a.key)).deposit.taken, null);
  refuse = false; assert.deepEqual(await (await go(250)).json(), { sent: true }); assert.equal((await go(250)).status, 409);
  assert.equal(charged.filter(c => c[1] === 'payment_intents' && c[0] === 'POST' && c[2].amount === '25000').length, 2); assert.equal((await w.page(a.key)).deposit.taken, 250); assert.match(mail.at(-1).text, /\$250 was charged/);
  // Answered, so the card goes at the next daily run.
  await daily(post({})); assert.ok(charged.some(c => c[1] === 'payment_methods/pm_1/detach')); assert.equal((await w.page(a.key)).deposit.card, 'gone');
});

test('a charge that went through but was not recorded is never made twice', async t => {
  const w = await world({ deposit: 500 }), a = await w.ask(100, 110); await w.S(`select save_card($1, 'cus_1', 'pm_1')`, [a.id]); await w.move(a.id, -5, 2); await w.as('authenticated', ana, `select ask_deposit($1, 400, 'A broken window in the bedroom')`, [a.id]);
  const { charged } = serve(t, w, path => path === 'payment_intents' ? { data: [{ id: 'pi_7', status: 'succeeded', amount: 40000, metadata: { deposit: a.id } }] } : {});
  await close(post({ id: a.id, amount: 400, answer: 'Clear from the photos' })); assert.ok(!charged.some(c => c[0] === 'POST' && c[1] === 'payment_intents')); assert.equal((await w.db.query('select payment from deposits')).rows[0].payment, 'pi_7');
});

test('a card nobody needs is forgotten two weeks after the stay', async () => {
  const w = await world({ deposit: 500 }), a = await w.ask(100, 110); await w.S(`select save_card($1, 'cus_1', 'pm_1')`, [a.id]); const due = async () => (await w.S('select * from cards_done()')).length;
  await w.move(a.id, -20, -14); assert.equal(await due(), 0); await w.move(a.id, -20, -15); assert.equal(await due(), 1); await assert.rejects(w.as('authenticated', ana, `select ask_deposit($1, 40, 'A broken window')`, [a.id]), /14 days/);
  await w.move(a.id, 20, 25); await w.db.query(`update bookings set status = 'cancelled'`); assert.equal(await due(), 1);
  assert.deepEqual(cardKept(0), {});
});

test('what a guest agreed to stays as it was, and a moved stay is still paid before arrival', async () => {
  const w = await world({ payOnline: false, ours: true, payDays: 7 }), a = (await w.S(`select request_stay($1, $2, $3, 2, 'Sam Guest', 's@x.com') r`, [w.home, D(40), D(49)]))[0].r;
  const row = async () => (await w.S('select terms, no_refund, withdrawn, guest_key, pay_by from bookings where id = $1', [a.id]))[0], was = await row();
  await w.as('authenticated', ana, `update bookings set terms = 'Nothing back', no_refund = true, withdrawn = true, guest_key = gen_random_uuid(), notes = 'Mine' where id = $1`, [a.id]);
  assert.deepEqual(await row(), was); assert.equal((await w.S('select notes from bookings where id = $1', [a.id]))[0].notes, 'Mine');
  assert.equal((await w.as('authenticated', ana, 'select terms from my_bookings where id = $1', [a.id]))[0].terms, was.terms); assert.ok(was.terms);
  await w.as('authenticated', ana, `update bookings set status = 'confirmed' where id = $1`, [a.id]); assert.equal((await w.page(a.key)).pay_by, D(7));
  await w.as('authenticated', ana, 'update bookings set checkin = $1, checkout = $2 where id = $3', [D(5), D(14), a.id]); assert.equal((await w.page(a.key)).pay_by, D(4));
  // Requests already reminded about never hold up a new one.
  await w.db.query(`insert into bookings (home, status, checkin, checkout, name, email, total, created_at) select $1, 'request', $2::date + i * 10, $2::date + i * 10 + 5, 'Old', 'o' || i || '@x.com', 100, now() - interval '5 days' from generate_series(1, 12) i`, [w.home, D(60)]);
  let n = 0; for (let i = 0; i < 4; i++) { const got = (await w.S('select * from take_nudges()')).length; assert.ok(got <= 5); n += got; } assert.equal(n, 12);
  // The building is looked at once in that time, whatever came of it.
  const look = async h => (await w.S('select may_look($1, $2) r', [w.home, h]))[0].r; assert.deepEqual([await look(156), await look(156), await look(1)], [true, false, false]);
  await assert.rejects(w.as('authenticated', ana, 'select may_look($1, 1)', [w.home]), /permission/);
});
