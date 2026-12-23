import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { dueNow, jobs } from '../lib/checklist.ts';

const stay = (id, checkin, checkout, status = 'confirmed', channel = null) => ({ id, checkin, checkout, status, channel });
const tasks = [{ id: 'a', name: 'Details', anchor: 'checkin', days: -7, sort: 1 }, { id: 'c', name: 'Clean', anchor: 'checkout', days: 0, sort: 2 }];

test('every sold stay gets the jobs, from any channel; blocks and cancelled stays do not', () => {
  const list = jobs([stay('1', '2027-03-10', '2027-03-15'), stay('2', '2027-03-15', '2027-03-20', 'confirmed', 'airbnb'), stay('3', '2027-04-01', '2027-04-05', 'blocked'), stay('4', '2027-05-01', '2027-05-05', 'cancelled')], tasks, [{ booking: '1', task: 'a' }]);
  assert.deepEqual(list.map(j => [j.booking.id, j.task.id, j.due, j.done, j.nextArrival]), [
    ['1', 'a', '2027-03-03', true, false], ['2', 'a', '2027-03-08', false, false], ['1', 'c', '2027-03-15', false, true], ['2', 'c', '2027-03-20', false, false]]);
  assert.deepEqual(dueNow(list, '2027-03-15').map(j => j.booking.id + j.task.id), ['2a', '1c']);
  assert.deepEqual(dueNow(list, '2027-04-10'), []);
});

test('only owners can see or tick the checklist', async () => {
  const db = new PGlite(), owner = '00000000-0000-0000-0000-000000000001', other = '00000000-0000-0000-0000-000000000002';
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;`);
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const f of fs.readdirSync(dir).sort()) await db.exec(fs.readFileSync(new URL(f, dir), 'utf8'));
  await db.exec(`insert into auth.users values ('${owner}'), ('${other}'); insert into admins values ('${owner}')`);
  const b = (await db.query(`insert into bookings (status, checkin, checkout) values ('confirmed', '2027-03-10', '2027-03-15') returning id`)).rows[0].id;
  const as = async (role, uid, sql) => { await db.exec(`set role ${role}; set app.uid = '${uid}'`); try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); } };
  for (const t of ['tasks', 'task_done']) await assert.rejects(as('anon', '', `select * from ${t}`), /permission denied/);
  assert.equal((await as('authenticated', other, 'select * from tasks')).length, 0);
  const task = (await as('authenticated', owner, 'select id from tasks order by sort')); assert.equal(task.length, 7);
  await assert.rejects(as('authenticated', other, `insert into task_done (booking, task) values ('${b}', '${task[0].id}')`), /row-level security/);
  for (let i = 0; i < 2; i++) await as('authenticated', owner, `insert into task_done (booking, task) values ('${b}', '${task[0].id}') on conflict do nothing`);
  assert.equal((await as('authenticated', owner, 'select * from task_done')).length, 1);
  await as('authenticated', owner, `delete from tasks where id = '${task[0].id}'`);
  assert.equal((await as('authenticated', owner, 'select * from task_done')).length, 0);
});
