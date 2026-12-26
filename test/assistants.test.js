import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { handler, about, closed, knock, signIn } from '../lib/server/mcp.ts';
import { handler as assist } from '../lib/server/assist.ts';
import { add, today } from '../lib/pricing.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc', SITE_URL: 'https://site', EMAIL_FROM: 'us@site', RESEND_API_KEY: 'x' });
const us = id(1), ana = id(2), ben = id(3), D = n => add(today(), n), APP = 'app-1';
const people = { us: [us, 'us@x.com'], ana: [ana, 'ana@x.com'], ben: [ben, 'ben@x.com'] };
const tokenOf = (sub, client) => ['e30', Buffer.from(JSON.stringify({ sub, ...(client && { client_id: client }), email: Object.values(people).find(p => p[0] === sub)[1] })).toString('base64url'), 'x'].join('.');

/** Two homes, and one assistant connected by Ana. */
async function world(t, { changes = true, ai } = {}) {
  const { db, as } = await database({ people, team: [us] }), home = (await db.query('select id from homes')).rows[0].id, other = (await as('authenticated', us, `select add_home('Second', 'second') h`))[0].h;
  await db.query(`insert into owners values ($1, 'ana@x.com'), ($2, 'ben@x.com')`, [home, other]);
  await db.query(`update homes set status = 'live', data = data || '{"contactEmail": "hello@x.com"}'`);
  await db.query(`insert into guides (home, entry, wifi) values ($1, 'code 4321', 'secret-wifi')`, [home]);
  /** Runs SQL the way a call with an assistant's own token would, if it skipped our server. */
  const bot = async (sql, args, who = ana, client = APP) => { await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: who, ...(client && { client_id: client }) })]); try { return await as('authenticated', who, sql, args); } finally { await db.exec(`set request.jwt.claims = ''`); } };
  const stay = async (a, b, status = 'confirmed', at = home, x = {}) => (await db.query(`insert into bookings (home, status, checkin, checkout, name, email, phone, message, notes, total, paid, guests) values ($1, $2, $3, $4, $5, 'dana@guest.com', '+1 555 010 9999', $6, 'private note', 1000, $7, 2) returning *`, [at, status, D(a), D(b), x.name ?? 'Dana Reed', x.message ?? 'Hi, mail me at dana@guest.com or +1 (555) 010-9999', x.paid ?? 0])).rows[0];
  await as('authenticated', ana, `insert into assistants (client, name, changes) values ($1, 'Helper', $2)`, [APP, changes]);
  const mail = [];
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, o = {}) => {
    const u = new URL(url), body = o.body ? JSON.parse(o.body) : {}, token = (o.headers?.authorization ?? '').replace('Bearer ', '');
    if (u.host === 'api.anthropic.com') return ai(body);
    if (u.host === 'api.resend.com') { mail.push(body); return Response.json({}); }
    if (u.pathname.endsWith('/rpc/use_ai')) { assert.equal(token, 'svc'); return Response.json((await as('service_role', null, 'select use_ai($1) r', [body.p_home]))[0].r); }
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      const c = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString() || '{}'), k = Object.keys(body);
      if (token.endsWith('.forged')) return Response.json({ code: 'PGRST301' }, { status: 401 });
      try { const fn = u.pathname.split('/').pop(), rows = await bot(`select ${u.pathname.split('/').pop()}(${k.map((x, i) => `${x} => $${i + 1}`)}) r`, k.map(x => typeof body[x] === 'object' ? JSON.stringify(body[x]) : body[x]), c.sub, c.client_id ?? null); return Response.json(fn === 'my_homes' ? rows.map(x => x.r) : rows[0].r); }
      catch (e) { return Response.json({ code: e.code, message: e.message }, { status: 400 }); }
    }
    assert.equal(token, 'svc'); // only to look up the stay we are emailing about
    if (o.method === 'PATCH') { await db.query('update letters set sent_at = $1 where id = $2', [body.sent_at, u.searchParams.get('id').slice(3)]); return Response.json([]); }
    const at = u.searchParams.get('home');
    if (at) return Response.json((await db.query(`select * from ${u.pathname.split('/').pop()} where home = $1`, [at.slice(3)])).rows);
    return Response.json((await db.query(`select * from ${u.pathname.split('/').pop()} where id = $1`, [u.searchParams.get('id').slice(3)])).rows);
  });
  const post = (body, { token = tokenOf(ana, APP), ...headers } = {}) => handler(new Request('https://site/api/mcp', { method: 'POST', headers: { ...(token && { authorization: `Bearer ${token}` }), ...headers }, body: typeof body === 'string' ? body : JSON.stringify({ jsonrpc: '2.0', id: 1, ...body }) }));
  const use = async (name, args = {}, o) => { const r = await (await post({ method: 'tools/call', params: { name, arguments: args } }, o)).json(), text = r.result.content[0].text; return r.result.isError ? { error: text } : JSON.parse(text); };
  const status = async x => (await db.query('select status from bookings where id = $1', [x.id])).rows[0].status;
  return { db, as, bot, home, other, stay, mail, post, use, status };
}

