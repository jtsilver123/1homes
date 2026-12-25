import { fmt } from '@/lib/format';
import { dayOf } from '@/lib/howtopay';
import { store } from '@/lib/store';
import { talks, unanswered } from '@/lib/talk';
import { Empty, dates, type ViewProps } from './shared';

const first = (name: string) => name.split(' ')[0] || 'A guest';

/** Every conversation with a guest who booked direct, with the ones waiting for an answer on top. */
export function Messages({ bookings, letters, edit }: ViewProps) {
  const list = talks(bookings, letters);
  return <><h2>Messages</h2><p className="small">Guests write from their private page. You get an email each time, and so do they when you answer.</p>
    {list.length ? <div className="rows talks">{list.map(({ b, last, fresh }) => <button key={b.id} className="row" onClick={() => edit({ ...b, talk: true })}><b>{b.name || 'No name'}{fresh > 0 && <span className="tag new">New</span>}</b><span>{last.mine && 'You: '}{last.body}</span><span className="small">{fmt(dayOf(last.at), { month: 'short', day: 'numeric' })}<br />{" "}Stay {dates(b)}</span></button>)}</div> : <Empty>No messages yet. When a guest writes, it shows here and on Today.</Empty>}</>;
}

/** Guests who wrote and are still waiting. One who has only just asked for dates is on their request instead. */
export const wroteTo = ({ bookings, letters }: Pick<ViewProps, 'bookings' | 'letters'>, asking: string[]) => bookings.filter(b => !asking.includes(b.id) && unanswered(letters, b.id).length);
export function Wrote(p: ViewProps & { asking: string[] }) {
  const list = wroteTo(p, p.asking);
  return list.length ? <><h2>New messages</h2>{list.map(b => { const l = unanswered(p.letters, b.id); return <div className="rq" key={b.id}>
    <div><h3>{first(b.name)} wrote to you{l.length > 1 && ` (${l.length})`}</h3>Stay {dates(b)}<br /><span className="small quote">“{l[0].body}”</span></div>
    <div><button className="ghost" onClick={() => p.act(() => store.heard(l[0].id), 'Done. It stays under Messages.')}>No reply needed</button><button onClick={() => p.edit({ ...b, talk: true })}>Reply</button></div>
  </div>; })}</> : null;
}
