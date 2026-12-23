'use client';
import { Children, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ROOMS, type Room } from '@/lib/site';
import { useHome } from './HomeInfo';

const TIMES = ['Morning', 'Afternoon', 'Sunset', 'Night'];
const caboHour = () => new Date(Date.now() - 7 * 36e5).getUTCHours(); // UTC-7 all year
const lightAt = (h: number) => h >= 5 && h < 10 ? 'Morning' : h >= 10 && h < 17 ? 'Afternoon' : h >= 17 && h < 20 ? 'Sunset' : 'Night';

export function Rooms({ rooms, children }: { rooms: Room[]; children: ReactNode }) {
  const home = useHome(), all = Children.toArray(children), shown = rooms.map((r, i) => ({ r, el: all[i] })).filter(x => x.r !== 'pool' || home.pool);
  const names = shown.map(x => ROOMS[x.r]);
  // Only the drawings change with the light, so the switch goes once every room has a photo.
  const DRAWN = shown.some(x => !home.photos[x.r]);
  const reel = useRef<HTMLDivElement>(null), nav = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0), [time, setTime] = useState('Afternoon'), [clock, setClock] = useState('');
  // Open on the light in Cabo right now.
  useEffect(() => { setTime(lightAt(caboHour())); setClock(new Date().toLocaleTimeString('en-US', { timeZone: 'Etc/GMT+7', hour: 'numeric', minute: '2-digit' })); }, []);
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
    <div className="hd"><div><h2>Walk through the home</h2>{DRAWN && <p className="clock">{clock ? `It’s ${clock} in Cabo. Change the light.` : '\u00a0'}</p>}</div>{DRAWN && <div className="time" role="group" aria-label="Time of day">{TIMES.map(t => <button key={t} aria-pressed={t === time} onClick={() => setTime(t)}>{t}</button>)}</div>}</div>
    <div className="reel" ref={reel} tabIndex={0} role="region" aria-label="Rooms" onKeyDown={key} onScroll={e => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>{shown.map(x => x.el)}</div>
    <div className="walk">
      <div className="roomnav" ref={nav}>{names.map((n, i) => <button key={n} aria-current={i === at} onClick={() => go(i)}>{n}</button>)}</div>
      <div className="arrows"><button aria-label="Previous room" disabled={at === 0} onClick={() => go(at - 1)}>←</button><button aria-label="Next room" disabled={at === names.length - 1} onClick={() => go(at + 1)}>→</button></div>
    </div>
  </section>;
}
