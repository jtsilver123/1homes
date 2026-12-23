import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errorText, fmt } from '@/lib/format';
import { mailto } from '@/lib/messages';
import { today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking, Invite as Sent } from '@/lib/types';
import { Empty, Pill, Sure, dates, type ViewProps } from './shared';

const stayLink = (b: Pick<Booking, 'guest_key'>) => `${location.origin}/stay/${b.guest_key}`;
const link = (key: string) => `${location.origin}/invite/${key}`;

/** Personal invitations, sent by the owner in their own words from their own email or phone. We send nothing. */
export function Invite({ home, say, asked, bookings, reload, act, edit }: ViewProps) {
  const live = home.status === 'live', name = homeOf(home.data).name, [kind, setKind] = useState<Sent['kind'] | 'gift'>(live ? 'guest' : 'gift'), [list, setList] = useState<Sent[]>([]), [made, setMade] = useState<Sent>(), [error, setError] = useState(''), [busy, setBusy] = useState(false), [from, setFrom] = useState(''), [till, setTill] = useState(''), [who, setWho] = useState('');
  const load = useCallback(async () => { try { const l = await store.invites(home.id); setList(l); return l; } catch (e) { setError(errorText(e)); return []; } }, [home.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (asked) { setKind('guest'); setMade(undefined); setFrom(asked.in ?? ''); setTill(asked.out ?? ''); } }, [asked]);
  // People who booked direct. Airbnb, Vrbo and advisors' guests are theirs to write to.
  const stayed = [...new Map(bookings.filter(b => b.status === 'confirmed' && !b.channel && !b.advisor?.name && b.checkout <= today() && b.name).map(b => [b.email || b.name, b.name.split(' ')[0]])).values()].slice(-6);
  const guest = kind === 'guest', gift = kind === 'gift', gifts = bookings.filter(b => b.gift?.from && b.status === 'confirmed' && b.checkout >= today()), [given, setGiven] = useState('');
  const present = bookings.find(b => b.id === given);
  const give = async (t: (k: string) => string) => {
    const id = await store.insert({ home: home.id, status: 'confirmed', checkin: t('in'), checkout: t('out'), guests: Number(t('guests')) || null, name: t('name'), email: '', phone: '', notes: '', total: 0, paid: 0, channel: null, fee_pct: 0, gift: { from: t('sender'), note: t('note') } });
    await reload(); setGiven(id);
  };
  const giftWords = (b: Booking) => `Hi ${b.name},\n\nWe would like to give you a stay at ${name}, ${fmt(b.checkin)} to ${fmt(b.checkout)}. It is all on your own page:\n\n${stayLink(b)}\n\n${b.gift?.from}`;
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, d = new FormData(f), t = (k: string) => String(d.get(k) ?? '').trim();
    if (!t('in') !== !t('out')) { setError('Add both dates, or leave both blank.'); return; }
    setBusy(true); setError('');
    if (kind === 'gift') { try { await give(t); f.reset(); setFrom(''); setTill(''); setWho(''); } catch (x) { setError(errorText(x)); } setBusy(false); return; }
    try { const key = await store.invite({ kind, home: home.id, sender: t('sender'), name: t('name'), note: t('note'), checkin: t('in') || null, checkout: t('out') || null }, guest && from && till ? Number(t('hold')) || undefined : undefined); if (t('hold') !== '') await reload(); setMade((await load()).find(i => i.key === key)); f.reset(); setFrom(''); setTill(''); setWho(''); }
    catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  const words = (i: Sent) => i.kind === 'guest' ? `Hi ${i.name},\n\nWe would love to have you at ${name}. Here is your invitation, where you can see dates and book with us direct:\n\n${link(i.key)}\n\n${i.sender}` : `Hi ${i.name},\n\nWe look after our place in Cabo here, and there is a private community of owners too. I thought of you:\n\n${link(i.key)}\n\n${i.sender}`;
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); say('Copied'); } catch { say('Copy was blocked by the browser.', true); } };
  const send = async (text: string) => { try { await navigator.share({ text }); } catch (e) { if ((e as Error).name !== 'AbortError') copy(text); } }, share = (i: Sent) => send(words(i));
  return <><h2>Invite someone</h2><p className="lead">Ask someone to stay, give them a stay, or bring in another owner. Each gets a personal page with your words on it. You send the link yourself, by text, WhatsApp or email.</p>
    {present ? <section className="card stack" aria-live="polite"><h3>{present.name}’s gift is ready</h3><p>{dates(present)} is held for them, here and on every linked channel. Nothing shows a price.</p><p className="link-box">{stayLink(present)}</p>
      <div className="acts">{'share' in navigator && <button onClick={() => send(giftWords(present))}>Share</button>}<button className={'share' in navigator ? 'ghost' : ''} onClick={() => copy(stayLink(present))}>Copy link</button><a className="btn ghost" href={mailto('', `A stay at ${name}, for you`, giftWords(present))}>Write an email</a><a className="btn ghost" href={`/stay/${present.guest_key}`} target="_blank" rel="noreferrer">See their page</a><button className="link" onClick={() => setGiven('')}>Done</button></div></section>
    : made ? <section className="card stack" aria-live="polite"><h3>{made.name}’s invitation is ready</h3><p className="link-box">{link(made.key)}</p>
      <div className="acts">{'share' in navigator && <button onClick={() => share(made)}>Share</button>}<button className={'share' in navigator ? 'ghost' : ''} onClick={() => copy(link(made.key))}>Copy link</button><a className="btn ghost" href={mailto('', made.kind === 'guest' ? `Come and stay at ${name}` : 'For your home in Cabo', words(made))}>Write an email</a><a className="btn ghost" href={`/invite/${made.key}`} target="_blank" rel="noreferrer">See their page</a><button className="link" onClick={() => setMade(undefined)}>Invite someone else</button></div></section>
      : <form className="card stack" onSubmit={save}>
        <fieldset className="opts two"><legend className="vh">Who are you inviting?</legend>{([['guest', 'A guest', live ? `To stay at ${name} and book direct` : 'Once this home is live'], ['gift', 'Gift a stay', 'Your dates, your treat. They pay nothing'], ['owner', 'Another owner', 'To list their home, or join the community']] as const).map(([k, l, why]) => <label key={k} className={kind === k ? 'on' : ''}><input type="radio" name="kind" checked={kind === k} disabled={k === 'guest' && !live} onChange={() => setKind(k)} /><span><b>{l}</b><span className="small">{why}</span></span></label>)}</fieldset>
        <div className="f"><label>Their first name<input name="name" required maxLength={80} value={who} onChange={e => setWho(e.target.value)} /></label><label>From<input name="sender" required maxLength={80} placeholder="Ana and Alex" /></label></div>
        {guest && stayed.length > 0 && <p className="small">Stayed with you before: {stayed.map(n => <button type="button" className="link" key={n} onClick={() => setWho(n)}>{n}</button>)}</p>}
        <label>Your note<span className="hint">It shows on their page, just as you write it</span><textarea name="note" rows={3} maxLength={600} placeholder={gift ? 'Happy 40th. Bring your swimsuit and nothing else.' : guest ? 'The whales are here until April. Come and see them from the terrace.' : 'You would like the people here.'} /></label>
        {(guest || gift) && <div className="f"><label>{gift ? 'Arriving' : 'Suggest arriving (optional)'}<input name="in" type="date" required={gift} min={today()} value={from} onChange={e => setFrom(e.target.value)} /></label><label>Leaving<input name="out" type="date" required={gift} min={from || today()} value={till} onChange={e => setTill(e.target.value)} /></label>{gift && <label>How many guests<input name="guests" type="number" min="1" max={home.data.maxGuests} /></label>}{guest && from && till && <label>Keep these dates for them<select name="hold" defaultValue=""><option value="">No, leave them open</option><option value="3">For 3 days</option><option value="7">For a week</option><option value="14">For two weeks</option></select></label>}</div>}
        <p className="small">{gift ? 'The dates are held as soon as you make it, and cleaning goes on your checklist as usual. It stays out of your earnings.' : guest ? 'They pay your usual rates. Airbnb and Vrbo do not allow using their messages or guest details to move a booking elsewhere, so invite people you know or who came to you directly.' : 'A Superadmin looks at every home before it goes live.'}</p>
        <p className="err" role="alert">{error}</p><div className="acts"><button disabled={busy}>{busy ? 'Making it…' : gift ? 'Give this stay' : 'Make the invitation'}</button></div></form>}
    {gifts.length > 0 && <><h2>Gifted stays</h2><div className="card">{gifts.map(b => <div className="line" key={b.id}><span><b>{b.name}</b> <span className="small">{dates(b)}</span></span><span className="acts"><button className="link" aria-label={`Copy the link for ${b.name}’s gift`} onClick={() => copy(stayLink(b))}>Copy link</button><button className="link" onClick={() => edit(b)}>Open</button><Sure label="Take back" say={`Take back ${b.name}’s gift`} ask="Their page will say it is off, and the dates open up." yes="Take it back" go={() => act(() => store.update(b.id, { status: 'cancelled' }), 'Taken back')} /></span></div>)}</div></>}
    <h2>Sent</h2>
    {list.length ? <div className="card">{list.map(i => <div className="line" key={i.key}><span><b>{i.name}</b> <span className="small">{i.from_stay ? `from ${i.sender}, who stayed` : i.kind === 'guest' ? 'as a guest' : 'as an owner'}, {fmt(i.created_at.slice(0, 10))}</span></span>
      <span className="acts"><Pill kind={i.used_at ? 'good' : ''}>{i.used_at ? i.kind === 'guest' ? 'Asked for dates' : 'Asked to join' : i.opened_at ? 'Opened' : 'Not opened yet'}</Pill><button className="link" aria-label={`Copy the link for ${i.name}`} onClick={() => copy(link(i.key))}>Copy link</button><Sure label="Withdraw" say={`Withdraw ${i.name}`} ask="The link will stop working." yes="Withdraw" go={async () => { try { await store.withdraw(i.key); await reload(); if (made?.key === i.key) setMade(undefined); await load(); say('Withdrawn'); } catch (e) { say(errorText(e), true); } }} /></span></div>)}</div> : <Empty>Nobody invited yet.</Empty>}
  </>;
}
