import { useState } from 'react';
import { fmt } from '@/lib/format';
import type { GuestWords } from '@/lib/types';

const month = (m: string) => fmt(`${m}-01`, { month: 'long', year: 'numeric' });

/** What guests said, in their own words. Nothing at all until someone has written. */
export function Reviews({ list = [] }: { list?: GuestWords[] }) {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  return <section className="band g-said"><div className="in">
    <div className="g-said-top"><h2>From guests</h2><p>Only guests who booked here and stayed can write one.</p></div>
    <ul>{(all ? list : list.slice(0, 3)).map((r, i) => <li key={i} tabIndex={i === 3 ? -1 : undefined} ref={i === 3 ? e => { e?.focus({ preventScroll: true }); } : undefined}>
      <blockquote>{r.words}</blockquote><p className="by">{r.first}, {month(r.month)}</p>
      {r.reply && <div className="back"><b>From the owners</b><p>{r.reply}</p></div>}
    </li>)}</ul>
    {!all && list.length > 3 && <button className="btn ghost" onClick={() => setAll(true)}>Read more</button>}
  </div></section>;
}
