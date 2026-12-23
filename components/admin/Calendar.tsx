import { useState } from 'react';
import { add, addMonths, nights, today } from '@/lib/pricing';
import { fmt } from '@/lib/format';
import { LABEL, active, type ViewProps } from './shared';

export function Calendar({ bookings, edit }: ViewProps) {
  const now = today(), first = now.slice(0, 7) + '-01', [month, setMonth] = useState(first);
  const last = nights(month, addMonths(month, 1)), taken = bookings.filter(active);
  return <>
    <div className="mh"><h2 aria-live="polite">{fmt(month, { month: 'long', year: 'numeric' })}</h2>{month !== first && <button className="link" onClick={() => setMonth(first)}>Today</button>}<button className="ghost sq" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">←</button><button className="ghost sq" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">→</button></div>
    <div className="mo">
      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <small key={d}>{d}</small>)}
      {Array.from({ length: new Date(month).getUTCDay() }, (_, i) => <div key={'x' + i} />)}
      {Array.from({ length: last }, (_, i) => {
        const d = add(month, i), b = taken.find(b => d >= b.checkin && d < b.checkout), cls = `${d === now ? 'now' : ''} ${d < now ? 'gone' : ''}`, name = b && (b.name || LABEL[b.status]);
        if (!b) return d < now ? <div key={d} className={cls}><span>{i + 1}</span></div> : <button key={d} className={cls} aria-label={`Block ${fmt(d)}`} onClick={() => edit({ status: 'blocked', checkin: d, checkout: add(d, 1) })}><span>{i + 1}</span></button>;
        // One bar per week, drawn from its first day, so the name has room.
        const wide = Math.min(nights(d, b.checkout), 7 - new Date(d).getUTCDay(), last - i), start = d === b.checkin;
        return <button key={d} className={`${cls} ${b.status} ${b.channel ? 'ch' : ''} ${b.checkout <= now ? 'past' : ''}`} aria-label={`${fmt(d)}, ${name}`} onClick={() => edit(b)}><span>{i + 1}</span>
          {(start || !i || !new Date(d).getUTCDay()) && <em className={`${start ? 'a' : ''} ${add(d, wide) >= b.checkout ? 'z' : ''}`} style={{ marginLeft: start ? 4 : 0, width: `calc(${wide * 100}% + ${wide - 1 - (start ? 4 : 0)}px)` }}>{name}</em>}</button>;
      })}
      {Array.from({ length: (7 - new Date(addMonths(month, 1)).getUTCDay()) % 7 }, (_, i) => <div key={'y' + i} />)}
    </div>
    <p className="small key"><span><i className="k1" />Booked direct</span><span><i className="k2" />From a channel</span><span><i className="k4" />Blocked</span></p>
    <p className="small">Tap a free day to block it, or a stay to open it.</p>
  </>;
}
