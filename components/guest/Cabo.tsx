'use client';
import { SIGHTS, YEAR } from '@/lib/cabo';
import { softly } from './Frame';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The area and the year, the same on every page. */
export function Cabo() {
  return <section className="band cabo"><div className="in">
    <h2 className="g-vh">What to see</h2>
    <div className="sights">{SIGHTS.map(s => <article key={s.name} className={s.photo ? 'has' : ''}>
      {s.photo && <figure>
        <div className="frame"><img className="ph" src={s.photo.src} width={s.photo.w} height={s.photo.h} alt={s.photo.alt} loading="lazy" decoding="async" style={softly(s.photo.src)} /></div>
        <figcaption>Photo: <a href={s.photo.page}>{s.photo.by}</a>, <a href={s.photo.licenceUrl} rel="license">{s.photo.licence}</a>, {s.photo.changes}</figcaption>
      </figure>}
      <div><h3>{s.name}</h3><p>{s.text}</p></div>
    </article>)}</div>
    <div className="year"><h2>When to come</h2>
      <div className="yr" aria-hidden="true">{MONTHS.map(m => <span key={m}>{m[0]}<i>{m.slice(1, 3)}</i></span>)}</div>
      <ul className="yr">{YEAR.map(y => <li key={y.name + y.from} style={{ gridColumn: `${y.from} / ${y.to + 1}`, gridRow: y.row, background: y.color }}>
        <span className="g-vh">{MONTHS[y.from - 1]}{y.to > y.from && ` to ${MONTHS[y.to - 1]}`}: {y.name}</span><b className="g-m" aria-hidden="true">{MONTHS[y.from - 1].slice(0, 3)}{y.to > y.from && ` to ${MONTHS[y.to - 1].slice(0, 3)}`}</b><span className="g-l" aria-hidden="true">{y.short ?? y.name}</span><span className="g-m" aria-hidden="true">{y.name}</span>
      </li>)}</ul>
    </div>
  </div></section>;
}
