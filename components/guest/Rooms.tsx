'use client';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Shot } from '@/lib/types';
import { Photo } from './Frame';

const pace = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';

export function Rooms({ shots, title }: { shots: Shot[]; /** Shown when something else on the page already walks through the home. */ title?: string }) {
  const reel = useRef<HTMLDivElement>(null), nav = useRef<HTMLDivElement>(null), [at, setAt] = useState(0);
  useEffect(() => {
    const n = nav.current, b = n?.children[at] as HTMLElement | undefined;
    if (n && b) n.scrollTo({ left: b.offsetLeft - (n.children[0] as HTMLElement).offsetLeft, behavior: pace() });
  }, [at]);
  const step = () => { const [x, y] = reel.current!.children as unknown as HTMLElement[]; return y ? y.offsetLeft - x.offsetLeft : reel.current!.clientWidth; };
  const go = (i: number) => reel.current!.scrollTo({ left: Math.max(0, Math.min(shots.length - 1, i)) * step(), behavior: pace() });
  const key = (e: KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); go(at + d); } };
  return <section className="g-rooms">
    <h2 className={title ? '' : 'g-vh'}>{title ?? 'Walk through the home'}</h2>
    <div className="reel" ref={reel} tabIndex={0} role="region" aria-label="Rooms" onKeyDown={key} onScroll={e => { const r = e.currentTarget; setAt(r.scrollLeft + r.clientWidth > r.scrollWidth - 4 ? shots.length - 1 : Math.round(r.scrollLeft / step())); }}>
      {shots.map((s, i) => <article key={s.id} className={i === at ? 'g-on' : ''}><div className="pic"><Photo shot={s} /></div><div className="cap"><h3>{s.name}</h3>{s.text && <p>{s.text}</p>}</div></article>)}
    </div>
    {shots.length > 1 && <div className="walk">
      <div className="roomnav" ref={nav}>{shots.map((s, i) => <button key={s.id} aria-current={i === at} onClick={() => go(i)}>{s.name}</button>)}</div>
      <div className="arrows"><p aria-hidden="true">{at + 1} / {shots.length}</p><button aria-label="Previous room" disabled={at === 0} onClick={() => go(at - 1)}>←</button><button aria-label="Next room" disabled={at === shots.length - 1} onClick={() => go(at + 1)}>→</button></div>
    </div>}
  </section>;
}
