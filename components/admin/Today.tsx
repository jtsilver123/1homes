import { OPEN } from '@/lib/phase';
import { Coming4 } from './Calendar';
import { useEffect, useState, type FormEvent } from 'react';
import { bestWeeks, stayOrRent, type Week } from '@/lib/advice';
import { byStay, dueNow, jobs } from '@/lib/checklist';
import { hereNow, type Club } from '@/phase2/lib/community';
import { errorText, fmt, people, usd } from '@/lib/format';
import { paysOwner } from '@/lib/found';
import { dayOf, sentAmount } from '@/lib/howtopay';
import { kept } from '@/lib/money';
import { add, nights, today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import { community } from '@/phase2/store/community';
import type { Booking, Guide, Settings } from '@/lib/types';
import { Arrived } from './Arrived';
import { Moment } from './Advice';
import { Asks } from './Bookings';
import { wroteTo } from './Messages';
import { Rule, RuleAgain, WhoseGuest } from './Found';
import { LastCheck, Wrong, useChecks } from './HomeCheck';
import { Stays } from './Checklist';
import { Ready, missing } from './Ready';
import { More, clashesOf, reveal, type Tab, requestsOf, sourceOf, sum, thanked, type ViewProps, hasFee } from './shared';

export const OWNER_STAY = 'Owner stay';
const day = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });
const soon = (d: string, now: string) => { const n = nights(now, d); return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : n < 7 ? `on ${fmt(d, { weekday: 'long' })}` : `on ${fmt(d)}`; };