test('an assistant’s token opens nothing but its own four functions', async t => {
  const w = await world(t); await w.stay(3, 6);
  for (const sql of ['select * from homes', 'select * from my_bookings', 'select * from channels', 'select * from owners', 'select * from guides', 'select * from payouts', 'select * from assistants', 'select my_homes()', 'select main_homes()']) assert.equal((await w.bot(sql)).length, 0, sql);
  for (const table of ['homes', 'bookings', 'channels']) assert.equal((await w.bot(`update ${table} set created_at = created_at returning id`).catch(() => [])).length, 0, table);
  assert.equal((await w.bot('select is_admin() a', [], us))[0].a, false);
  await assert.rejects(w.bot(`insert into assistants (client, name, changes) values ('b', 'Other', true)`), /row-level security/);
  assert.equal((await w.bot('update assistants set changes = true returning client')).length, 0);
  // The check that runs before every request
  const gate = path => w.db.query(`select set_config('request.path', $1, false)`, [path]).then(() => w.bot('select only_assistant_tools()'));
  for (const p of ['/bookings', '/rpc/join', '/rpc/community', '/rpc/assistant_check', '']) await assert.rejects(gate(p), /cannot open this/, p);
  for (const p of ['/rpc/assistant_homes', '/rpc/assistant_do']) await gate(p);
  await w.db.query(`select set_config('request.path', '/bookings', false)`); await w.as('authenticated', ana, 'select only_assistant_tools()'); await w.as('anon', null, 'select only_assistant_tools()');
  assert.equal((await w.as('authenticated', ana, 'select * from homes')).length, 1); // the owner herself is not affected
});

test('it reads its owner’s home only, without contact details, notes, codes or links', async t => {
  const w = await world(t); await w.stay(3, 6); await w.stay(4, 7, 'request', w.other, { name: 'Other Guest' });
  await w.db.query(`update channels set import_url = 'https://cal.example/secret.ics' where home = $1`, [w.home]);
  const all = JSON.stringify([await w.use('whats_happening'), await w.use('list_stays'), await w.use('money'), (await w.bot('select assistant_read($1) r', [w.home]))[0].r]);
  assert.match(all, /Dana Reed/);
  assert.doesNotMatch(all, /dana@guest|010.9999|private note|code 4321|secret-wifi|secret\.ics|hello@x|Other Guest|guest_key/);
  assert.match((await w.use('whats_happening', { home: w.other })).error, /Say which home/);
  await assert.rejects(w.bot('select assistant_read($1)', [w.other]), /not found/);
  // A Superadmin's assistant gets homes nobody is listed on, never another owner's
  await w.as('authenticated', us, `insert into assistants (client, name) values ($1, 'Ours')`, [APP]);
  assert.deepEqual((await w.use('list_homes', {}, { token: tokenOf(us, APP) })).homes, []);
  await w.db.query('delete from owners where home = $1', [w.home]);
  assert.deepEqual((await w.use('list_homes', {}, { token: tokenOf(us, APP) })).homes.map(h => h.id), [w.home]);
});

