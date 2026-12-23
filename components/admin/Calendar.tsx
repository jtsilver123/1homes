import { useState } from 'react';
import { add, addMonths, nights, today } from '@/lib/pricing';
import { fmt } from '@/lib/format';
import { LABEL, active, type ViewProps } from './shared';

export function Calendar({ bookings, edit }: ViewProps) {
  const [month, setMonth] = useState(() => today().slice(0, 7) + '-01');
  const taken = bookings.filter(active);
  return <>
    <div className="mh"><h2>{fmt(month, { month: 'long', year: 'numeric' })}</h2><button className="ghost" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">‹</button><button className="ghost" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">›</button></div>
    <div className="mo">
      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <small key={d}>{d}</small>)}
      {Array.from({ length: new Date(month).getUTCDay() }, (_, i) => <div key={'x' + i} />)}
      {Array.from({ length: nights(month, addMonths(month, 1)) }, (_, i) => {
        const d = add(month, i), b = taken.find(b => d >= b.checkin && d < b.checkout);
        return b ? <button key={d} className={`${b.status} ${b.channel ? 'ch' : ''}`} onClick={() => edit(b)}>{i + 1}<em>{b.name || LABEL[b.status]}</em></button>
          : <button key={d} aria-label={`Block ${fmt(d)}`} onClick={() => edit({ status: 'blocked', checkin: d, checkout: add(d, 1) })}>{i + 1}</button>;
      })}
    </div>
    <p className="small" style={{ marginTop: 12 }}>Tap a free day to block it, or a stay to open it.</p>
  </>;
}
