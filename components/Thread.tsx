import { useEffect, useRef, useState } from 'react';
import { fmt } from '@/lib/format';
import { dayOf } from '@/lib/howtopay';
import { MARKS, type Line, type Mark } from '@/lib/talk';

const all = Object.entries(MARKS) as [Mark, [string, string]][];

/** Both sides of a conversation, oldest first and opened at the newest. `react` marks what the other side wrote; an empty mark takes it back. */
export function Thread({ lines, them, teamNote, react, shown }: { lines: Line[]; them: string; teamNote: string; react?(id: string, mark: Mark | ''): Promise<void>; /** The newest message from the other side is on screen. */ shown?(id: string): void }) {
  const box = useRef<HTMLOListElement>(null), n = lines.length, [open, setOpen] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [n]);
  const news = lines.findLast(l => !l.mine && l.id)?.id, tell = useRef(shown); tell.current = shown;
  // Only a message that is really in view counts, so one that is folded away, further down, or on a hidden tab does not.
  useEffect(() => {
    const e = news && box.current?.querySelector(`[data-id="${news}"]`); if (!e) return;
    const o = new IntersectionObserver(([x]) => { if (x.isIntersecting && !document.hidden) tell.current?.(news); }, { rootMargin: '0px 0px -40px' });
    const look = () => { o.unobserve(e); o.observe(e); };
    look(); document.addEventListener('visibilitychange', look); return () => { o.disconnect(); document.removeEventListener('visibilitychange', look); };
  }, [news]);
  useEffect(() => { if (open) box.current?.querySelector('.marks')?.scrollIntoView({ block: 'nearest' }); }, [open]);
  // One "Seen" on the newest message they have seen, and "Sent" on the last one if they have not, so the rest stays quiet.
  const mine = lines.filter(l => l.mine && l.id && !l.team), seen = mine.findLast(l => l.read), last = mine.at(-1);
  const put = async (l: Line, m: Mark) => { if (!react || busy) return; setBusy(true); try { await react(l.id!, l.reaction === m ? '' : m); setOpen(''); } finally { setBusy(false); } };
  return n ? <ol className="thread" ref={box} tabIndex={0} aria-label="Messages">{lines.map((l, i) => {
    const mark = l.reaction ? MARKS[l.reaction] : null, can = !l.mine && !!l.id && !!react;
    return <li key={l.id ?? l.at + i} data-id={l.id} className={l.mine ? 'me' : ''}><p>{l.body}</p>
      {l.mine && mark && <span className="mark" role="img" aria-label={`${them} reacted: ${mark[1]}`}>{mark[0]}</span>}
      {can && <button type="button" className="mark" aria-expanded={open === l.id} aria-label={mark ? `You reacted: ${mark[1]}. Change it` : 'React to this message'} onClick={() => setOpen(open === l.id ? '' : l.id!)}>{mark ? mark[0] : <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M20.5 11a8.5 8.5 0 1 1-7.5-7.4M8.7 14.2a4 4 0 0 0 6.6 0M9 9.8v.1M15 9.8v.1M19 2.5v5M16.5 5h5" /></svg>}</button>}
      {can && open === l.id && <div className="marks" role="group" aria-label="Choose a reaction">{all.map(([k, [face, word]]) => <button type="button" key={k} disabled={busy} aria-label={word} aria-pressed={l.reaction === k} onClick={() => put(l, k)}>{face}</button>)}</div>}
      <span>{l.mine ? 'You' : them}{l.team ? `, ${teamNote}` : ''}, {fmt(dayOf(l.at), { month: 'short', day: 'numeric' })}, {new Date(l.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}{l === seen ? <b> Seen</b> : l === last ? <b> Sent</b> : null}</span></li>; })}</ol> : null;
}
