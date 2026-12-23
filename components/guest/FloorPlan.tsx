'use client';
import { useEffect, useRef, useState } from 'react';
import type { Plan } from '@/lib/plans';
import type { Shot } from '@/lib/types';
import { Photo } from './Frame';

/** A label sized to its words. SVG has no boxes that grow with their text. */
const Label = ({ name, sub, tall }: { name: string; sub?: string; tall?: boolean }) => {
  const w = Math.max(name.length * 11.4, (sub?.length ?? 0) * 8.4) + 36, h = sub ? 52 : 34;
  return <g transform={tall ? 'rotate(-90)' : undefined}><rect x={-w / 2} y={-h / 2} width={w} height={h} rx={Math.min(h / 2, 20)} /><text y={sub ? -3 : 5.5}>{name}</text>{sub && <text className="sub" y="17">{sub}</text>}</g>;
};

/** The home from above. Tapping a room opens its photo beside the plan, and Next walks from one to the other. */
export function FloorPlan({ plan, shots }: { plan: Plan; shots: Shot[] }) {
  const spots = plan.spots.flatMap(s => { const shot = shots.find(p => p.id === s.photo && p.src); return shot ? [{ ...s, shot }] : []; });
  const [at, setAt] = useState(0), map = useRef<HTMLDivElement>(null), now = spots[at], n = spots.length, first = useRef(true);
  // On a phone the plan is wider than the screen, so the chosen room slides into the middle.
  useEffect(() => {
    const m = map.current, r = m?.querySelector('[aria-pressed=true] .pill')?.getBoundingClientRect(), b = m?.getBoundingClientRect();
    if (m && r && b) m.scrollTo({ left: m.scrollLeft + r.left + r.width / 2 - b.left - b.width / 2, behavior: first.current || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    first.current = false;
  }, [at]);
  if (!now) return null;
  const go = (i: number) => setAt((i + n) % n);
  return <section className="g-plan">
    <div className="g-over"><h2>From above</h2><p>{plan.lead}<span> Swipe to look around.</span></p></div>
    <div className="map" ref={map}><svg viewBox={plan.view.join(' ')} role="group" aria-label={plan.about}>
      <image href={plan.views} x={plan.view[0]} y={plan.view[1]} width={plan.view[2]} height={plan.view[3]} />
      <image href={plan.src} width={plan.art[0]} height={plan.art[1]} />
      {plan.water.map(w => <text key={w.text} className={w.size ? 'water' : 'far'} style={w.size ? { fontSize: w.size } : undefined} transform={`translate(${w.x} ${w.y}) rotate(${w.turn ?? 0})`}>{w.text}</text>)}
      {plan.names.map(([name, x, y]) => <text key={name + x} className="quiet" x={x} y={y + 5}>{name}</text>)}
      {spots.map((s, i) => <g key={s.photo} className="spot" role="button" tabIndex={0} aria-label={s.name} aria-pressed={i === at} onClick={() => go(i)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(i); } }}>
        {s.shape ? <path className="box" d={s.shape} strokeLinejoin="round" /> : <rect className="box" x={s.box[0]} y={s.box[1]} width={s.box[2]} height={s.box[3]} rx="8" />}<g className="pill" transform={`translate(${s.at.join(' ')})`}><Label name={s.name} sub={s.sub} tall={s.tall} /></g></g>)}
    </svg></div>
    <div className="g-spot"><div className="frame" key={now.photo}><Photo shot={now.shot} /></div>
      <div className="g-told"><div aria-live="polite"><h3>{now.name}</h3>{now.sub && <p className="sub">{now.sub}</p>}{now.shot.text && <p>{now.shot.text}</p>}</div>
        {n > 1 && <div className="g-steps"><button className="quiet" onClick={() => go(at - 1)}>Back</button><button onClick={() => go(at + 1)}>Next: {spots[(at + 1) % n].name.toLowerCase()}</button></div>}</div></div>
    <p className="g-scale">An illustration, not to scale.</p>
  </section>;
}
