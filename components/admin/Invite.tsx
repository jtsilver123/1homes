import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { errorText, fmt, usd } from '@/lib/format';
import { OWN_LINK } from '@/lib/invite';
import { mailto } from '@/lib/messages';
import { add, quote, today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking, Invite as Sent } from '@/lib/types';
import { Pill, Sure, active, dates, type ViewProps } from './shared';

const stayLink = (b: Pick<Booking, 'guest_key'>) => `${location.origin}/stay/${b.guest_key}`;
const link = (key: string) => `${location.origin}/invite/${key}`;

/** Personal invitations, sent by the owner in their own words from their own email or phone. We send nothing. */
export function Invite({ home, say, asked, bookings, reload, act, edit }: ViewProps) {
  const live = home.status === 'live', name = homeOf(home.data).name, [to, setTo] = useState<'guest' | 'owner'>('guest'), [way, setWay] = useState<'open' | 'special' | 'gift'>(live ? 'special' : 'gift'), [rate, setRate] = useState(''), [list, setList] = useState<Sent[]>([]), [made, setMade] = useState<Sent>(), [error, setError] = useState(''), [busy, setBusy] = useState(false), [from, setFrom] = useState(''), [till, setTill] = useState(''), [who, setWho] = useState('');
  const [sender, setSender] = useState(''); // kept from the last invitation, so it is typed once
  const load = useCallback(async () => { try { const l = await store.invites(home.id); setList(l); const mine = l.find(i => !i.from_stay)?.sender; if (mine) setSender(s => s || mine); return l; } catch (e) { setError(errorText(e)); return []; } }, [home.id]);
  useEffect(() => { load(); }, [load]);
  const [when, setWhen] = useState(false), [terms, setTerms] = useState<number | null>(null);
  useEffect(() => { store.creditTerms().then(setTerms, () => {}); }, []);
  useEffect(() => { if (asked) { setTo('guest'); setWay('special'); setMade(undefined); setGiven(''); setRate(''); setFrom(asked.in ?? ''); setTill(asked.out ?? ''); setWhen(!!asked.in); } }, [asked]);
  // People who booked direct. Airbnb, Vrbo and advisors' guests are theirs to write to.
  const stayed = [...new Map(bookings.filter(b => b.status === 'confirmed' && !b.channel && !b.advisor?.name && b.checkout <= today() && b.name).map(b => [b.email || b.name, b.name.split(' ')[0]])).values()].slice(-6);
  const kind = to === 'owner' ? to : way === 'gift' ? way : to, guest = kind === 'guest', gift = kind === 'gift', S = home.data, page = `${location.origin}/homes/${home.slug}${OWN_LINK}`, free = +home.direct_pct > 0 && ' Anyone who books through your link is your guest, so we take no fee.', gifts = bookings.filter(b => b.gift?.from && b.status === 'confirmed' && b.checkout >= today()), [given, setGiven] = useState('');
  const present = bookings.find(b => b.id === given);
  const give = async (t: (k: string) => string) => {
    const id = await store.insert({ home: home.id, status: 'confirmed', checkin: t('in'), checkout: t('out'), guests: Number(t('guests')) || null, name: t('name'), email: '', phone: '', notes: '', total: 0, paid: 0, channel: null, fee_pct: 0, gift: { from: t('sender'), note: t('note') } });
    await reload(); setGiven(id);
  };
  const giftWords = (b: Booking) => `Hi ${b.name},\n\nWe would like to give you a stay at ${name}, ${fmt(b.checkin)} to ${fmt(b.checkout)}. It is all on your own page:\n\n${stayLink(b)}\n\n${b.gift?.from}`;
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, d = new FormData(f), t = (k: string) => String(d.get(k) ?? '').trim();
    if (!t('in') !== !t('out')) { setError('Add both dates, or leave both blank.'); return; }
    if (clash) { setError(taken(clash)); return; }
    setBusy(true); setError('');
    if (kind === 'gift') { try { await give(t); f.reset(); setFrom(''); setTill(''); setWho(''); setRate(''); } catch (x) { setError(errorText(x)); } setBusy(false); return; }
    try { const key = await store.invite({ kind, home: home.id, sender: t('sender'), name: t('name'), note: t('note'), checkin: t('in') || null, checkout: t('out') || null, ...(guest && t('in') && Number(t('rate')) ? { rate: Number(t('rate')) } : {}) }, guest && from && till ? Number(t('hold')) || undefined : undefined); if (t('hold') !== '') await reload(); setMade((await load()).find(i => i.key === key)); f.reset(); setFrom(''); setTill(''); setWho(''); setRate(''); }
    catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  const taken = (b: Booking) => `${b.status === 'blocked' ? 'You closed' : 'You already have a guest from'} ${dates(b)}. Please choose other dates.`;
  const words = (i: Sent) => i.kind === 'guest' ? `Hi ${i.name},\n\nWe would love to have you at ${name}. Here is your invitation, where you can see dates and book with us direct:\n\n${link(i.key)}\n\n${i.sender}` : `Hi ${i.name},\n\nWe look after our place in Cabo here, and there is a private community of owners too. I thought of you:\n\n${link(i.key)}\n\n${i.sender}`;
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); say('Copied'); } catch { say('Copy was blocked by the browser.', true); } };
  const send = async (text: string) => { try { await navigator.share({ text }); } catch (e) { if ((e as Error).name !== 'AbortError') copy(text); } }, share = (i: Sent) => send(words(i));
  // What the guest would pay for the dates and rate being typed, beside the usual price.
  const both = !!from && !!till && till > from, usual = both ? quote(S, from, till, 1, today(), {}) : null, own = both && Number(rate) >= 1 ? quote(S, from, till, 1, today(), { rate: Number(rate) }) : null;
  const clash = both ? bookings.find(b => (active(b) || b.status === 'conflict') && b.checkin < till && b.checkout > from) : undefined;
  const pays = own && own.error === undefined ? own : usual && usual.error === undefined ? usual : null, wrong = usual?.error;
  const general = `Our place in Cabo, ${name}. You can see the rooms, the open dates and prices, and book with us direct:\n\n${page}`;
  return <><h2>Invite</h2>
    <div className="who" role="group" aria-label="Who are you inviting?">{([['guest', 'A guest, to book', `They stay at ${name}`], ['owner', 'An owner, to join', 'They list a home or join the community']] as const).map(([k, l, why]) => <button key={k} type="button" aria-pressed={to === k} onClick={() => { setTo(k); setMade(undefined); setGiven(''); setError(''); }}><b>{l}</b><span>{why}</span></button>)}</div>
    {to === 'guest' && !present && !made && <fieldset className="opts"><legend className="vh">What would you like to send?</legend>{([['open', 'Link to my home', 'For anyone. It shows your open dates and usual rates'], ['special', 'Personal link', 'For one person. Add a note, and your own dates and rate if you like'], ['gift', 'Gift a stay', 'You choose the dates. They pay nothing']] as const).map(([k, l, why]) => <label key={k} className={way === k ? 'on' : ''}><input type="radio" name="way" checked={way === k} disabled={k !== 'gift' && !live} onChange={() => { setWay(k); setError(''); }} /><span><b>{l}</b><span className="small">{k !== 'gift' && !live ? 'Once this home is live' : why}</span></span></label>)}</fieldset>}
    {present ? <section className="card stack" aria-live="polite"><h3>{present.name}’s gift is ready</h3><p>{dates(present)} is held for them, here and on every linked channel. Nothing shows a price.</p><p className="link-box">{stayLink(present)}</p>
      <div className="acts">{'share' in navigator && <button onClick={() => send(giftWords(present))}>Share</button>}<button className={'share' in navigator ? 'ghost' : ''} onClick={() => copy(stayLink(present))}>Copy link</button><a className="btn ghost" href={mailto('', `A stay at ${name}, for you`, giftWords(present))}>Write an email</a><a className="btn ghost" href={`/stay/${present.guest_key}`} target="_blank" rel="noreferrer">See their page</a><button className="link" onClick={() => setGiven('')}>Done</button></div></section>
    : made ? <section className="card stack" aria-live="polite"><h3>{made.name}’s {made.kind === 'guest' ? 'link' : 'invitation'} is ready</h3>{made.checkin && <p>{fmt(made.checkin)} to {fmt(made.checkout!)}{made.rate ? `, at ${usd(Number(made.rate))} a night` : ', at your usual rates'}.</p>}<p className="link-box">{link(made.key)}</p>
      <div className="acts">{'share' in navigator && <button onClick={() => share(made)}>Share</button>}<button className={'share' in navigator ? 'ghost' : ''} onClick={() => copy(link(made.key))}>Copy link</button><a className="btn ghost" href={mailto('', made.kind === 'guest' ? `Come and stay at ${name}` : 'For your home in Cabo', words(made))}>Write an email</a><a className="btn ghost" href={`/invite/${made.key}?look`} target="_blank" rel="noreferrer">See their page</a><button className="link" onClick={() => setMade(undefined)}>Invite someone else</button></div></section>
      : to === 'guest' && way === 'open' ? <section className="card stack"><h3>Your home’s page</h3><p>Share it with anyone, anywhere. They see the home, the open dates and your usual rates, and ask you for the dates they want.{free}</p><p className="link-box">{page}</p>
        <div className="acts">{'share' in navigator && <button onClick={() => send(general)}>Share</button>}<button className={'share' in navigator ? 'ghost' : ''} onClick={() => copy(page)}>Copy link</button><a className="btn ghost" href={mailto('', `Our place in Cabo, ${name}`, general)}>Write an email</a><a className="btn ghost" href={`/homes/${home.slug}`} target="_blank" rel="noreferrer">See the page</a></div></section>
      : <form className="card stack" key={to} onSubmit={save}>
        <div className="f"><label>Their first name<input name="name" required maxLength={80} value={who} onChange={e => setWho(e.target.value)} /></label><label>Your name<input name="sender" required maxLength={80} value={sender} onChange={e => setSender(e.target.value)} /></label></div>
        {guest && stayed.length > 0 && <p className="small">Stayed with you before: {stayed.map(n => <button type="button" className="link" key={n} onClick={() => setWho(n)}>{n}</button>)}</p>}
        <label>Your note<span className="hint">It shows on their page, just as you write it</span><textarea name="note" rows={3} maxLength={600} placeholder={gift ? 'Happy 40th. Bring your swimsuit and nothing else.' : guest ? 'The whales are here until April. Come and see them from the terrace.' : 'You would like the people here.'} /></label>
        {(guest || gift) && <Maybe fold={guest} open={when} set={setWhen}><div className="f"><label>{gift ? 'Arriving' : 'Arriving'}<input name="in" type="date" required={gift} min={today()} value={from} onChange={e => setFrom(e.target.value)} /></label><label>{gift ? 'Leaving' : 'Leaving'}<input name="out" type="date" required={gift} min={from ? add(from, 1) : today()} value={till} onChange={e => setTill(e.target.value)} /></label>{gift && <label>How many guests<input name="guests" type="number" min="1" max={S.maxGuests} /></label>}
          {guest && <><label>Your price a night, $<input name="rate" type="number" disabled={!both} min="1" max="100000" step="1" inputMode="numeric" placeholder={!both ? 'Choose dates first' : usual && usual.error === undefined ? `Usually ${Math.round(usual.room / usual.nights)}` : ''} value={rate} onChange={e => setRate(e.target.value)} /></label><label>Keep these dates for them<select name="hold" defaultValue="" disabled={!both}><option value="">No, leave them open</option><option value="3">For 3 days</option><option value="7">For a week</option><option value="14">For two weeks</option></select></label></>}</div>{guest && <p className="small">Your price works only for these dates. Without one, they pay your usual rates.</p>}</Maybe>}
        {clash && <p className="err" role="alert">{taken(clash)}</p>}
        {guest && both && !clash && (wrong ? <p className="err">{wrong}</p> : pays && <p className="pays" aria-live="polite"><b>They pay {usd(pays.total)}</b> for {pays.nights} {pays.nights === 1 ? 'night' : 'nights'}, with {usd(pays.cleaning)} cleaning{pays.tax > 0 ? ' and taxes' : ''}.{own && own.error === undefined && usual && usual.error === undefined && usual.total !== own.total ? ` Usually ${usd(usual.total)}, which they do not see.` : ''}</p>)}
        <p className="small">{gift ? 'The dates are held as soon as you make it, and cleaning goes on your checklist as usual. It stays out of your earnings.' : guest ? 'Please invite only people you know, or who booked with you direct. Airbnb and Vrbo do not let you invite their guests here.' + (free || '') : <>Our team confirms each owner and looks at every home before it goes live.{terms ? ` When their home’s first stay paid for here is paid out, you get ${usd(terms)} in credit with us. It comes off our fee on your direct stays until it is used up.` : ''}</>}</p>
        <p className="err" role="alert">{error}</p><div className="acts"><button disabled={busy}>{busy ? 'Making it…' : gift ? 'Give this stay' : guest ? 'Make the link' : 'Make the invitation'}</button></div></form>}
    {gifts.length > 0 && <><h2>Gifted stays</h2><div className="card">{gifts.map(b => <div className="line" key={b.id}><span><b>{b.name}</b> <span className="small">{dates(b)}</span></span><span className="acts"><button className="link" aria-label={`Copy the link for ${b.name}’s gift`} onClick={() => copy(stayLink(b))}>Copy link</button><button className="link" onClick={() => edit(b)}>Open</button><Sure label="Take back" say={`Take back ${b.name}’s gift`} ask="Their page will say it is off, and the dates open up." yes="Take it back" go={() => act(() => store.update(b.id, { status: 'cancelled' }), 'Taken back')} /></span></div>)}</div></>}
    {list.length > 0 && <><h2>Sent</h2><div className="card">{list.map(i => <div className="line" key={i.key}><span><b>{i.name}</b> <span className="small">{i.from_stay ? `from ${i.sender}, who stayed` : i.kind === 'guest' ? i.checkin ? `${fmt(i.checkin)} to ${fmt(i.checkout!)}${i.rate ? ` at ${usd(Number(i.rate))} a night` : ''}` : 'as a guest' : 'as an owner'}, made {new Date(i.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Mazatlan' })}</span></span>
      <span className="acts"><Pill kind={i.used_at ? 'good' : ''}>{i.used_at ? i.kind === 'guest' ? 'Asked for dates' : 'Asked to join' : i.opened_at ? 'Opened' : 'Not opened yet'}</Pill><button className="link" aria-label={`Copy the link for ${i.name}`} onClick={() => copy(link(i.key))}>Copy link</button><Sure label="Turn off link" say={`Turn off the link for ${i.name}`} ask="It will stop working." yes="Turn it off" go={async () => { try { await store.withdraw(i.key); await reload(); if (made?.key === i.key) setMade(undefined); await load(); say('The link is off'); } catch (e) { say(errorText(e), true); } }} /></span></div>)}</div></>}
  </>;
}

/** Dates and a price are extra for a link, but the whole point of a gift. */
const Maybe = ({ fold, open, set, children }: { fold: boolean; open: boolean; set(o: boolean): void; children: ReactNode }) => fold ? <details className="fold" open={open} onToggle={e => set(e.currentTarget.open)}><summary>Add dates or a special price</summary>{children}</details> : <>{children}</>;
