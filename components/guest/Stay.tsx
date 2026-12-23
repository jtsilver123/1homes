'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { errorText, fmt, usd } from '@/lib/format';
import { nights } from '@/lib/pricing';
import { PROPERTIES, amenitiesOf, propertyOf } from '@/lib/properties';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { GuestStay, Settings, Trip } from '@/lib/types';
import { Demo, Footer, Header, Look, Note, Photo } from './Frame';

const long = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });
const Row = ({ t, children }: { t: string; children: ReactNode }) => children ? <div><dt>{t}</dt><dd>{children}</dd></div> : null;

/** The guest's own page, opened from a private link: before, during and after the stay. */
export function Stay({ id }: { id: string }) {
  const [s, setS] = useState<GuestStay | null>(), [error, setError] = useState('');
  const load = useCallback(async () => { try { setS(await store.guestStay(id)); setError(''); } catch (e) { setError(errorText(e)); } }, [id]);
  useEffect(() => { load(); }, [load]);
  // A card payment is confirmed a few seconds after the guest comes back from paying.
  useEffect(() => { if (s?.status !== 'hold') return; const t = setInterval(load, 4000); return () => clearInterval(t); }, [s?.status, load]);

  if (error) return <Note title="Your page did not load"><p>{error}</p><button className="btn" onClick={load}>Try again</button></Note>;
  if (s === undefined) return <><Demo /><Header /><main className="wait" aria-busy="true"><p className="vh" role="status">Loading your stay</p></main></>;
  if (!s) return <Note title="This link does not open a stay"><p>Check that the whole link was copied, or reply to the owners’ email.</p><Link className="btn" href="/">Go to the front page</Link></Note>;

  const h = homeOf({ home: s.home } as Settings), days = nights(s.today, s.checkin), n = nights(s.checkin, s.checkout), who = s.name ? `${s.name}, ` : '', page = s.slug ? `/homes/${s.slug}` : '/';
  const past = s.today > s.checkout, here = !past && days <= 0, sure = s.status === 'confirmed', closed = ['declined', 'cancelled', 'expired'].includes(s.status);
  const say = (t: string) => who ? who + t : t[0].toUpperCase() + t.slice(1);
  const [title, text] = s.status === 'request' ? ['Your request is with the owners', 'They will reply by email. Nothing has been charged, and your dates are held once they approve. This page changes when they do.']
    : s.status === 'hold' ? ['Finishing your payment', 'This page updates by itself once your payment is through.']
    : s.status === 'conflict' ? ['The owners will be in touch', 'Something about these dates needs sorting out. They will email you.']
    : closed ? ['These dates did not work out', 'You are welcome to choose others.']
    : past ? [say('thank you for staying'), 'We hope Cabo was good to you. You are welcome back any time.']
    : here ? [say('welcome to Cabo'), 'Everything you need is below.']
    : [say(days === 1 ? 'you arrive tomorrow' : `${days} days until Cabo`), `${h.name} is yours from ${long(s.checkin)}.`];
  const due = s.total === null ? 0 : s.total - (s.paid ?? 0);

  return <Look at={h.property}>
    <Demo /><Header mark={h.name} />
    <main className="stay">
      <section className="hello"><div className="art"><Photo shot={h.photos.find(p => /terrace/i.test(p.name)) ?? h.photos[0]} alt="" eager /></div><div className="t"><h1>{title}</h1><p>{text}</p>{(closed || past) && s.slug && <Link className="btn" href={`${page}/book`}>{past ? 'Come back' : 'See other dates'}</Link>}</div></section>
      <div className="in cols">
        <section><h2>Your stay</h2><dl>
          <Row t="Arrive">{long(s.checkin)}</Row><Row t="Leave">{long(s.checkout)}, {n} {n === 1 ? 'night' : 'nights'}</Row>
          <Row t="Guests">{s.guests}</Row>{!closed && <Row t="Times">{h.arrival}</Row>}
          {s.total !== null && !closed && <Row t="Price">{usd(s.total)}{sure && (due > 0 ? `, ${usd(due)} still due` : ', paid in full')}</Row>}
        </dl>{sure && !past && <Calendar s={s} name={h.name} />}</section>
        {sure && !past && <section><h2>When you arrive</h2>{s.guide && Object.values(s.guide).some(Boolean) ? <dl className="guide">
          <Row t="Address">{s.guide.address && <>{s.guide.address}<br /><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.guide.address)}`} target="_blank" rel="noreferrer">Open the map</a></>}</Row>
          <Row t="Getting in">{s.guide.entry}</Row><Row t="WiFi">{s.guide.wifi}</Row><Row t="If you need anything">{s.guide.help}</Row><Row t="From the owners">{s.guide.tips}</Row>
        </dl> : <><p>{s.today < s.opens ? `The address, how to get in and the WiFi appear here on ${long(s.opens)}, a week before you arrive.` : 'The owners will send the address and how to get in.'}</p><dl><Row t="Getting here">{h.gettingHere}</Row></dl></>}</section>}
        {sure && !past && <About id={id} s={s} reload={load} />}
        {!closed && <section><h2>Good to know</h2><dl><Row t="Beds">{h.beds}</Row><Row t="In the home">{h.inside}</Row><Row t="Amenities">{amenitiesOf(h)}</Row><Row t="House rules">{h.rules}</Row><Row t="If plans change">{s.cancellation}</Row>
          <Row t="Questions">{s.email && <a href={`mailto:${s.email}?subject=${encodeURIComponent(`Our stay, ${fmt(s.checkin)}`)}`}>Write to the owners</a>}</Row></dl>{s.slug && !past && <p><Link href={h.property === 'hacienda' ? '/hacienda/cabo' : '/cabo'}>What to do in Cabo</Link></p>}</section>}
      </div>
      <p className="in small">This page is only for you and your group. Anyone with the link can open it.</p>
    </main>
    <Footer mark={h.name} place={h.area} note={(propertyOf(h.property) ?? PROPERTIES[0]).note} email={s.email} />
  </Look>;
}

function About({ id, s, reload }: { id: string; s: GuestStay; reload(): Promise<void> }) {
  const told = !!(s.trip.arriving || s.trip.occasion || s.trip.wishes), [open, setOpen] = useState(!told), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: keyof Trip) => String(d.get(k)).trim();
    setBusy(true); setError('');
    try { await store.guestNote(id, { arriving: t('arriving'), occasion: t('occasion'), wishes: t('wishes') }); await reload(); setOpen(false); } catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  return <section className="about"><h2>Make it yours</h2>
    {open ? <form onSubmit={save}><p>Tell the owners what would help, and they can get ready for you.</p>
      <label>When do you land?<input name="arriving" maxLength={200} placeholder="Flight number and time" defaultValue={s.trip.arriving} /></label>
      <label>Celebrating anything?<input name="occasion" maxLength={200} defaultValue={s.trip.occasion} /></label>
      <label>What would make it special?<textarea name="wishes" rows={3} maxLength={1000} placeholder="A crib, a quiet table for two, somewhere to surf" defaultValue={s.trip.wishes} /></label>
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Tell the owners'}</button><p className="err" role="alert">{error}</p></form>
      : <div role="status"><p>{told ? 'The owners have this. They will email you if anything cannot be done.' : 'Nothing to add for now.'}</p><dl><Row t="Landing">{s.trip.arriving}</Row><Row t="Celebrating">{s.trip.occasion}</Row><Row t="Special">{s.trip.wishes}</Row></dl><button className="link" onClick={() => setOpen(true)}>{told ? 'Change this' : 'Add something'}</button></div>}
  </section>;
}

/** An all-day calendar entry, made in the browser. */
function Calendar({ s, name }: { s: GuestStay; name: string }) {
  const save = () => {
    const d = (x: string) => x.replaceAll('-', ''), text = (x: string) => x.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const file = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stay//EN', 'BEGIN:VEVENT', `UID:${s.checkin}-${s.checkout}@stay`, `DTSTAMP:${d(s.today)}T000000Z`, `DTSTART;VALUE=DATE:${d(s.checkin)}`, `DTEND;VALUE=DATE:${d(s.checkout)}`, `SUMMARY:${text(name)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([file], { type: 'text/calendar' })); a.download = 'cabo.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return <button className="link" onClick={save}>Add to my calendar</button>;
}