/** The first thing an owner sees: is everything all right, and is there anything to do? */
export function Today(p: ViewProps) {
  const { bookings, channels, tasks, done, act, edit, go, mine, club, social } = p, now = today();
  const [how, setHow] = useState(() => !knows(false)), checks = useChecks(p), gap = useGap(p);
  const sold = bookings.filter(b => b.status === 'confirmed'), inside = sold.find(b => b.checkin <= now && b.checkout > now), next = sold.find(b => b.checkin > now);
  const us = bookings.find(b => b.status === 'blocked' && b.name === OWNER_STAY && b.checkin <= now && b.checkout > now);
  const due = dueNow(jobs(bookings, tasks, done), now).filter(j => !thanked(j)), open = requestsOf(bookings), wrote = wroteTo(p, open.map(b => b.id)).length, asks = open.length + wrote, twice = clashesOf(bookings).length, owing = unpaid(bookings, now, p.settings).length, wait = asks + twice;
  // One thing at a time, the most pressing first.
  const need = twice ? 'Two bookings fall on the same nights.' : asks ? `${asks === 1 ? 'One guest is' : `${asks} guests are`} waiting for ${mine ? 'your' : 'a'} reply.` : checks.open.length ? 'Something at the home needs a look.' : owing ? `${owing === 1 ? 'One payment is' : `${owing} payments are`} still to come.` : due.length ? `${due.length === 1 ? 'One job' : `${due.length} jobs`} to do.` : '';
  const who = (b: Booking) => b.channel ? `${mine ? 'Your' : 'The'} ${sourceOf(b, channels)} guest` : b.name.split(' ')[0] || (mine ? 'Your guest' : 'The guest');
  const first = due.toSorted((a, b) => Number(b.booking.checkout > now) - Number(a.booking.checkout > now)), few = byStay(first).flat().slice(0, 3); // people still to come before tidying up after others
  const own = p.home.status === 'draft' && !!p.home.data.stayOnly, fresh = own || (p.home.status === 'draft' && !bookings.length);
  const lead = wait > 0 && !fresh; // someone is waiting, so that is the headline
  const { photos } = homeOf(p.home.data), cover = photos.find(x => /terrace/i.test(x.name)) ?? photos[0];
  const leaving = sold.find(b => b.checkout === now);
  const state = us ? mine ? 'You are at home in Cabo' : 'The owners are at home' : inside ? `${who(inside)} is at the home until ${soon(inside.checkout, now).replace(/^on /, '')}` : leaving ? `${who(leaving)} leaves today` : `${mine ? 'Your' : 'The'} home is empty`;
  const gaps = missing(p.home, channels, p.owners).length, month = now.slice(0, 7), earned = sum(sold.filter(b => b.checkin.startsWith(month)), kept);
  const rest = <>
    {mine && !fresh && !lead && how && <How done={() => setHow(knows())} />}
    {!fresh && <Coming4 {...p} />}
    {next && TOLD.some(([k]) => next.trip?.[k]) && <NextGuest b={next} p={p} who={who(next)} now={now} />}
    {!fresh && <Ready {...p} />}
    <Moment {...p} />
    {mine && (own ? <><h2>Your next trip</h2><div className="card"><Coming {...p} /></div></> : <More title="Keep dates for us" hint="Tell us when you are coming, and see good weeks"><Coming {...p} /></More>)}
    <LastCheck {...p} checks={checks} />
    {club && <More title="The owners’ community" hint="Who is in Cabo, and what is coming up"><Circle open={() => social()} /></More>}
    {mine && !p.me.team && !own && !p.home.data.ours && <RuleAgain />}
    {mine && !fresh && !how && <p className="small"><button className="link" onClick={() => { setHow(true); scrollTo(0, 0); }}>How this works</button></p>}
  </>;
  return <>
    {cover && !lead && <div className="vista"><img src={cover.src} alt="" /></div>}
    <section className="now"><div><h2>{own ? us ? 'You are at home in Cabo' : 'Your home is yours alone' : fresh && mine ? 'Welcome. Let’s get your home ready.' : lead ? need.replace(/\.$/, '') : state}</h2>
      <p>{lead && `${state}. `}{own ? 'Guests do not see it.' : p.home.status !== 'live' ? p.home.status === 'paused' ? <>The home is hidden from guests.{p.me.team && <> <button className="link" onClick={() => go('Setup')}>Change who can see it</button></>} </> : `It is not open to guests yet. ${gaps ? `${gaps} ${gaps === 1 ? 'step' : 'steps'} to go. ` : p.me.team ? `It is ready to go live, under Set up, then Settings. ` : 'You have done your part. We look at every home before guests see it, then we open it. '}` : ''}{next ? <>{(inside || us) && 'Next, '}<button className="link" onClick={() => edit(next)}>{inside || us ? who(next).replace(/^(Your|The) /, s => s.toLowerCase()) : who(next)}</button> arrives {soon(next.checkin, now)}{next.guests ? `, ${people(next.guests)}` : ''}.</> : p.home.status === 'live' ? inside ? 'Nobody else is booked yet.' : 'No arrivals booked yet.' : ''} {lead ? '' : need ? <b>{need}</b> : gaps && p.home.status !== 'live' ? '' : gap ? '' : 'Nothing needs you.'}</p></div>
      {!fresh && <button className="fig" onClick={() => go('Bookings')}><b>{usd(earned)}</b><span>{mine ? 'you keep' : 'owner keeps'} from {fmt(now, { month: 'long' })} stays, all booking sites</span></button>}</section>
    {fresh && <Ready {...p} />}
    <Rule {...p} />
    {gap && !fresh && <article className="card nextup"><div><b>{gap.title}</b><p className="small">{gap.why}</p></div><button onClick={() => { go(gap.tab); if (gap.row) reveal(gap.row); }}>Do it now</button></article>}
    <Asks {...p} />
    <WhoseGuest {...p} />
    <Wrong {...p} checks={checks} />
    <Unpaid {...p} />
    {p.home.status === 'live' && p.home.data.sample && <article className="card nextup"><div><b>Guests cannot book yet</b><p className="small">Check {mine ? 'your' : 'the'} price and cancellation terms, then switch it on. It is one short page.</p></div><button className="ghost" onClick={() => go('Rules')}>Turn on booking</button></article>}
    {due.length > 0 && <><h2>To do now</h2><Stays list={few} {...{ now, act, channels, edit }} />{due.length > few.length && <button className="link" onClick={() => go('Checklist')}>See all {due.length} jobs</button>}</>}
    {lead ? <More title="Other things, when you have time" hint="The next four weeks, and small steps">{rest}</More> : rest}
  </>;
}

/** Shown until they say they have it, once in each browser. `knows()` saves that and answers false, which closes it. */
const knows = (save = true) => { try { if (save) { localStorage.setItem('how', '1'); return false; } return !!localStorage.getItem('how'); } catch { return !save; } };
const How = ({ done }: { done(): void }) => <section className="card how1" aria-label="How this works"><h3>How this works</h3><ul>
  <li><b>Today</b> shows what needs you. If nothing does, you are done.</li>
  <li><b>Bookings</b> has every guest, from here, Airbnb and anywhere else you connect, your messages with them, and what they paid.</li>
  <li><b>Dates &amp; prices</b> is where you block nights and set prices.</li>
  <li><b>Set up</b> has your page, your notes for guests and your settings. You do it once, and change it when you like.</li>
  <li><b>Ask</b>, at the top, answers questions in plain words and can do things for you.</li></ul><button onClick={done}>Got it</button></section>;

