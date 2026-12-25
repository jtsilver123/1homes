import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { database, id } from '../testing/db.js';
import * as P from '../lib/pricing.ts';
import { NO_REFUND, SAMPLE } from '../lib/site.ts';
const D = n => P.add(P.today(), n);

const owner = id(1), stranger = id(2);
const { db, as } = await database({ people: { a: [owner, 'us@x.com'], b: [stranger, 'who@x.com'] }, team: [owner] });
const home = (await db.query('select id from homes')).rows[0].id;
const ask = (a, b, email = 'g@x.com') => as('service_role', null, `select request_stay($1,$2,$3,4,'Guest',$4) r`, [home, a, b, email]);

test('page and database agree on every price', async () => {
  for (const tax of [0, 0.195]) {
    await db.query(`update homes set data = data || jsonb_build_object('taxRate', $1::numeric)`, [tax]);
    const S = { ...SAMPLE, taxRate: tax };
    for (let i = 0; i < 530; i += 3) for (const n of [1, 4, 6, 9, 30]) {
      const js = P.quote(S, D(i), D(i + n), 4);
      let sql; try { sql = { total: +(await db.query(`select quote($1,$2,$3,4) q`, [home, D(i), D(i + n)])).rows[0].q }; } catch (e) { sql = { error: e.message }; }
      assert.equal(sql.error ?? sql.total, js.error ?? js.total, `${D(i)} +${n}`);
    }
  }
  await db.exec(`update homes set data = data || '{"taxRate":0}'`);
});
test('days of notice hold for everyone but a guest whose dates the owner chose, the same on the page and in the database', async () => {
  await db.exec(`update homes set data = data || '{"notice":3}'`);
  const S = { ...SAMPLE, notice: 3 }, sql = async (i, set) => { try { return +(await db.query('select quote($1,$2,$3,4,null,$4) q', [home, D(i), D(i + 9), set])).rows[0].q; } catch (e) { return e.message; } };
  for (const i of [0, 1, 2, 3, 4]) for (const set of [false, true]) { const js = P.quote(S, D(i), D(i + 9), 4, undefined, set ? {} : undefined); assert.equal(await sql(i, set), js.error ?? js.total, `${i} ${set}`); }
  assert.match(await sql(2, false), /3 days of notice/); await db.exec(`update homes set data = data || '{"notice":1}'`); assert.equal(await sql(0, false), P.quote({ ...SAMPLE, notice: 1 }, D(0), D(9), 4).error);
  await assert.rejects(db.exec(`update homes set data = data || '{"payDays":-1}'`), /whole number of days/);
  await db.exec(`update homes set data = data - 'notice'`);
});
test('the non-refundable rate comes off the nights, the same on the page and in the database', async () => {
  const was = (await db.query('select data from homes')).rows[0].data;
  await db.exec(`update homes set data = data || '{"noRefund":10,"taxRate":0.195}'`);
  const S = { ...SAMPLE, taxRate: 0.195, noRefund: 10 }, sql = async (a, b, off) => +(await db.query('select quote($1,$2,$3,4,null,false,$4) q', [home, a, b, off])).rows[0].q;
  for (let i = 5; i < 520; i += 7) for (const n of [9, 13]) for (const off of [true, false]) { const js = P.quote(S, D(i), D(i + n), 4, undefined, undefined, off); if (js.error === undefined) assert.equal(await sql(D(i), D(i + n), off), js.total, `${i} ${n} ${off}`); }
  assert.equal((await db.query('select no_refund_terms() t')).rows[0].t, NO_REFUND);
  const book = (off, a = 300) => as('service_role', null, `select request_stay($1,$2,$3,4,'Guest','nr@x.com','','',null,$4) r`, [home, D(a), D(a + 9), off]);
  const [{ r }] = await book(true), b = (await db.query('select no_refund, terms, total, guest_key from bookings where id = $1', [r.id])).rows[0]; assert.deepEqual([b.no_refund, b.terms], [true, NO_REFUND]);
  // What they agreed to stays with the stay, whatever the owner changes later.
  await db.exec(`update homes set data = data || '{"noRefund":0,"cancellation":"New terms for later guests, full refund up to a month before."}'`);
  assert.equal((await as('anon', null, 'select guest_stay($1) s', [b.guest_key]))[0].s.cancellation, NO_REFUND);
  await assert.rejects(book(true, 330), /not offered/); await assert.rejects(db.exec(`update homes set data = data || '{"noRefund":80}'`), /0 to 50/);
  await db.query('delete from bookings where id = $1', [r.id]); await db.query('update homes set data = $1', [was]);
});
test('visitors cannot read guests, change settings, or call private functions', async () => {
  await ask(D(100), D(110));
  await assert.rejects(as('anon', null, 'select * from bookings'), /permission denied/);
  assert.equal((await as('authenticated', stranger, 'select * from my_bookings')).length, 0);
  assert.equal((await as('authenticated', stranger, `update homes set data='{}' returning id`)).length, 0);
  await assert.rejects(as('authenticated', stranger, `insert into admins values ('${stranger}')`));
  await assert.rejects(as('anon', null, `select add_stay($1,'confirmed',$2,$3,2,'a','a@b.co','','')`, [home, D(200), D(210)]), /permission/);
  await assert.rejects(as('anon', null, `select confirm_payment(gen_random_uuid(),'x',1)`), /permission/);
  assert.equal((await as('authenticated', owner, 'select * from my_bookings')).length, 1);
});
test('approving a request takes the dates, once', async () => {
  await ask(D(105), D(115), 'two@x.com');
  const [a, b] = await as('authenticated', owner, 'select id from bookings order by checkin');
  await as('authenticated', owner, `update bookings set status='confirmed' where id=$1`, [a.id]);
  await assert.rejects(as('authenticated', owner, `update bookings set status='confirmed' where id=$1`, [b.id]), /no_double_booking/);
  await assert.rejects(ask(D(108), D(114), 'three@x.com'), /just taken/);
  await ask(D(110), D(118), 'four@x.com');
  const [{ s }] = await as('anon', null, 'select get_site($1) s', ['cabo-private-stays']);
  assert.deepEqual(s.blocks, [{ start: D(100), end: D(110) }]);
});
test('bad requests and floods are refused', async () => {
  await assert.rejects(ask(D(130), D(140), 'nope'), /valid email/);
  await assert.rejects(ask(D(-3), D(8)), /has passed/);
  for (let i = 0; i < 5; i++) await ask(D(130 + i), D(140));
  await assert.rejects(ask(D(136), D(143)), /Too many/);
  const n = async () => (await as('service_role', null, 'select 1 from bookings')).length, was = await n();
  await ask(D(130), D(140)); assert.equal(await n(), was); // pressing twice is one request
});

