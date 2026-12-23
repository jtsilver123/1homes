'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { errorText } from '@/lib/format';
import { store } from '@/lib/store';
import { Done } from './Done';
import { Demo, Footer, Header } from './Frame';
import { Turnstile } from './Turnstile';

const RENT: [string, string][] = [
  ['A small number of homes', 'We look at each home before guests see it.'],
  ['One place for every stay', 'Direct bookings sit beside your Airbnb, Vrbo and Booking.com calendars. A stay sold on one closes those dates on the others when their calendars update, and every stay gets a checklist.'],
  ['Help with your accounts', 'We guide you through setting up your listings on the other sites.'],
  ['Paid to your bank', 'For owners with a US or Canadian bank account, card payments are sent to it after the guest arrives.'],
  ['Fees', 'We go through them together before anything is signed.'],
];
const JOIN: [string, string][] = [
  ['Profiles', 'Introduce yourself, as one person or a couple. You choose what others see.'],
  ['Chat', 'Rooms for local tips, looking after a home and renting it out.'],
  ['Events', 'Plan a dinner, a boat day or a walk, and see who is coming.'],
  ['Who is in Cabo', 'Share your dates if you wish, and see who else is there.'],
];
const EMPTY = { name: '', email: '', place: '', wants: '' as '' | 'rent' | 'community' | 'both', note: '' };

export function Owners() {
  const [f, setF] = useState(EMPTY), [error, setError] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState('');
  const [token, setToken] = useState(''), [attempt, setAttempt] = useState(0), box = useRef<HTMLDivElement>(null);
  const checkFailed = useCallback(() => setError('The check that you are a person did not load. Please refresh the page.'), []);
  useEffect(() => { if (sent) { box.current?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: 'center' }); } }, [sent]);
  const field = (k: keyof typeof EMPTY) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!f.wants) return;
    setBusy(true); setError('');
    try { await store.apply({ ...f, wants: f.wants }, token); setSent(f.email); setF(EMPTY); }
    catch (x) { setError(errorText(x)); setToken(''); setAttempt(n => n + 1); }
    setBusy(false);
  };
  const dl = (rows: [string, string][]) => <dl>{rows.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>;

  return <>
    <Demo /><Header links={[['/', 'Book a stay'], ['#rent', 'Renting'], ['#community', 'Community']]} />
    <main className="owners">
      <section className="band g-open"><div className="in"><p className="where">For owners in Cabo</p><h1>List your home</h1>
        <p>Rent your home to guests who book with you directly, meet the other owners, or both.</p><a className="btn" href="#write">Write to us</a></div></section>
      <section className="band rent" id="rent"><div className="in"><h2>Renting your home</h2>{dl(RENT)}</div></section>
      <section className="band join" id="community"><div className="in"><div><h2>A private community of owners</h2><p>Open only to owners. If you keep your home for yourself and never rent it, you can still join.</p></div>{dl(JOIN)}</div></section>
      <section className="band g-write" id="write"><div className="in"><div><h2>Write to us</h2><p>Tell us a little about your home. We read every note and reply by email.</p></div>
        <div className="sum" ref={box} tabIndex={-1}>{sent ? <Done><h3>Thank you</h3><p>{store.demo ? 'In this preview your note stays in this browser.' : `Your note is with us. We will reply to ${sent}.`}</p></Done> : <form onSubmit={submit}>
          <label>Name<input autoComplete="name" maxLength={120} required {...field('name')} /></label>
          <label>Email<input type="email" autoComplete="email" maxLength={200} required {...field('email')} /></label>
          <label>Where is the home?<input placeholder="Area or building" maxLength={200} required {...field('place')} /></label>
          <label>I would like to<select required {...field('wants')}><option value="" disabled>Choose one</option><option value="rent">Rent my home</option><option value="community">Join the community only</option><option value="both">Rent my home and join the community</option></select></label>
          <label>Anything to add? (optional)<textarea rows={3} maxLength={2000} {...field('note')} /></label>
          {!store.demo && <Turnstile key={attempt} onToken={setToken} onFail={checkFailed} />}
          <button disabled={busy || (!store.demo && !token)}>{busy ? 'Sending…' : 'Send'}</button>
          <p className="err" role="alert">{error}</p>
        </form>}</div>
      </div></section>
    </main>
    <Footer />
  </>;
}
