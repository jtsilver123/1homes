import test from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../lib/server/tidy.ts';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db', SUPABASE_SERVICE_ROLE_KEY: 'svc', SYNC_KEY: 'k' });
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, photo = (n, days, dir = id(1)) => ({ key: `${dir}/${id(n)}.jpg`, uploaded: new Date(Date.now() - days * 864e5) });

test('only photos unused for a week are deleted, and never on a doubtful list', async t => {
  t.mock.method(console, 'error', () => {});
  let homes = [{ data: { home: { photos: [{ src: `/photos/${id(1)}/${id(10)}.jpg` }] } } }], gone = [], fail = false;
  t.mock.method(globalThis, 'fetch', async u => fail ? new Response('no', { status: 500 }) : Response.json(String(u).includes('/homes') ? homes : [{ photo: `/photos/people/${id(20)}.jpg` }]));
  const pages = [[photo(10, 30), photo(11, 30), photo(12, 2)], [photo(20, 30, 'people'), photo(21, 30, 'people'), { key: 'something-else.jpg', uploaded: new Date(0) }]];
  const bucket = { list: async ({ cursor }) => ({ objects: pages[+(cursor ?? 0)], truncated: !cursor, cursor: cursor ? undefined : '1' }), delete: async k => { gone.push(...k); } };
  const run = (key = 'k') => handler(new Request('https://x', { method: 'POST', headers: { 'x-sync-key': key } }), bucket);
  assert.equal((await run('wrong')).status, 403);
  assert.deepEqual(await (await run()).json(), { deleted: 2 }); assert.deepEqual(gone, [`${id(1)}/${id(11)}.jpg`, `people/${id(21)}.jpg`]);
  gone = []; fail = true; assert.equal((await run()).status, 502);
  fail = false; homes = []; assert.equal((await run()).status, 502); homes = Array(1000).fill({ data: {} }); assert.equal((await run()).status, 502); assert.deepEqual(gone, []);
});