const TOLD: [keyof Booking['trip'], string][] = [['arriving', 'Landing'], ['occasion', 'Celebrating'], ['wishes', 'Would love']];
/** What the guest told us on their own page. */
export function Told({ b }: { b: Pick<Booking, 'trip'> }) {
  const said = TOLD.filter(([k]) => b.trip?.[k]);
  return said.length ? <dl className="told">{said.map(([k, l]) => <div key={k}><dt>{l}</dt><dd>{b.trip[k]}</dd></div>)}</dl> : null;
}

function NextGuest({ b, p, who, now }: { b: Booking; p: ViewProps; who: string; now: string }) {
  const list = jobs(p.bookings, p.tasks, p.done).filter(j => j.booking.id === b.id), left = list.filter(j => !j.done).length, days = nights(now, b.checkin);
  const said = TOLD.filter(([k]) => b.trip?.[k]).map(([k, l]) => `${l}: ${b.trip[k]}`).join('. ');
  return <article className="card nextup"><div><b>{who}, {day(b.checkin)}</b><p className="small">{days === 1 ? 'Tomorrow' : `In ${days} days`}, for {nights(b.checkin, b.checkout)} nights. {said && `${said}. `}{left ? `${left} of ${list.length} jobs still to do.` : list.length ? 'Every job is done.' : ''}</p></div>
    <button className="ghost" onClick={() => p.edit(b)}>Open the stay</button></article>;
}
/** Guests due within a week who have not paid in full, since they cannot see how to get in until they have. At our own home, every unpaid stay, since nobody else is watching for the money. That stays so once cards are on, for guests who were told to pay directly before. */
const unpaid = (l: Booking[], now: string, S: Settings) => l.filter(b => b.status === 'confirmed' && !b.channel && Number(b.total) > Number(b.paid) && (S.ours || b.checkin <= add(now, 7)) && b.checkout > now);
function Unpaid({ home, bookings, mine, act, edit, me, say, settings }: ViewProps) {
  const now = today(), byCard = (b: Booking) => !b.sent && !!settings.payOnline, all = !!settings.ours && !settings.payOnline, list = unpaid(bookings, now, settings), direct = settings.ours ? list : list.filter(b => paysOwner(b, settings.payOnline));
  const [told, setTold] = useState<Record<string, string>>({}), ids = JSON.stringify(direct.map(b => [b.id, usd(Number(b.total) - Number(b.paid))]));
  // A guest who pays directly taps “I have sent it” on their page. It names the amount, so an old one stops counting once part of it has come.
  useEffect(() => { let off = false; Promise.all((JSON.parse(ids) as [string, string][]).map(async ([id, due]) => { return [id, (await store.letters(id)).find(l => l.from_guest && sentAmount(l.body) === due)?.sent_at ?? '']; })).then(l => { if (!off) setTold(Object.fromEntries(l)); }, () => {}); return () => { off = true; }; }, [ids]);
  const card = (b: Booking) => { const left = Number(b.total) - Number(b.paid), first = b.name.split(' ')[0] || 'The guest', sent = told[b.id], own = paysOwner(b, settings.payOnline); return <article className="card nextup" key={b.id}><div><b>{sent ? `${first} says they sent ${usd(left)}` : <>{first} {b.checkin > now ? `arrives ${soon(b.checkin, now)} and` : 'is here but'} has not paid {b.paid > 0 ? `the last ${usd(left)}` : usd(left)}</>}</b>{!sent && b.pay_by && <p className={`small ${b.pay_by < now ? 'err' : ''}`}>{b.pay_by < now ? `They were asked to pay by ${day(b.pay_by)}. Open the stay to write to them.` : `They have until ${day(b.pay_by)} to pay.`}</p>}<p className="small">{sent ? <>They told {mine ? 'you' : 'the owner'} on {day(dayOf(sent))}. Look in the bank or the app, not only at an email or a picture.</> : <>Until the stay is paid, their page hides how to get in. {own || all ? <>They pay {mine ? 'you' : 'the owner'} directly. When the money arrives, tell us here.</> : byCard(b) ? <>They found the home here, so they pay by card on their own page.</> : <>If they paid {mine ? 'you' : 'the owner'} another way, tell us here.</>}</>}</p></div>
    <div className="acts"><button className="ghost" onClick={() => edit(b)}>Open the stay</button>{(me.team || !byCard(b)) && <Arrived {...{ b, home, act, say }} />}</div></article>; };
  // Only someone who says they have paid, or who arrives within a week, stands on its own.
  const now7 = add(now, 7), late = (b: Booking) => !!b.pay_by && b.pay_by < now, near = list.filter(b => told[b.id] || b.checkin <= now7 || late(b)), later = list.filter(b => !near.includes(b));
  return <>{near.toSorted((a, b) => Number(!!told[b.id]) - Number(!!told[a.id])).map(card)}
    {later.length > 0 && <More title="Still to pay" hint={later.length === 1 ? `${later[0].name}, ${usd(Number(later[0].total) - Number(later[0].paid))}` : `${later.length} guests, ${usd(sum(later, b => Number(b.total) - Number(b.paid)))}`}>{later.map(card)}</More>}</>;
}