const envs = { NEXT_PUBLIC_SUPABASE_URL: 'https://db', SUPABASE_SERVICE_ROLE_KEY: 'k', STRIPE_SECRET_KEY: 's', STRIPE_WEBHOOK_SECRET: 'wh', SITE_URL: 'https://site' };
Object.assign(process.env, envs);
const load = n => import(`../lib/server/${n}.ts`);
test('pay online: hold, charge the database price, confirm on a signed webhook', async () => {
  const { handler: checkout } = await load('checkout'), { handler: hook } = await load('stripe-webhook');
  let charged;
  globalThis.fetch = async (u, o) => {
    if (u.includes('stripe.com')) { charged = new URLSearchParams(o.body); return Response.json({ id: 'cs_1', url: 'https://pay' }); }
    const fn = u.split('/rpc/')[1], b = JSON.parse(o.body ?? '{}'), k = Object.keys(b);
    try {
      if (!fn) return Response.json(await as('service_role', null, 'select * from homes'));
      const r = await as('service_role', null, `select to_jsonb(${fn}(${k.map((x, i) => `${x} => $${i + 1}`)})) r`, Object.values(b));
      return Response.json(r[0].r);
    } catch (e) { return Response.json({ message: e.message, code: e.code }, { status: 400 }); }
  };
  const go = () => checkout(new Request('https://f', { method: 'POST', body: JSON.stringify({ home, checkin: D(300), checkout: D(308), guests: 4, name: 'A', email: 'a@b.co' }) }));
  assert.equal((await go()).status, 503);
  await db.exec(`update homes set data = data || '{"instantBook":true,"sample":false,"cancellation":"Test terms: write to us."}'`);
  const r = (await Promise.all([go(), go()])).map(x => x.status).sort();
  assert.deepEqual(r, [200, 409]);
  assert.equal(+charged.get('line_items[0][price_data][unit_amount]'), P.quote(SAMPLE, D(300), D(308), 4).total * 100);
  const send = secret => {
    const raw = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_status: 'paid', client_reference_id: charged.get('client_reference_id'), amount_total: 100 } } });
    const t = Math.floor(Date.now() / 1000), v = createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
    return hook(new Request('https://h', { method: 'POST', body: raw, headers: { 'stripe-signature': `t=${t},v1=${v}` } }));
  };
  const st = async () => (await db.query(`select status from bookings where id=$1`, [charged.get('client_reference_id')])).rows[0].status;
  assert.equal((await send('wrong')).status, 400);
  assert.equal(await st(), 'hold');
  assert.equal((await send('wh')).status, 200);
  assert.equal(await st(), 'confirmed');
});