test('a change is described first, made once, and both guest and owner hear', async t => {
  const w = await world(t), b = await w.stay(20, 25, 'request');
  const asked = await w.use('answer_request', { stay: b.id, answer: 'approve' });
  assert.match(asked.says, /^Approve Dana Reed, .*2 guests, \$1,000, and email them\. They will not see how to pay yet: /); assert.equal(await w.status(b), 'request');
  assert.match((await w.use('confirm_change', { code: id(5) })).error, /not found/);
  assert.equal((await w.use('confirm_change', { code: asked.code })).guest, 'The guest has an email.'); assert.equal(await w.status(b), 'confirmed');
  assert.deepEqual(w.mail.map(m => m.to), ['dana@guest.com', 'ana@x.com']); assert.match(w.mail[1].text, /Approve Dana Reed/);
  assert.match((await w.use('confirm_change', { code: asked.code })).error, /already made/); assert.equal(w.mail.length, 2);
  assert.deepEqual((await w.as('authenticated', ana, 'select name, says from assistant_asks')).map(x => x.name), ['Helper']);
  assert.equal((await w.as('authenticated', ben, 'select name from assistant_asks')).length, 0);
});

test('a change that no longer fits is refused', async t => {
  const w = await world(t), b = await w.stay(20, 25, 'request'), yes = await w.use('answer_request', { stay: b.id, answer: 'approve' }), shut = await w.use('close_nights', { from: D(20), to: D(22), owner_staying: true });
  await w.db.query('update bookings set total = 5000 where id = $1', [b.id]);
  assert.match((await w.use('confirm_change', { code: yes.code })).error, /changed since/);
  const again = await w.use('answer_request', { stay: b.id, answer: 'approve' });
  assert.equal((await w.use('confirm_change', { code: shut.code })).done, true);
  assert.match((await w.use('confirm_change', { code: again.code })).error, /only be declined/); assert.equal(await w.status(b), 'request');
  const old = await w.use('answer_request', { stay: b.id, answer: 'decline' });
  await w.db.exec(`update assistant_asks set created_at = now() - interval '20 minutes' where done_at is null`);
  assert.match((await w.use('confirm_change', { code: old.code })).error, /a while ago/);
});

test('closing, opening and ticking work, and only on the owner’s own home', async t => {
  const w = await world(t), b = await w.stay(1, 4), theirs = await w.stay(10, 12, 'request', w.other), make = async (n, a) => w.use('confirm_change', { code: (await w.use(n, a)).code });
  await make('close_nights', { from: D(30), to: D(33), owner_staying: true });
  const shut = (await w.use('list_stays')).stays.find(s => s.reason === 'Owner stay'); assert.equal(shut.arrive, D(30));
  assert.match((await w.use('close_nights', { from: D(32), to: D(35), owner_staying: false })).error, /already taken/);
  await make('open_nights', { stay: shut.id }); assert.equal((await w.use('check_dates', { from: D(30), to: D(33) })).free, true);
  const job = (await w.use('whats_happening')).jobsDue.find(j => j.stay === b.id);
  await make('tick_job', { stay: job.stay, job: job.job, done: true });
  assert.ok(!(await w.use('whats_happening')).jobsDue.some(j => j.stay === b.id && j.job === job.job));
  for (const [n, a] of [['answer_request', { stay: theirs.id, answer: 'approve' }], ['open_nights', { stay: b.id }], ['answer_request', { stay: 'x', answer: 'decline' }], ['close_nights', { from: '2026-02-31', to: D(9), owner_staying: false }], ['close_nights', { from: D(-3), to: D(-1), owner_staying: false }], ['answer_request', { stay: b.id }], ['money', { extra: 1 }]]) assert.ok((await w.use(n, a)).error, n);
});