/** The one thing a guest would miss: where to write, how to pay, or how to get in. The first that is empty, with one button. */
function useGap({ home, bookings, settings, mine, main }: ViewProps) {
  const [g, setG] = useState<Guide>(), now = today(), soonest = bookings.find(b => b.status === 'confirmed' && !b.channel && b.checkin >= now && b.checkin <= add(now, 14));
  useEffect(() => { store.guide(home.id).then(setG, () => {}); }, [home.id, bookings]);
  if (home.status !== 'live' || settings.sample || !mine) return;
  if (!settings.contactEmail) return { title: 'Add a contact email', why: 'Without one, guests get no email from us.', tab: 'Rules' as Tab };
  if (!g) return;
  if (settings.ours && !settings.payOnline && !g.pay) return { title: 'Say how guests pay you', why: main ? 'Zelle, Venmo or your bank. Do this before you say yes to a guest, so their page can tell them. About 2 minutes.' : 'The main owner does this, before you say yes to a guest.', tab: 'Payouts' as Tab, row: 'pay-words' };
  if (soonest && (!g.address || !g.entry)) return { title: `${soonest.name.split(' ')[0] || 'Your guest'} arrives ${soon(soonest.checkin, now)} and cannot see how to get in`, why: 'Write the address, the door code and whom to call. Every guest after them sees it too.', tab: 'Welcome' as Tab };
}
export const copyPage = async (b: Pick<Booking, 'guest_key'>, say: ViewProps['say']) => { try { await navigator.clipboard.writeText(`${location.origin}/stay/${b.guest_key}`); say('Copied. Send it to this guest only.'); } catch { say('Copy was blocked by the browser.', true); } };