test('channels: import, echo, clash, cancel, and export without its own stays', async () => {
  const { parse } = await load('sync');
  const ev = (uid, a, b, s) => `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART;VALUE=DATE:${D(a).replaceAll('-', '')}\r\nDTEND;VALUE=DATE:${D(b).replaceAll('-', '')}\r\nSUMMARY:${s}\r\nEND:VEVENT\r\n`;
  const cal = (...e) => parse(`BEGIN:VCALENDAR\r\n${e.join('')}END:VCALENDAR`);
  const [air, vrbo] = (await db.query('select * from channels order by sort limit 2')).rows;
  const sync = (c, e) => as('service_role', null, 'select sync_channel($1,$2)', [c.id, JSON.stringify(e)]);
  const got = async c => (await db.query('select uid, status from bookings where channel=$1 order by uid', [c.id])).rows.map(r => r.uid + ':' + r.status).join(' ');
  await sync(air, cal(ev('a', 400, 405, 'Reserved'), ev('b', 100, 110, 'Airbnb (Not available)'), ev('c', 106, 109, 'Reserved')));
  assert.equal(await got(air), 'a:confirmed c:conflict'); // b is an availability block, not a sale; c is a real double booking
  await assert.rejects(ask(D(402), D(408), 'z@x.com'), /just taken/);
  assert.equal(+(await db.query(`select fee_pct from bookings where uid='a'`)).rows[0].fee_pct, 16);
  const out = async c => (await as('service_role', null, 'select export_calendar($1) r', [c.export_key]))[0].r.map(x => x.start);
  assert.equal((await out(vrbo)).length, 1); // off: one block covering everything
  await db.exec('update channels set live = true');
  assert.ok((await out(vrbo)).includes(D(400)));
  assert.ok(!(await out(air)).includes(D(400)));
  await sync(air, cal(ev('a', 401, 406, 'Reserved')));
  assert.equal(await got(air), 'a:confirmed c:cancelled');
  await sync(air, []);
  assert.equal(await got(air), 'a:cancelled c:cancelled');
  assert.throws(() => parse('<html>Sign in</html>'));
  await assert.rejects(as('anon', null, 'select export_key from channels'), /permission/);
  assert.equal((await as('authenticated', stranger, 'select * from channels')).length, 0);
});
