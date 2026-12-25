import { useState } from 'react';
import { errorText, fmt } from '@/lib/format';
import { add, addMonths, nights, today } from '@/lib/pricing';
import { OpenWeeks } from './Advice';
import { store } from '@/lib/store';
import type { Booking } from '@/lib/types';
import { OWNER_STAY } from './Today';
import { LABEL, More, Sure, active, sourceOf, type ViewProps } from './shared';

/** What a night is: ours, a guest's, being held, or closed. A night with no booking is open. */
type Kind = 'us' | 'guest' | 'ch' | 'held' | 'shut';
const kindOf = (b: Booking): Kind => b.status === 'blocked' ? b.name === OWNER_STAY ? 'us' : 'shut' : b.status === 'hold' ? 'held' : b.channel ? 'ch' : 'guest';
const on = (list: Booking[], d: string) => list.find(b => d >= b.checkin && d < b.checkout);

/** The coming four weeks at a glance, on Today. */
export function Coming4({ bookings, channels, go, mine }: ViewProps) {
  const now = today(), taken = bookings.filter(active), days = Array.from({ length: 28 }, (_, i) => add(now, i)), kinds = days.map(d => { const b = on(taken, d); return b ? kindOf(b) : 'open'; });
  const count = (k: string[]) => kinds.filter(x => k.includes(x)).length, line = [[count(['open']), count(['open']) === 1 ? 'night open' : 'nights open'], [count(['guest', 'ch']), 'with guests'], [count(['us']), mine ? 'yours' : 'the owners’']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ');
  const say = (d: string, k: string) => { const b = on(taken, d); return `${fmt(d)}: ${k === 'open' ? 'open' : k === 'us' ? mine ? 'you are here' : 'the owners are here' : k === 'held' ? 'held' : k === 'shut' ? 'closed' : `guest, ${sourceOf(b!, channels)}`}`; };
  return <><h2>The next four weeks</h2><button className="card four" onClick={() => go('Calendar')} aria-label={`The next four weeks: ${line}. Open Dates and prices`}>
    <span className="nights" aria-hidden="true">{days.slice(0, 7).map(d => <b key={d}>{new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</b>)}{days.map((d, i) => <i key={d} className={`n-${kinds[i]} ${kinds[i - 1] !== kinds[i] || on(taken, d) !== on(taken, days[i - 1] ?? '') ? 'a' : ''}`} title={say(d, kinds[i])}>{!d.endsWith('-01') ? Number(d.slice(8)) : fmt(d).replace(/,.*/, '')}</i>)}</span>
    <span className="small">{line} <u>Open the calendar</u></span></button></>;
}

export function Calendar(p: ViewProps) {
  const { bookings, channels, edit, mine } = p, now = today(), first = now.slice(0, 7) + '-01', [month, setMonth] = useState(first);
  const last = nights(month, addMonths(month, 1)), taken = bookings.filter(active), kinds = Array.from({ length: last }, (_, i) => { const b = on(taken, add(month, i)); return b && kindOf(b); });
  const guests = kinds.filter(k => k === 'guest' || k === 'ch').length, us = kinds.filter(k => k === 'us').length, open = kinds.filter((k, i) => !k && add(month, i) >= now).length;
  const nameOf = (b: Booking) => { const k = kindOf(b); return k === 'us' ? mine ? 'You' : 'Owners' : k === 'ch' ? sourceOf(b, channels) + ' guest' : b.name || LABEL[b.status]; };
  return <>
    <div className="mh"><h2 aria-live="polite">{fmt(month, { month: 'long', year: 'numeric' })}</h2>{month !== first && <button className="link" onClick={() => setMonth(first)}>Today</button>}<button className="ghost sq" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">←</button><button className="ghost sq" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">→</button></div>
    <p className="lead">{[`${open} ${open === 1 ? 'night' : 'nights'} ${month === first ? 'still ' : ''}open`, `${guests} with guests`, us && `${us} ${mine ? 'yours' : 'for the owners'}`].filter(Boolean).join(', ')}.</p>
    <div className="mo">
      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <small key={d}>{d}</small>)}
      {Array.from({ length: new Date(month).getUTCDay() }, (_, i) => <div key={'x' + i} />)}
      {Array.from({ length: last }, (_, i) => {
        const d = add(month, i), b = on(taken, d), cls = `${d === now ? 'now' : ''} ${d < now ? 'gone' : ''}`, name = b && nameOf(b);
        if (!b) return d < now ? <div key={d} className={cls}><span>{i + 1}</span></div> : <button key={d} className={cls} aria-label={`${fmt(d)}, open. Close it`} onClick={() => edit({ status: 'blocked', checkin: d, checkout: add(d, 1) })}><span>{i + 1}</span></button>;
        // One bar per week, drawn from its first day, so the name has room.
        const wide = Math.min(nights(d, b.checkout), 7 - new Date(d).getUTCDay(), last - i), start = d === b.checkin;
        return <button key={d} className={`${cls} ${b.status} is-${kindOf(b)} ${b.checkout <= now ? 'past' : ''}`} aria-label={`${fmt(d)}, ${name}`} onClick={() => edit(b)}><span>{i + 1}</span>
          {(start || !i || !new Date(d).getUTCDay()) && <em className={`${start ? 'a' : ''} ${add(d, wide) >= b.checkout ? 'z' : ''}`} style={{ marginLeft: start ? 4 : 0, width: `calc(${wide * 100}% + ${wide - 1 - (start ? 4 : 0)}px)` }}>{name}</em>}</button>;
      })}
      {Array.from({ length: (7 - new Date(addMonths(month, 1)).getUTCDay()) % 7 }, (_, i) => <div key={'y' + i} />)}
    </div>
    <p className="small key">{([['us', mine ? 'You are here' : 'Owners are here'], ['guest', 'Guest, booked direct'], ['ch', 'Guest, from another site'], ['held', 'Held'], ['shut', 'Closed']] as const).filter(([k]) => kinds.includes(k)).map(([k, l]) => <span key={k}><i className={`n-${k}`} />{l}</span>)}<span><i className="k-open" />Open</span></p>
    <p className="small">Tap an open day to keep it for yourselves, or a stay to see it.</p>
    <OpenWeeks {...p} />
    <Subscribe {...p} />
  </>;
}

