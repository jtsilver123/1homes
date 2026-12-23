import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { WHEN, byStay, dueNow, jobs, whenKey, whenLabel, type Job } from '@/lib/checklist';
import { fmt } from '@/lib/format';
import { add, today } from '@/lib/pricing';
import { store } from '@/lib/store';
import type { Booking, Task } from '@/lib/types';
import { Badge, Empty, More, Sure, dates, sourceOf, type ViewProps } from './shared';

type Tick = Pick<ViewProps, 'act' | 'channels'>;

export function Checklist({ home, bookings, channels, tasks, done, act, edit }: ViewProps) {
  const now = today(), all = jobs(bookings, tasks, done), late = dueNow(all, now);
  const soon = all.filter(j => j.due > now && j.due <= add(now, 14)), ticked = all.filter(j => j.done && j.due <= now && j.booking.checkout >= add(now, -14));
  const [helped, setHelped] = useState(false); // whose job it is only matters once someone helps
  useEffect(() => { store.helpers(home.id).then(l => setHelped(l.length > 0), () => {}); }, [home.id, tasks]);
  const group = (title: string, list: Job[], empty?: string) => (list.length > 0 || empty) && <><h2>{title}</h2>
    {list.length ? <Stays {...{ list, now, act, channels, edit }} /> : <Empty>{empty}</Empty>}</>;
  const addTask = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, d = new FormData(f), [anchor, days] = String(d.get('when')).split(':');
    if (await act(() => store.addTask({ home: home.id, name: String(d.get('name')).trim(), anchor: anchor as Task['anchor'], days: +days, sort: Math.max(0, ...tasks.map(t => t.sort)) + 1 }), 'Added to every stay')) f.reset();
  };
  return <>
    {group('To do now', late, 'Nothing is due. Jobs appear here on the day they are needed.')}
    {soon.length > 0 && <More title="Next two weeks" hint={`${soon.length} ${soon.length === 1 ? 'job' : 'jobs'} coming up`}><Stays list={soon} {...{ now, act, channels, edit }} /></More>}
    {ticked.length > 0 && <details style={{ marginTop: 20 }}><summary>Done lately ({ticked.length})</summary><Stays list={ticked} {...{ now, act, channels, edit }} /></details>}
    <More title="Change the list" hint="Add or remove a job for every stay">
    <p className="lead">Each confirmed stay gets this list, whether it was booked here, on Airbnb or anywhere else. If the dates change, the due days move with them.</p>
    <div>
      {tasks.map(t => <div className="job" key={t.id}><span>{t.name}<br /><span className="small">{whenLabel(t)}</span>{helped && <label className="sw"><input type="checkbox" checked={!!t.helper} onChange={() => act(() => store.taskFor(t.id, !t.helper), t.helper ? 'This is your job now' : 'Your helper sees this job now')} /><span>My helper does this<span className="vh">: {t.name}</span></span></label>}</span>
        <Sure label="Remove" say={`Remove ${t.name}`} yes="Remove from every stay" go={() => act(() => store.removeTask(t.id), 'Removed')} /></div>)}
      <form className="f end" onSubmit={addTask}>
        <label>New job<input name="name" required maxLength={120} pattern=".*\S.*" placeholder="Water the plants" /></label>
        <label>When<select name="when" defaultValue={whenKey({ anchor: 'checkout', days: 0 })}>{Object.entries(WHEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <button>Add job</button>
      </form>
    </div></More>
  </>;
}

/** Jobs under the stay they are for, so a guest is named once. */
export function Stays({ list, now, act, channels, edit }: { list: Job[]; now: string } & Tick & Pick<ViewProps, 'edit'>) {
  return byStay(list).map(l => { const b = l[0].booking; return <section className="todo by" key={b.id}>
    <button className="link who" onClick={() => edit(b)}><Badge name={sourceOf(b, channels)} /> <span><b>{b.name || 'Guest'}</b>, {dates(b)}</span></button>
    {l.map(j => <div className={`job ${j.done ? 'done' : ''}`} key={j.task.id}><Check j={j} act={act}>{j.task.name}{j.nextArrival && <span className="small"> The next guest arrives the same day.</span>}</Check><span className="small">{j.due === now ? 'Today' : fmt(j.due, { weekday: 'short', month: 'short', day: 'numeric' })}</span></div>)}
  </section>; });
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function Check({ j, act, children }: { j: Job; act: ViewProps['act']; children: ReactNode }) {
  const [early, setEarly] = useState<boolean>(), on = early ?? j.done, set = (to: boolean) => store.tick(j.booking.id, j.task.id, to);
  const flip = async () => {
    setEarly(!on);
    // Long enough to see the tick before the job moves to the done list.
    await act(() => Promise.all([set(!on), new Promise(r => setTimeout(r, on || calm() ? 0 : 500))]), on ? 'Back on the list' : 'Done', () => set(on));
    setEarly(undefined);
  };
  return <label className={`sw tick ${on ? 'on' : ''}`}><input type="checkbox" checked={on} disabled={early !== undefined} onChange={flip} /><span>{children}</span></label>;
}

/** The same list inside one stay. */
export function StayJobs({ booking, bookings, tasks, done, act }: { booking: Booking } & Pick<ViewProps, 'bookings' | 'tasks' | 'done' | 'act'>) {
  const list = jobs(bookings, tasks, done).filter(j => j.booking.id === booking.id);
  if (!list.length) return null;
  return <details><summary>Checklist, {list.filter(j => j.done).length} of {list.length} done</summary>
    {list.map(j => <div className={`job ${j.done ? 'done' : ''}`} key={j.task.id}><Check j={j} act={act}>{j.task.name}</Check><span className="small">{fmt(j.due)}</span></div>)}
  </details>;
}
