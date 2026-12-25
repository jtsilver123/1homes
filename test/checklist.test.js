import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from '../testing/db.js';
import { dueNow, jobs } from '../lib/checklist.ts';

const stay = (id, checkin, checkout, status = 'confirmed', channel = null) => ({ id, home: 'h', checkin, checkout, status, channel });
const tasks = [{ id: 'a', home: 'h', name: 'Details', anchor: 'checkin', days: -7, sort: 1 }, { id: 'c', home: 'h', name: 'Clean', anchor: 'checkout', days: 0, sort: 2 }, { id: 'z', home: 'elsewhere', name: 'Not ours', anchor: 'checkin', days: 0, sort: 1 }];

test('every sold stay gets the jobs, from any channel; blocks and cancelled stays do not', () => {
  const list = jobs([stay('1', '2027-03-10', '2027-03-15'), stay('2', '2027-03-15', '2027-03-20', 'confirmed', 'airbnb'), stay('3', '2027-04-01', '2027-04-05', 'blocked'), stay('4', '2027-05-01', '2027-05-05', 'cancelled')], tasks, [{ booking: '1', task: 'a' }]);
  assert.deepEqual(list.map(j => [j.booking.id, j.task.id, j.due, j.done, j.nextArrival]), [
    ['1', 'a', '2027-03-03', true, false], ['2', 'a', '2027-03-08', false, false], ['1', 'c', '2027-03-15', false, true], ['2', 'c', '2027-03-20', false, false]]);
  assert.deepEqual(dueNow(list, '2027-03-15').map(j => j.booking.id + j.task.id), ['2a', '1c']);
  // Once the guest has left, getting ready for them is no longer asked for.
  assert.deepEqual(dueNow(list, '2027-03-21').map(j => j.booking.id + j.task.id), ['2c']); // and once the next guest has moved in, tidying up after the last one is over
  assert.deepEqual(dueNow(list, '2027-04-10'), []);
});

test('only owners can see or tick the checklist', async () => {
  const owner = id(1), other = id(2), { db, as } = await database({ people: { a: [owner, 'us@x.com'], b: [other, 'who@x.com'] }, team: [owner] });
  const b = (await db.query(`insert into bookings (home, status, checkin, checkout) values ((select id from homes), 'confirmed', '2027-03-10', '2027-03-15') returning id`)).rows[0].id;
  for (const t of ['tasks', 'task_done']) await assert.rejects(as('anon', '', `select * from ${t}`), /permission denied/);
  assert.equal((await as('authenticated', other, 'select * from tasks')).length, 0);
  const task = (await as('authenticated', owner, 'select id from tasks order by sort')); assert.equal(task.length, 7);
  await assert.rejects(as('authenticated', other, `insert into task_done (booking, task) values ('${b}', '${task[0].id}')`), /row-level security/);
  for (let i = 0; i < 2; i++) await as('authenticated', owner, `insert into task_done (booking, task) values ('${b}', '${task[0].id}') on conflict do nothing`);
  assert.equal((await as('authenticated', owner, 'select * from task_done')).length, 1);
  await as('authenticated', owner, `delete from tasks where id = '${task[0].id}'`);
  assert.equal((await as('authenticated', owner, 'select * from task_done')).length, 0);
});
