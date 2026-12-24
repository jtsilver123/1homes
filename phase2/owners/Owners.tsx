'use client';
import Link from 'next/link';
import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { errorText, usd } from '@/lib/format';
import { PROPERTIES } from '@/lib/properties';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { SiteData } from '@/lib/types';
import { Done } from '@/components/guest/Done';
import { Demo, Footer, Header, Photo } from '@/components/guest/Frame';
import { Savings } from './Savings';
import { useSites } from '@/components/guest/SiteData';
import { Turnstile } from '@/components/guest/Turnstile';

const WHERE = ['Your own page', 'Airbnb', 'Vrbo'], NIGHTS = Array.from({ length: 14 }, (_, i) => i + 6);
const STAYS: Record<number, [number, number]> = { 0: [1, 6], 1: [4, 10], 2: [7, 13] };

/** One stay, sold in one place, closing the same nights everywhere else. */
function OneCalendar() {
  const [at, setAt] = useState(1), [a, b] = STAYS[at];
  return <div className="o-cal"><div className="o-pick" role="group" aria-label="Where is the stay booked?">{WHERE.map((w, i) => <button key={w} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{w}</button>)}</div>
    <div className="o-rows" aria-hidden="true">{WHERE.map((w, i) => <div key={w} className="o-row"><span>{w}</span><div>{NIGHTS.map(n => <i key={n}>{n}</i>)}<b key={at} className={i === at ? 'o-sold' : 'o-shut'} style={{ left: `${a / 14 * 100}%`, width: `${(b - a) / 14 * 100}%` }}>{i === at ? 'Booked' : 'Closed'}</b></div></div>)}</div>
    <p className="small" aria-live="polite">Booked on {at ? WHERE[at] : 'your own page'}, closed on the other two. Other platforms can take a few hours to read our calendar.</p></div>;
}

/** The same choice an owner gets on Today, with made-up numbers. */
function StayOrRent() {
  const [rent, setRent] = useState(false), [when, amount] = rent ? ['December 20 to 27', 20160] : ['May 10 to 17', 9135];
  return <div className="o-cal"><div className="o-pick" role="group" aria-label="Which week?"><button type="button" aria-pressed={!rent} onClick={() => setRent(false)}>A week in May</button><button type="button" aria-pressed={rent} onClick={() => setRent(true)}>Christmas week</button></div>
    <div aria-live="polite" className="o-week" key={when}><small>Example</small><b>{when}</b><p>Guests would bring you about {usd(amount)}.</p><p className="o-big">{rent ? 'A good week to rent' : 'A good week for you'}</p></div></div>;
}

