import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errorText, usd } from '@/lib/format';
import { mailto } from '@/lib/messages';
import { today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Partner } from '@/lib/types';
import { Pill, Sure, type ViewProps } from './shared';

/** Travel agents and planners who send guests. Each has a link of their own and a share set beforehand. We send nothing and pay nobody. */
export function Partners({ home, bookings, say, sender, copy, send }: Pick<ViewProps, 'home' | 'bookings' | 'say'> & { sender: string; copy(s: string): void; send(s: string): void }) {
  const name = homeOf(home.data).name, [list, setList] = useState<Partner[]>([]), [made, setMade] = useState<string>(), [change, setChange] = useState(''), [pct, setPct] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const load = useCallback(() => store.partners(home.id).then(setList, e => setError(errorText(e))), [home.id]);
  useEffect(() => { load(); }, [load]);
  const page = (p: Partner) => `${location.origin}/partner/${p.page}`, done = list.find(p => p.key === made);
  const words = (p: Partner) => `Hi ${p.name.split(' ')[0]},\n\nHere is your own page for ${name}. It has a link to share with your clients, and it shows each stay you send us:\n\n${page(p)}\n\nYour share is ${Number(p.pct)}% of the price of the nights. We pay it after they have stayed. Please keep the page to yourself.${sender ? `\n\n${sender}` : ''}`;
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, d = new FormData(f), t = (k: string) => String(d.get(k) ?? '').trim(); setBusy(true); setError('');
    try { const p = await store.addPartner({ home: home.id, name: t('name'), agency: t('agency'), pct: Number(t('pct')) }); setMade(p.key); f.reset(); await load(); } catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  const put = async (p: Partner, to: Partial<Pick<Partner, 'pct' | 'ended_at'>>, ok: string) => { try { await store.changePartner(p.key, to); setChange(''); await load(); say(ok); } catch (x) { say(errorText(x), true); } };
  const told = (p: Partner) => {
    const all = bookings.filter(b => b.partner === p.key), sure = all.filter(b => b.status === 'confirmed'), fee = (l: typeof all) => l.reduce((n, b) => n + Number(b.advisor_fee ?? 0), 0);
    const paid = fee(sure.filter(b => b.advisor_paid)), due = fee(sure.filter(b => !b.advisor_paid && b.checkout <= today())), later = fee(sure.filter(b => !b.advisor_paid && b.checkout > today())), n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;
    return { due, line: [`${n(p.opened, 'visit', 'visits')}, ${n(all.length, 'request', 'requests')}, ${n(sure.length, 'stay', 'stays')}`, later > 0 && `${usd(later)} once they have stayed`, paid > 0 && `${usd(paid)} paid`].filter(Boolean).join('. ') + '.' };
  };
  return <>
    {done ? <section className="card stack" aria-live="polite"><h3>{done.name}’s page is ready</h3><p>Send it to them. It holds the link for their clients, and shows them each stay they send you. They earn {Number(done.pct)}% of the nights.</p><p className="link-box">{page(done)}</p>
      <div className="acts">{'share' in navigator && <button onClick={() => send(words(done))}>Share</button>}<button className={'share' in navigator ? 'ghost' : ''} onClick={() => copy(page(done))}>Copy link</button><a className="btn ghost" href={mailto('', `Your page for ${name}`, words(done))}>Write an email</a><a className="btn ghost" href={`/partner/${done.page}`} target="_blank" rel="noreferrer">See their page</a><button className="link" onClick={() => setMade(undefined)}>Add another</button></div></section>
    : <form className="card stack" onSubmit={add}><h3>Add a partner</h3><p>They share their own link. We count who comes through it, and what you owe them.</p>
      <div className="f"><label>Their name<input name="name" required maxLength={120} /></label><label>Agency or business (optional)<input name="agency" maxLength={120} /></label><label>Commission, % of the nights<input name="pct" type="number" inputMode="decimal" required min="0" max="50" step="0.5" defaultValue={home.data.advisorPct || ''} /></label></div>
      <p className="small">You pay them yourself, after the guest has stayed. Their guests pay you directly{home.data.ours ? '' : ', and we take no fee'}.</p>
      <p className="err" role="alert">{error}</p><div className="acts"><button disabled={busy}>{busy ? 'Making it…' : 'Make their link'}</button></div></form>}
    {list.length > 0 && <><h2>Your partners</h2><div className="card">{list.map(p => { const t = told(p); return <div className="line" key={p.key}><span><b>{p.name}</b> <span className="small">{p.agency ? `${p.agency}, ` : ''}{Number(p.pct)}%</span><br /><span className="small">{t.line}</span></span>
      {change === p.key ? <form className="acts" onSubmit={e => { e.preventDefault(); put(p, { pct: Number(pct) }, 'Saved. Stays already asked for keep the old share.'); }}><label>Commission, %<input type="number" inputMode="decimal" required min="0" max="50" step="0.5" value={pct} onChange={e => setPct(e.target.value)} /></label><button>Save</button><button type="button" className="link" onClick={() => setChange('')}>Go back</button></form>
      : <span className="acts">{t.due > 0 ? <Pill kind="wait">{usd(t.due)} to pay</Pill> : p.ended_at ? <Pill kind="">Off</Pill> : null}
        {p.ended_at ? <button className="link" aria-label={`Turn on the link for ${p.name}`} onClick={() => put(p, { ended_at: null }, 'The link is on again')}>Turn on</button> : <><button className="link" aria-label={`Copy the page for ${p.name}`} onClick={() => copy(page(p))}>Copy their page</button><button className="link" aria-label={`Change the commission for ${p.name}`} onClick={() => { setPct(String(Number(p.pct))); setChange(p.key); }}>Change %</button><Sure label="Turn off" say={`Turn off the link for ${p.name}`} ask="New guests will not count for them. Stays they already sent still do." yes="Turn it off" go={() => put(p, { ended_at: new Date().toISOString() }, 'The link is off')} /></>}</span>}</div>; })}</div></>}
  </>;
}