/** The same schedule in their own calendar app, through a link only they have. */
function Subscribe({ home, say }: ViewProps) {
  const [key, setKey] = useState(''), [busy, setBusy] = useState(false), url = `${location.origin}/schedule/${key}.ics`, web = url.replace(/^https?:/, 'webcal:');
  const get = async (fresh = false) => { setBusy(true); try { setKey(await store.scheduleLink(home.id, fresh)); if (fresh) say('You have a new link. The old one has stopped.'); } catch (e) { say(errorText(e), true); } setBusy(false); };
  const copy = async () => { try { await navigator.clipboard.writeText(url); say('Link copied'); } catch { say(url, true); } };
  return <More title="In your own calendar" hint="See it in Google, Apple or Outlook"><div className="stack">
    <p>See this schedule beside everything else you have on, in Google, Apple or Outlook. It follows every change here, though those apps can take some hours to look again, Google up to a day.</p>
    {!key ? <div className="acts"><button className="ghost" disabled={busy} onClick={() => get()}>{busy ? 'One moment…' : 'Add to my calendar'}</button></div> : store.demo ? <p className="small">In this preview there is no real link to add. On the live site, buttons for Google and Apple Calendar appear here.</p> : <>
      <div className="acts"><a className="btn" href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(web)}`} target="_blank" rel="noreferrer">Google Calendar</a><a className="btn ghost" href={web}>Apple Calendar</a><button className="ghost" onClick={copy}>Copy link</button><Sure label="Replace link" say="Replace this link" ask="Any calendar using the old one stops updating." yes="Replace it" go={() => get(true)} /></div>
      <p className="small">The link is yours alone, so do not pass it on. It shows dates and where a stay was booked, never a guest’s name or what they paid.</p></>}
  </div></More>;
}