const Slip = ({ children, note }: { children: ReactNode; note?: string }) => <div className="o-slip"><small>Example</small><div>{children}</div>{note && <p className="small">{note}</p>}</div>;
const TOOLS: [string, string, ReactNode][] = [
  ['We write your page with you', 'Paste your Airbnb or Vrbo listing, or answer a few short questions. AI drafts your page, your house rules and tips for your guests. You read it and change what you like, and nothing is saved until you say so.',
    <Slip key="14"><p className="small">You say</p><p>“You see the bay as soon as you walk in.”</p><p className="small">Your page says</p><p className="o-note">The bay is the first thing you see.</p><span className="o-chip">Save these words</span></Slip>],
  ['Know what to charge', 'Suggestions for the seasons and holidays, each with its reason, worked out from your own calendar. You choose. No price changes by itself. It also shows what to charge on Airbnb or Vrbo so you keep the same amount.',
    <Slip key="1"><b>Thanksgiving week</b><p>No rate of its own yet.</p><p className="o-big"><s>{usd(1450)}</s> {usd(1750)}</p><span className="o-chip">Use {usd(1750)}</span></Slip>],
  ['Your own guests are free', 'Send your link to friends, family or guests from past years. When they book, we take nothing, that time or the next. They pay you directly, the way you choose, so the money never waits with us and there is no card charge.',
    <Slip key="9"><p className="o-ln"><span>Booked through your link</span><span>{usd(7600)}</span></p><p className="o-ln"><span>Our fee</span><span>None</span></p></Slip>],
  ['Paid to your bank', 'Guests who find your home here pay by card, and the money goes to your US or Canadian bank account after they arrive. Every stay shows what the guest paid, each fee and what you keep.',
    <Slip key="5"><p className="o-ln"><span>Guest paid</span><span>{usd(7600)}</span></p><p className="o-ln"><span>Our fee, at 10%</span><span>{usd(760)}</span></p><p className="o-ln"><span>Card charge</span><span>{usd(220)}</span></p><p className="o-ln o-tot"><span>To your bank</span><span>{usd(6620)}</span></p></Slip>],
  ['Replies written for you', 'A guest asks a question and a reply is ready in moments, from what you have told us about your home. Read it, change anything you like, and tap to send. Nothing goes out without you.',
    <Slip key="10"><p>“Is there a crib?”</p><p className="o-note">Hi Ana, yes, there is one in the hall closet.</p><span className="o-chip">Send it</span></Slip>],
  ['See your home from far away', 'Your cleaner or manager can send a few photos after a stay, or any time. You see that everything is fine, or what needs fixing. It works for homes you never rent too. Only you, whoever sent them and our small team can open them.',
    <Slip key="11"><b>Photos from the home</b><p>Everything is fine. The terrace plants are watered.</p><p className="small">Sent today, by your cleaner</p></Slip>],
];
/** Also built, one line each, behind a closed row so the page stays short. */
const ALSO: [string, string][] = [
  ['Ask, and it is done', 'Type “Close the second week of May” and tap yes. AI answers questions about your stays too.'],
  ['Open weeks', 'We point out free dates while there is still time to fill them, or to go yourselves.'],
  ['Gifts', 'Give a stay to family or a friend. They get their own page, with nothing to pay and no price.'],
  ['A page for each guest', 'The price, the Wi-Fi and your favorite places. Door codes show only once they have paid, close to arrival.'],
  ['Guests who come back', 'After a direct stay they can ask for the same week next year, or pass your home on to a friend.'],
  ['One checklist', 'Every stay gets the same jobs, wherever it was booked. Your cleaner or local manager gets a simple page with only their dates and jobs.'],
  ['Emails that send themselves', 'One before guests arrive and one before they leave, in your words. You read them once and turn them on.'],
  ['An agreement and a deposit', 'If you want them. Guests who book here sign your rental agreement on their page. When a guest finds you here and pays by card, we can keep that card for damage.'],
  ['Your own calendar', 'See your home’s schedule in Google, Apple or Outlook. It never shows a name or an amount.'],
  ['Real reviews', 'Only someone who booked here and stayed can write one. You can answer each one.'],
  ['Travel advisors', 'They can book for their clients. You decide the commission, if any.'],
  ['The year in one file', 'What each stay brought in, every fee and the costs you added, ready for your accountant.'],
];
/** Everything we charge. The 10% is the default in 0021_our_fee.sql. */
const COST: [string, string, string][] = [
  ['A guest finds your home here', '10%', 'They pay by card. The card company’s charge, about 3%, comes off too. If they come back within 12 months of first asking, it is 10% again. After that they are your guest, and free.'],
  ['A guest you send', 'Free', 'They pay you directly, by bank transfer, Zelle, Interac or your own card link.'],
  ['Airbnb, Vrbo and other sites', 'Free', 'You pay only what those sites charge.'],
  ['Joining, the tools and the community', 'Free', 'No monthly fee.'],
];
/** The two halves of what an owner gets, with the best of each. */
const PARTS: { to: string; name: string; say: string; more: string; list: [string, string][] }[] = [
  { to: '#renting', name: 'Your home', say: 'Use it, rent it, or both. We help you do each at the right time.', more: 'See how it works', list: [
    ['Use it or rent it?', 'See which weeks are best for you, and which are best to rent.'],
    ['Set up without the work', 'Paste your listing and AI drafts your page. You check it.'],
    ['Know what to charge', 'Price ideas for busy and quiet weeks. You decide.'],
    ['One calendar', 'Direct, Airbnb and Vrbo stays, all together.'],
    ['Give a stay as a gift', 'Send friends or family a page with nothing to pay.'],
    ['See what you keep', 'What each stay paid, every fee, and what is left for you.'],
  ] },
  { to: '#community', name: 'Your community', say: 'Meet the people who own here too. Guests never see it.', more: 'See the community', list: [
    ['See who is in Cabo', 'Know which friends are here when you are.'],
    ['Plan something together', 'A dinner, a boat day, a morning walk.'],
    ['Find your neighbors', 'Make friends with owners in your building.'],
    ['Find good local help', 'Cleaners, repairs, chefs and drivers other owners use.'],
    ['Stay as private as you like', 'You choose who sees your profile and your dates.'],
  ] },
];
const CLUB: [string, string][] = [
  ['Know your neighbors', 'A profile for one person or a couple. Owners who know your unit can find you, if you allow it.'],
  ['See who is in town', 'Share your dates with friends, with every owner, or with nobody.'],
  ['Plan something', 'A dinner, a boat day, a morning walk. Say who can come and see who will.'],
  ['Find good local help', 'A list of cleaners, repair people, chefs and drivers that owners here use themselves. You hire them directly.'],
  ['Ask people who know', 'Rooms for local tips, home care and renting.'],
];
const STEPS: [string, string][] = [
  ['Tell us about your home', 'A few minutes, and you can stop and come back.'],
  ['Show us it is yours', 'One document. Only you and our small team can open it, and we delete it once we have decided.'],
  ['Come in', 'We look at every home ourselves. Once you are approved, the community opens and AI helps you set up your home.'],
];

