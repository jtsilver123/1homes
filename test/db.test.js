import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHmac } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import '../public/config.js';
import '../public/pricing.js';
const P = PRICING, D = n => P.add(P.today(), n);

const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/0001_booking.sql', import.meta.url), 'utf8'));
await db.exec(fs.readFileSync(new URL('../supabase/migrations/0002_channels.sql', import.meta.url), 'utf8'));
const owner = '00000000-0000-0000-0000-000000000001', stranger = '00000000-0000-0000-0000-000000000002';
await db.query(`insert into auth.users values ($1), ($2)`, [owner, stranger]);
await db.query(`insert into admins values ($1)`, [owner]);
const as = async (role, uid, sql, args) => {
  await db.exec(`set role ${role}; set app.uid = '${uid ?? ''}'`);
  try { return (await db.query(sql, args)).rows; } finally { await db.exec('reset role'); }
};
const ask = (a, b, email = 'g@x.com') => as('anon', null, `select request_stay($1,$2,4,'Guest',$3) r`, [a, b, email]);

test('page and database agree on every price', async () => {
  for (const tax of [0, 0.195]) {
    await db.query(`update settings set data = data || jsonb_build_object('taxRate', $1::numeric)`, [tax]);
    const S = { ...SITE.demo, taxRate: tax };
    for (let i = 0; i < 530; i += 3) for (const n of [1, 4, 6, 9, 30]) {
      const js = P.quote(S, D(i), D(i + n), 4);
      let sql; try { sql = { total: +(await db.query(`select quote($1,$2,4) q`, [D(i), D(i + n)])).rows[0].q }; } catch (e) { sql = { error: e.message }; }
      assert.equal(sql.error ?? sql.total, js.error ?? js.total, `${D(i)} +${n}`);
    }
  }
  await db.exec(`update settings set data = data || '{"taxRate":0}'`);
});
test('visitors cannot read guests, change settings, or call private functions', async () => {
  await ask(D(100), D(110));
  assert.equal((await as('anon', null, 'select * from bookings')).length, 0);
  assert.equal((await as('authenticated', stranger, 'select * from bookings')).length, 0);
  assert.equal((await as('authenticated', stranger, `update settings set data='{}' returning id`)).length, 0);
  await assert.rejects(as('authenticated', stranger, `insert into admins values ('${stranger}')`));
  await assert.rejects(as('anon', null, `select add_stay('confirmed',$1,$2,2,'a','a@b.co','','')`, [D(200), D(210)]), /permission/);
  await assert.rejects(as('anon', null, `select confirm_payment(gen_random_uuid(),'x',1)`), /permission/);
  assert.equal((await as('authenticated', owner, 'select * from bookings')).length, 1);
});
test('approving a request takes the dates, once', async () => {
  await ask(D(105), D(115), 'two@x.com');
  const [a, b] = await as('authenticated', owner, 'select id from bookings order by checkin');
  await as('authenticated', owner, `update bookings set status='confirmed' where id=$1`, [a.id]);
  await assert.rejects(as('authenticated', owner, `update bookings set status='confirmed' where id=$1`, [b.id]), /no_double_booking/);
  await assert.rejects(ask(D(108), D(114), 'three@x.com'), /just taken/);
  await ask(D(110), D(118), 'four@x.com');
  const [{ s }] = await as('anon', null, 'select get_site() s');
  assert.deepEqual(s.blocks, [{ start: D(100), end: D(110) }]);
});
test('bad requests and floods are refused', async () => {
  await assert.rejects(ask(D(130), D(140), 'nope'), /valid email/);
  await assert.rejects(ask(D(-3), D(8)), /past/);
  for (let i = 0; i < 5; i++) await ask(D(130), D(140));
  await assert.rejects(ask(D(130), D(140)), /Too many/);
});

const envs = { SUPABASE_URL: 'https://db', SUPABASE_SERVICE_ROLE_KEY: 'k', STRIPE_SECRET_KEY: 's', STRIPE_WEBHOOK_SECRET: 'wh', SITE_URL: 'https://site' };
globalThis.Deno = { env: { get: k => envs[k] }, serve() {} };
const load = async n => {
  const { stripTypeScriptTypes } = await import('node:module');
  return (await import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(fs.readFileSync(new URL(`../supabase/functions/${n}/index.ts`, import.meta.url), 'utf8')))));
};
test('pay online: hold, charge the database price, confirm on a signed webhook', async () => {
  const { handler: checkout } = await load('checkout'), { handler: hook } = await load('stripe-webhook');
  let charged;
  globalThis.fetch = async (u, o) => {
    if (u.includes('stripe.com')) { charged = new URLSearchParams(o.body); return Response.json({ id: 'cs_1', url: 'https://pay' }); }
    const fn = u.split('/rpc/')[1], b = JSON.parse(o.body), k = Object.keys(b);
    try {
      const r = await as('service_role', null, `select to_jsonb(${fn}(${k.map((x, i) => `${x} => $${i + 1}`)})) r`, Object.values(b));
      return Response.json(r[0].r);
    } catch (e) { return Response.json({ message: e.message, code: e.code }, { status: 400 }); }
  };
  const go = () => checkout(new Request('https://f', { method: 'POST', body: JSON.stringify({ checkin: D(300), checkout: D(308), guests: 4, name: 'A', email: 'a@b.co' }) }));
  assert.equal((await go()).status, 503);
  await db.exec(`update settings set data = data || '{"instantBook":true,"sample":false}'`);
  const r = (await Promise.all([go(), go()])).map(x => x.status).sort();
  assert.deepEqual(r, [200, 409]);
  assert.equal(+charged.get('line_items[0][price_data][unit_amount]'), P.quote(SITE.demo, D(300), D(308), 4).total * 100);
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