test('it can change a price, add a stay, mark money as arrived and write to a guest, each in two steps', async t => {
  const w = await world(t), b = await w.stay(40, 45), make = async (n, a) => { const x = await w.use(n, a); assert.ok(x.code, x.error); return [x.says, await w.use('confirm_change', { code: x.code })]; };
  const data = async () => (await w.db.query('select data from homes where id = $1', [w.home])).rows[0].data;
  await w.db.query(`update homes set direct_pct = 0, data = data || '{"baseRate": 1000, "ours": true, "payOnline": false, "seasons": [{"name": "Summer", "from": "06-01", "to": "08-31", "rate": 800, "minNights": 3}]}' where id = $1`, [w.home]);
  assert.match((await make('change_price', { price: 1100 }))[0], /^Change your usual price from \$1,000 to \$1,100 a night\.$/); assert.equal((await data()).baseRate, 1100);
  assert.match((await make('change_price', { season: 'summer', price: 900, shortest_stay: 4 }))[0], /^Change Summer from \$800 to \$900 a night, and the shortest stay to 4 nights or more\.$/); assert.deepEqual((await data()).seasons, [{ name: 'Summer', from: '06-01', to: '08-31', rate: 900, minNights: 4 }]);
  assert.match((await w.use('prices')).seasons[0].name, /Summer/);
  const stale = await w.use('change_price', { price: 1200 }); await w.db.query(`update homes set data = data || '{"baseRate": 1150}' where id = $1`, [w.home]); assert.match((await w.use('confirm_change', { code: stale.code })).error, /changed since/);
  for (const a of [{ price: 5000 }, { price: 100 }, { season: 'Nope', price: 900 }, {}]) assert.ok((await w.use('change_price', a)).error, JSON.stringify(a)); assert.equal((await data()).baseRate, 1150);
  const [says] = await make('add_stay', { from: D(60), to: D(64), booked_on: 'airbnb', total: 5000.5 }); assert.match(says, /booked on Airbnb.*\$5,000\.50\. Nobody is emailed/);
  const added = (await w.db.query('select name, status, total, our_pct from bookings where checkin = $1', [D(60)])).rows[0]; assert.deepEqual([added.name, added.status, +added.total, +added.our_pct], ['Airbnb guest', 'confirmed', 5000.5, 0]);
  assert.match((await w.use('add_stay', { from: D(61), to: D(66), booked_on: 'direct', guest: 'Bo' })).error, /already taken/); assert.match((await w.use('add_stay', { from: D(70), to: D(72), booked_on: 'direct' })).error, /name/); assert.match((await w.use('add_stay', { from: D(70), to: D(72), booked_on: 'Nowhere' })).error, /Airbnb/);
  await w.db.query('update bookings set sent = false, our_pct = 0 where id = $1', [b.id]); w.mail.length = 0;
  assert.match((await w.use('money_arrived', { stay: b.id, amount: 2000 })).error, /still owe \$1,000/);
  assert.match((await make('money_arrived', { stay: b.id, amount: 400 }))[0], /\$600 is then still to come\. They get an email/); assert.match(w.mail[0].text, /\$400\. \$600 is still to pay/);
  await make('money_arrived', { stay: b.id }); assert.equal(+(await w.db.query('select paid from bookings where id = $1', [b.id])).rows[0].paid, 1000); assert.match(w.mail[2].text, /paid in full/); assert.match((await w.use('money_arrived', { stay: b.id })).error, /already paid/);
  w.mail.length = 0; const [said, sent] = await make('write_to_guest', { stay: b.id, words: 'Hi Dana, the crib is ready.' }); assert.match(said, /^Email Dana Reed: “Hi Dana, the crib is ready\.”$/); assert.equal(sent.guest, 'It was sent.'); assert.deepEqual(w.mail.map(m => m.to), ['dana@guest.com', 'ana@x.com']);
  assert.ok((await w.db.query('select sent_at from letters where booking = $1', [b.id])).rows.every(x => x.sent_at));
  // What stays with the owner alone has no tool, and the database refuses it too
  for (const kind of ['cancel', 'pay', 'terms', 'owner', 'bank']) await assert.rejects(w.bot('select assistant_ask($1, $2, $3)', [w.home, kind, JSON.stringify({ stay: b.id })]), /made on the site itself/);
  for (const fn of ['assistant_records', 'assistant_read']) assert.ok((await w.bot(`select ${fn}($1)`, [w.other]).catch(e => e.message)).match?.(/denied|not found/), fn);
});

test('a card payment marks itself, and a hidden guest stays hidden', async t => {
  const w = await world(t); await w.db.query(`update homes set data = data || '{"payOnline": true}' where id = $1`, [w.home]);
  const b = await w.stay(40, 45, 'request'); await w.db.query(`update bookings set sent = false, our_pct = 10, status = 'confirmed' where id = $1`, [b.id]);
  assert.match((await w.use('money_arrived', { stay: b.id })).error, /pays by card/);
  assert.match((await w.use('write_to_guest', { stay: b.id, words: 'Call me on +1 (555) 010-9999' })).error, /Leave out phone/);
});