/** For someone who would rather talk before they apply. */
function Ask() {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(''), [token, setToken] = useState(''), [attempt, setAttempt] = useState(0);
  const failed = useCallback(() => setError('The check that you are a person did not load. Please refresh the page.'), []);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k) ?? '');
    setBusy(true); setError('');
    try { await store.apply({ name: t('name'), email: t('email'), place: t('place'), wants: 'both', note: t('note') }, token); setSent(t('email')); } catch (x) { setError(errorText(x)); setToken(''); setAttempt(n => n + 1); }
    setBusy(false);
  };
  return <section className="band g-write" id="write"><div className="in"><div><h2>Rather ask first?</h2><p>Write to us about your home, fees or anything else. We read every note and reply by email.</p></div>
    <div className="sum">{sent ? <Done><h3 role="status">Thank you</h3><p>{store.demo ? 'In this preview your note stays in this browser.' : `Your note is with us. We will reply to ${sent}.`}</p></Done> : <form onSubmit={submit}>
      <label>Name<input name="name" autoComplete="name" maxLength={120} required /></label>
      <label>Email<input name="email" type="email" autoComplete="email" maxLength={200} required /></label>
      <label>Where is the home?<select name="place" required defaultValue=""><option value="" disabled>Choose one</option>{PROPERTIES.map(p => <option key={p.id}>{p.full}</option>)}<option>Somewhere else in Cabo</option></select></label>
      <label>Your question<textarea name="note" rows={3} maxLength={2000} required /></label>
      {!store.demo && <Turnstile key={attempt} onToken={setToken} onFail={failed} />}
      <button disabled={busy || (!store.demo && !token)}>{busy ? 'Sending…' : 'Send'}</button><p className="err" role="alert">{error}</p>
    </form>}</div></div></section>;
}