const range = (a: string, b: string) => `${fmt(a, { month: 'long', day: 'numeric' })} to ${a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(8)) : fmt(b, { month: 'long', day: 'numeric' })}`;
/** Helps an owner choose when to use the home and when to rent it. One step for their own trip: blocks the home on every channel and, if they like, tells the other owners. */
function Coming({ home, settings: S, bookings, act, say, club, invite }: ViewProps) {
  // Trip dates are shared under a profile, so there is nothing to choose without one.
  const [known, setKnown] = useState(false);
  useEffect(() => { if (club) community.load().then(c => setKnown(!!c?.profile), () => {}); }, [club]);
  const now = today(), mine = bookings.filter(b => b.status === 'blocked' && b.name === OWNER_STAY && b.checkout >= now), [open, setOpen] = useState(false), [from, setFrom] = useState(''), [to, setTo] = useState('');
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget), checkin = String(d.get('in')), checkout = String(d.get('out')), tell = String(d.get('to') ?? 'me') as 'me' | 'friends' | 'owners';
    const ok = await act(() => store.insert({ home: home.id, status: 'blocked', checkin, checkout, guests: null, name: OWNER_STAY, email: '', phone: '', notes: '', total: 0, paid: 0, channel: null, fee_pct: 0 }), 'Done. These dates are yours. Other booking sites can take a few hours to show it.');
    if (!ok) return;
    setOpen(false); setFrom(''); setTo('');
    if (tell !== 'me') try { await community.addVisit({ arrive: checkin, leave: checkout, to: tell }); say(`Your dates are held, and ${tell === 'friends' ? 'your friends' : 'other owners'} can see you are coming.`); } catch (x) { say(`Your dates are held, but other owners were not told. ${errorText(x)}`, true); }
  };
  const pct = Number(home.direct_pct), best = S.sample && !store.demo ? null : bestWeeks(S, pct, bookings, now), pick = from && to && to > from ? stayOrRent(S, pct, bookings, from, to, now) : null, priced = !S.stayOnly && (!S.sample || store.demo), plan = (w?: Week) => { setFrom(w?.from ?? ''); setTo(w?.to ?? ''); setOpen(true); };
  return <div className="stay">
    {mine.map(b => <p key={b.id}>{b.checkin <= now ? 'You are here until' : 'You are coming on'} {day(b.checkin <= now ? b.checkout : b.checkin)}{b.checkin > now && `, for ${nights(b.checkin, b.checkout)} nights`}.</p>)}
    {!open ? <>
      <p>{S.stayOnly ? 'Tell us when you are coming, and we keep it on your calendar.' : 'Go when it is quiet, and rent when it is busy.'}</p>
      {!S.stayOnly && !priced && <p className="small">Set your nightly price first. Then we can show good weeks to stay and to rent.</p>}{priced && best && <><div className="pickweek"><p><b>A good week for you</b>{range(best.stay.from, best.stay.to)}<span className="small">Guests would bring you about {usd(best.stay.worth)}, the least of the free weeks.</span></p><button className="ghost" onClick={() => plan(best.stay)}>Go then</button></div>
        <div className="pickweek"><p><b>A good week to rent</b>{range(best.rent.from, best.rent.to)}<span className="small">Guests would bring you about {usd(best.rent.worth)}.</span></p>{home.status === 'live' && <button className="ghost" onClick={() => invite({ in: best.rent.from, out: best.rent.to })}>Invite someone</button>}</div></>}
      <div className="acts"><button onClick={() => plan()}>Choose my own dates</button></div></>
      : <form className="stack" onSubmit={save}><div className="f"><label>Arriving<input name="in" type="date" required min={now} value={from} onChange={e => setFrom(e.target.value)} /></label><label>Leaving<input name="out" type="date" required min={from ? add(from, 1) : now} value={to} onChange={e => setTo(e.target.value)} /></label></div>
        <div className="verdict" aria-live="polite">{!pick ? priced && <p className="small">Choose your dates and we’ll show what they would bring from guests.</p> : !pick.free ? <p><b>Some of these nights are taken.</b> {pick.nearest ? <>The closest free dates are {range(pick.nearest.from, pick.nearest.to)}. <button type="button" className="link" onClick={() => plan(pick.nearest)}>Use those dates</button></> : 'Please choose other dates.'}</p> : priced && <>
          <p>If guests booked these nights instead, you would keep about <b>{usd(pick.worth)}</b>.{pick.why && ` They fall in a busy time: ${pick.why}.`}</p>
          {pick.quieter ? <p>{range(pick.quieter.from, pick.quieter.to)} would give up only about <b>{usd(pick.quieter.worth)}</b>. <button type="button" className="link" onClick={() => plan(pick.quieter)}>Use those dates</button></p> : !pick.why && <p>That is as quiet as it gets around then, so it’s a good time to go.</p>}</>}</div>
        {club && known && <label>Who can see you’ll be in Cabo<select name="to" defaultValue="me"><option value="me">Nobody</option><option value="friends">My friends</option><option value="owners">Every owner here</option></select></label>}
        <div className="acts"><button disabled={!!pick && !pick.free}>Keep these dates for me</button><button type="button" className="ghost" onClick={() => setOpen(false)}>Not now</button></div></form>}
    {priced && (open ? pick?.free : best) && <p className="small">This uses your own rates{hasFee(home) && ', less our fee'}. It assumes a guest books every night on this site. Card charges are not included.</p>}
  </div>;
}

/** A glimpse of the owners' community, so it is there whether they are in Cabo or not. */
function Circle({ open }: { open(): void }) {
  const [c, setC] = useState<Club | null>();
  useEffect(() => { community.load().then(setC, () => setC(null)); }, []);
  if (!c) return null;
  const now = today(), names = [...new Set(c.visits.filter(v => (!v.profile || v.profile !== c.profile?.id) && hereNow(v, now)).map(v => v.who?.name ?? '').filter(Boolean))], e = c.events.find(e => !e.cancelled);
  return <div><p>{names.length ? `In Cabo now: ${names.slice(0, 3).join('; ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}.` : 'Nobody has said they are in Cabo right now.'}</p>{e && <p>Coming up: {e.title}, {fmt(e.starts.slice(0, 10), { weekday: 'long', month: 'long', day: 'numeric' })}.</p>}<div className="acts"><button className="ghost" onClick={open}>Open the community</button></div></div>;
}