test('an assistant that may only look cannot change anything, and a disconnected one is shut out', async t => {
  const w = await world(t, { changes: false }), b = await w.stay(20, 25, 'request');
  const names = async () => (await (await w.post({ method: 'tools/list' })).json()).result.tools.map(x => x.name);
  assert.ok(!(await names()).includes('confirm_change'));
  assert.match((await w.use('answer_request', { stay: b.id, answer: 'approve' })).error, /read only/);
  await assert.rejects(w.bot(`select assistant_ask($1, 'approve', $2)`, [w.home, JSON.stringify({ stay: b.id })]), /read only/);
  await w.as('authenticated', ana, 'update assistants set changes = true'); assert.ok((await names()).includes('confirm_change'));
  const { code } = await w.use('answer_request', { stay: b.id, answer: 'approve' });
  await w.as('authenticated', ana, 'update assistants set changes = false'); await assert.rejects(w.bot('select assistant_do($1)', [code]), /read only/);
  await w.as('authenticated', ana, 'delete from assistants');
  assert.equal((await w.post({ method: 'tools/list' })).status, 401);
});

test('the connector asks for sign-in, and speaks both versions of the protocol', async t => {
  const w = await world(t);
  for (const token of ['', tokenOf(ana), tokenOf(ana, 'someone-else'), tokenOf(ana, APP) + '.forged']) {
    const r = await w.post({ method: 'ping' }, { token }); assert.equal(r.status, 401);
    assert.match(r.headers.get('www-authenticate'), /resource_metadata="https:\/\/site\/\.well-known\/oauth-protected-resource\/api\/mcp"/);
  }
  assert.deepEqual((await about(new Request('https://site/x')).json()).authorization_servers, ['https://db/auth/v1']);
  assert.equal(closed().status, 405); assert.equal((await w.post({ method: 'ping' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await w.post('nope')).status, 400); assert.equal((await w.post('[]')).status, 400);
  assert.equal((await w.post({ id: undefined, method: 'notifications/initialized' })).status, 202);
  const hello = async v => (await (await w.post({ method: 'initialize', params: { protocolVersion: v } })).json()).result.protocolVersion;
  assert.equal(await hello('2025-06-18'), '2025-06-18'); assert.equal(await hello('1999-01-01'), '2025-11-25');
  assert.equal((await w.post({ method: 'ping' }, { 'mcp-protocol-version': '1999-01-01' })).status, 400);
  const v = '2026-07-28', now = { params: { _meta: { 'io.modelcontextprotocol/protocolVersion': v } } }, head = m => ({ 'mcp-protocol-version': v, 'mcp-method': m });
  const list = (await (await w.post({ method: 'tools/list', ...now }, head('tools/list'))).json()).result; assert.deepEqual([list.resultType, list.cacheScope], ['complete', 'private']);
  assert.ok((await (await w.post({ method: 'server/discover', ...now }, head('server/discover'))).json()).result.supportedVersions.includes(v));
  assert.equal((await w.post({ method: 'tools/list', ...now }, head('ping'))).status, 400);
  assert.equal((await w.post({ method: 'nothing', ...now }, head('nothing'))).status, 404);
});

test('opening the address without signing in asks for sign-in too, and opens nothing with one', async t => {
  const w = await world(t), get = (token, headers = {}) => knock(new Request('https://site/api/mcp', { headers: { ...(token && { authorization: `Bearer ${token}` }), ...headers } }));
  const same = r => [r.status, r.headers.get('www-authenticate')], asked = same(await w.post({ method: 'ping' }, { token: '' }));
  assert.equal(asked[0], 401); assert.ok(asked[1]);
  for (const token of ['', 'nonsense', 'x.bnVsbA.x', tokenOf(ana)]) assert.deepEqual(same(get(token)), asked);
  const r = get(tokenOf(ana, APP)); assert.deepEqual([r.status, r.headers.get('allow'), await r.text()], [405, 'POST', '']);
  for (const token of ['', tokenOf(ana, APP)]) assert.equal(get(token, { origin: 'https://evil.example' }).status, 403);
  assert.equal(get('', { origin: 'https://site' }).status, 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; t.after(() => { process.env.NEXT_PUBLIC_SUPABASE_URL = url; });
  process.env.NEXT_PUBLIC_SUPABASE_URL = ''; assert.equal(get('').status, 503);
});

test('older assistants find Supabase’s own sign-in details on our address, unchanged', async t => {
  const said = '{ "issuer": "https://db/auth/v1",\n "token_endpoint": "https://db/auth/v1/oauth/token", "new_field": [1] }', asked = [];
  let answer = () => new Response(said);
  t.mock.method(console, 'error', () => {}); t.mock.method(globalThis, 'fetch', async url => { asked.push(url); return answer(); });
  const r = await signIn();
  assert.deepEqual([r.status, r.headers.get('content-type'), r.headers.get('access-control-allow-origin'), await r.text()], [200, 'application/json', '*', said]);
  assert.deepEqual(asked, ['https://db/auth/v1/.well-known/oauth-authorization-server']);
  for (const bad of [() => { throw new Error('secret inside'); }, () => new Response('secret inside', { status: 500 }), () => new Response('{"message":"secret inside"}', { status: 404 }), () => new Response('<p>secret inside'), () => new Response('null')]) {
    answer = bad; const r = await signIn(); assert.equal(r.status, 502); assert.deepEqual(await r.json(), { error: 'Sign-in is not answering. Please try again.' });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; t.after(() => { process.env.NEXT_PUBLIC_SUPABASE_URL = url; });
  asked.length = 0; process.env.NEXT_PUBLIC_SUPABASE_URL = ''; assert.equal((await signIn()).status, 404); assert.equal(asked.length, 0);
});

test('the helper in the admin only suggests, and the owner’s tap makes the change once', async t => {
  process.env.ANTHROPIC_API_KEY = 'key'; t.after(() => { delete process.env.ANTHROPIC_API_KEY; });
  const sent = []; let steps;
  const ai = body => { sent.push(body); const c = steps.shift(); return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'x', usage: {}, stop_sequence: null, stop_reason: c.some(x => x.type === 'tool_use') ? 'tool_use' : 'end_turn', content: c }); };
  const w = await world(t, { ai }), b = await w.stay(20, 25, 'request'), theirs = await w.stay(20, 25, 'request', w.other), call = (name, input) => [{ type: 'tool_use', id: 't' + sent.length, name, input }], words = text => [{ type: 'text', text }];
  const post = async (body, who = ana) => { const r = await assist(new Request('https://site/api/assist', { method: 'POST', headers: { authorization: `Bearer ${tokenOf(who)}` }, body: JSON.stringify({ home: w.home, turns: [{ role: 'user', content: 'Approve Dana' }], ...body }) })); return [r.status, await r.json()]; };
  const last = () => sent.at(-1).messages.at(-1).content[0];

  steps = [call('answer_request', { stay: b.id, answer: 'approve' }), words('Tap below.')];
  const [, said] = await post({}); assert.equal(said.text, 'Tap below.'); assert.match(said.changes[0].says, /^Approve Dana Reed/); assert.equal(await w.status(b), 'request');
  assert.ok(!JSON.stringify(sent).includes(said.changes[0].code)); assert.ok(!sent[0].tools.some(x => x.name === 'confirm_change'));
  // It cannot make the change itself, reach another home, or use a tool it was not given
  for (const c of [call('confirm_change', { code: said.changes[0].code }), call('answer_request', { stay: theirs.id, answer: 'approve' }), call('close_nights', { home: w.other, from: D(40), to: D(42), owner_staying: true })]) { steps = [c, words('Sorry.')]; assert.equal((await post({}))[1].changes, undefined); assert.equal(last().is_error, true); }
  assert.equal(await w.status(b), 'request'); assert.equal(await w.status(theirs), 'request');
  // Nobody else can use the button
  assert.equal((await post({ code: said.changes[0].code }, ben))[0], 403); assert.equal((await post({ home: w.other, code: said.changes[0].code }, ben))[0], 409); assert.equal(await w.status(b), 'request');
  await assert.rejects(w.bot('select assistant_do($1)', [said.changes[0].code]), /not found/); // nor her connected assistant
  assert.equal((await post({ code: said.changes[0].code }))[0], 200); assert.equal(await w.status(b), 'confirmed'); assert.deepEqual(w.mail.map(m => m.to), ['dana@guest.com']);
  assert.equal((await post({ code: said.changes[0].code }))[0], 409);
  // It stops after a few rounds
  steps = Array.from({ length: 20 }, () => call('good_weeks', {})); const n = sent.length; assert.equal((await post({}))[0], 502); assert.ok(sent.length - n <= 7);
});