export function Owners({ sites }: { sites?: SiteData[] | null }) {
  const site = useSites(sites)[0], shots = site ? homeOf(site.settings).photos : [], shot = (re: RegExp, n: number) => shots.find(p => re.test(p.name)) ?? shots[n];
  return <>
    <Demo /><Header clear={shots.length > 0} links={[['/', 'Homes'], ['#renting', 'Renting'], ['#cost', 'Cost'], ['#community', 'Community'], ['/join', 'Join']]} signin />
    <main className="owners">
      <section className={`o-hero ${shots.length ? '' : 'o-bare'}`}><div className="o-art"><Photo shot={shot(/terrace/i, 0)} alt="" eager /></div><div className="o-say"><p className="where">For owners at {PROPERTIES.map(p => p.name).join(' and ')}</p><h1>Your home and your community, in one place</h1>
        <p>Know when to use your home and when to rent it. Rent it here, on Airbnb, on Vrbo, or all three. And get to know the other owners.</p><div className="o-acts"><Link className="btn" href="/join">Ask to join</Link><a className="btn ghost" href="#renting">See how it works</a></div></div></section>

      <section className="band o-two"><div className="in"><h2>What you get</h2><div>{PARTS.map(p => <a key={p.to} href={p.to}><h3>{p.name}</h3><p>{p.say}</p><ul>{p.list.map(([t, d]) => <li key={t}><b>{t}</b>{d}</li>)}</ul><span>{p.more}</span></a>)}</div></div></section>

      <section className="band o-one" id="renting"><div className="in"><div><h2>Stay, or rent?</h2><p className="g-lead">Go when it is quiet and rent when it is busy. Pick any dates and see what guests would bring you, with a quieter week nearby if there is one. Then hold the dates for yourself, or leave them open.</p></div><StayOrRent /></div></section>

      <section className="band o-one"><div className="in"><div><h2>Rent it here, there or both</h2><p className="g-lead">Guests can book with you directly on this site. Already on Airbnb or Vrbo? Keep them, and run those stays from here too, free. A stay booked in one place closes those nights in the others. We show you how to connect them, step by step.</p><p>You stay in charge of your home. We make the tools. You, or the people you choose, do the cleaning and repairs.</p></div><OneCalendar /></div></section>

      <section className="band o-cost" id="cost"><div className="in"><h2>What it costs</h2><dl>{COST.map(([t, n, d]) => <div key={t}><dt>{t}</dt><dd><b>{n}</b>{d}</dd></div>)}</dl></div></section>

      <Savings />

      <section className="band o-tools"><div className="in"><h2>Less to do, more to keep</h2>
        {TOOLS.map(([t, d, slip]) => <article key={t}><div><h3>{t}</h3><p>{d}</p></div>{slip}</article>)}
        <details className="o-also"><summary>{ALSO.length} more things it does</summary><dl>{ALSO.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></details>
        <div className="o-end"><p className="small">Examples, with made-up numbers. Our 10% is real: it is all we charge, and only when a guest finds your home here.</p><Link className="btn" href="/join">Ask to join</Link></div></div></section>

      <section className="o-club" id="community"><div className="o-pic"><Photo shot={shot(/pool/i, 1)} alt="" /></div><div className="o-in"><p className="where">Owners only</p><h2>A private community</h2><p>Guests never see it. Every owner here has shown us their home is theirs. We run it, and can see and remove what is posted.</p>
        <dl>{CLUB.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
        <p>Never rent your home? You are just as welcome.</p><Link className="btn" href="/join?wants=community">Join the community only</Link></div></section>

      <section className="band o-steps"><div className="in"><h2>How to join</h2><ol>{STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
        <div className="o-end"><p>There is nothing to pay to join. We take 10% only when a guest finds your home here. Your own guests, and stays from Airbnb and Vrbo, are free of our fee.</p><Link className="btn" href="/join">Ask to join</Link></div></div></section>
      <Ask />
    </main>
    <Footer note={PROPERTIES.map(p => p.note).join(' ')} />
  </>;
}
