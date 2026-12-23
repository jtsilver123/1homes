'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

const TIMES = ['Morning', 'Afternoon', 'Sunset', 'Night'];

export function Rooms({ names, children }: { names: string[]; children: ReactNode }) {
  const reel = useRef<HTMLDivElement>(null), nav = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0), [time, setTime] = useState('Afternoon');
  useEffect(() => {
    document.documentElement.dataset.time = time.toLowerCase();
    return () => { delete document.documentElement.dataset.time; };
  }, [time]);
  useEffect(() => {
    const n = nav.current!, b = n.children[at] as HTMLElement;
    n.scrollTo({ left: b.offsetLeft - n.offsetLeft - 20, behavior: 'smooth' });
  }, [at]);
  const go = (i: number) => reel.current!.scrollTo({ left: Math.max(0, Math.min(names.length - 1, i)) * reel.current!.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  const key = (e: KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); go(at + d); } };
  return <section className="rooms" id="home">
    <div className="hd"><h2>Walk through the home</h2><div className="time" role="group" aria-label="Time of day">{TIMES.map(t => <button key={t} aria-pressed={t === time} onClick={() => setTime(t)}>{t}</button>)}</div></div>
    <div className="reel" ref={reel} tabIndex={0} role="region" aria-label="Rooms" onKeyDown={key} onScroll={e => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>{children}</div>
    <div className="roomnav" ref={nav}>{names.map((n, i) => <button key={n} aria-current={i === at} onClick={() => go(i)}>{n}</button>)}</div>
  </section>;
}
