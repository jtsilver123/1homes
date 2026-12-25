import { useEffect, useRef } from 'react';
import { fmt } from '@/lib/format';
import { dayOf } from '@/lib/howtopay';
import type { Line } from '@/lib/talk';

/** Both sides of a conversation, oldest first and opened at the newest. */
export function Thread({ lines, them, teamNote }: { lines: Line[]; them: string; teamNote: string }) {
  const box = useRef<HTMLOListElement>(null), n = lines.length;
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [n]);
  return n ? <ol className="thread" ref={box} tabIndex={0} aria-label="Messages">{lines.map((l, i) => <li key={l.at + i} className={l.mine ? 'me' : ''}><p>{l.body}</p><span>{l.mine ? 'You' : them}{l.team ? `, ${teamNote}` : ''}, {fmt(dayOf(l.at), { month: 'short', day: 'numeric' })}, {new Date(l.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span></li>)}</ol> : null;
}
