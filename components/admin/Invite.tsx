import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errorText, fmt } from '@/lib/format';
import { mailto } from '@/lib/messages';
import { today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Invite as Sent } from '@/lib/types';
import { Empty, Pill, Sure, type ViewProps } from './shared';

const link = (key: string) => `${location.origin}/invite/${key}`;

/** Personal invitations, sent by the owner in their own words from their own email or phone. We send nothing. */
export function Invite({ home, say }: ViewProps) {
  const live = home.status === 'live', name = homeOf(home.data).name, [kind, setKind] = useState<Sent['kind']>(live ? 'guest' : 'owner'), [list, setList] = useState<Sent[]>([]), [made, setMade] = useState<Sent>(), [error, setError] = useState(''), [busy, setBusy] = useState(false), [from, setFrom] = useState('');
  const load = useCallback(async () => { try { const l = await store.invites(home.id); setList(l); return l; } catch (e) { setError(errorText(e)); return []; } }, [home.id]);
  useEffect(() => { load(); }, [load]);
  const guest = kind === 'guest';
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, d = new FormData(f), t = (k: string) => String(d.get(k) ?? '').trim();
    if (!t('in') !== !t('out')) { setError('Add both dates, or leave both blank.'); return; }
    setBusy(true); setError('');
    try { const key = await store.invite({ kind, home: home.id, sender: t('sender'), name: t('name'), note: t('note'), checkin: t('in') || null, checkout: t('out') || null }); setMade((await load()).find(i => i.key === key)); f.reset(); setFrom(''); }
    catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  const words = (i: Sent) => i.kind === 'guest' ? `Hi ${i.name},\n\nWe would love to have you at ${name}. Here is your invitation, where you can see dates and book with us direct:\n\n${link(i.key)}\n\n${i.sender}` : `Hi ${i.name},\n\nWe look after our place in Cabo here, and there is a private community of owners too. I thought of you:\n\n${link(i.key)}\n\n${i.sender}`;
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); say('Copied'); } catch { say('Copy was blocked by the browser.', true); } };
  const share = async (i: Sent) => { try { await navigator.share({ text: words(i) }); } catch (e) { if ((e as Error).name !== 'AbortError') copy(words(i)); } };
  return <><h2>Invite someone</h2><p className="lead">A personal page with your words on it. You send the link yourself, by text, WhatsApp or email.</p>
    {made ? <section className="card stack" aria-live="polite"><h3>{made.name}’s invitation is ready</h3><p className="link-box">{link(made.key)}</p>
      <div className="acts">{'share' in navigator && <button onClick={() => share(made)}>Share</button>}<button className={'share' in navigator ? 'ghost' : ''} onClick={() => copy(link(made.key))}>Copy link</button><a className="btn ghost" href={mailto('', made.kind === 'guest' ? `Come and stay at ${name}` : 'For your home in Cabo', words(made))}>Write an email</a><a className="btn ghost" href={`/invite/${made.key}`} target="_blank" rel="noreferrer">See their page</a><button className="link" onClick={() => setMade(undefined)}>Invite someone else</button></div></section>
      : <form className="card stack" onSubmit={save}>
        <fieldset className="opts two"><legend className="vh">Who are you inviting?</legend>{([['guest', 'A guest', live ? `To stay at ${name} and book direct` : 'Once this home is live'], ['owner', 'Another owner', 'To list their home, or join the community']] as const).map(([k, l, why]) => <label key={k} className={kind === k ? 'on' : ''}><input type="radio" name="kind" checked={kind === k} disabled={k === 'guest' && !live} onChange={() => setKind(k)} /><span><b>{l}</b><span className="small">{why}</span></span></label>)}</fieldset>
        <div className="f"><label>Their first name<input name="name" required maxLength={80} /></label><label>From<input name="sender" required maxLength={80} placeholder="Ana and Alex" /></label></div>
        <label>Your note<span className="hint">It shows on their page, just as you write it</span><textarea name="note" rows={3} maxLength={600} placeholder={guest ? 'The whales are here until April. Come and see them from the terrace.' : 'You would like the people here.'} /></label>
        {guest && <div className="f"><label>Suggest arriving (optional)<input name="in" type="date" min={today()} value={from} onChange={e => setFrom(e.target.value)} /></label><label>Leaving<input name="out" type="date" min={from || today()} /></label></div>}
        <p className="small">{guest ? 'They pay your usual rates. Airbnb and Vrbo do not allow using their messages or guest details to move a booking elsewhere, so invite people you know or who came to you directly.' : 'A Superadmin looks at every home before it goes live.'}</p>
        <p className="err" role="alert">{error}</p><div className="acts"><button disabled={busy}>{busy ? 'Making it…' : 'Make the invitation'}</button></div></form>}
    <h2>Sent</h2>
    {list.length ? <div className="card">{list.map(i => <div className="line" key={i.key}><span><b>{i.name}</b> <span className="small">{i.kind === 'guest' ? 'as a guest' : 'as an owner'}, {fmt(i.created_at.slice(0, 10))}</span></span>
      <span className="acts"><Pill kind={i.used_at ? 'good' : ''}>{i.used_at ? i.kind === 'guest' ? 'Asked for dates' : 'Asked to join' : i.opened_at ? 'Opened' : 'Not opened yet'}</Pill><button className="link" aria-label={`Copy the link for ${i.name}`} onClick={() => copy(link(i.key))}>Copy link</button><Sure label="Withdraw" say={`Withdraw ${i.name}`} ask="The link will stop working." yes="Withdraw" go={async () => { try { await store.withdraw(i.key); if (made?.key === i.key) setMade(undefined); await load(); say('Withdrawn'); } catch (e) { say(errorText(e), true); } }} /></span></div>)}</div> : <Empty>Nobody invited yet.</Empty>}
  </>;
}
