import { useEffect, useState, type FormEvent } from 'react';
import { errorText, usd } from '@/lib/format';
import { store } from '@/lib/store';
import type { Booking, Credit } from '@/lib/types';
import { dates, day, sum, type ViewProps } from '@/components/admin/shared';

/** An owner's credit with us, and what is left of it. `after` reads it again, such as once a payout is sent. */
export function useCredit(home: string, after: number) {
  const [list, setList] = useState<Credit[]>([]), [error, setError] = useState('');
  useEffect(() => { let on = true; setList([]); store.credits(home).then(l => { if (on) { setList(l); setError(''); } }, e => { if (on) setError(errorText(e)); }); return () => { on = false; }; }, [home, after]);
  return { list, error, left: Math.max(0, Math.round(sum(list.filter(c => c.earned_at), c => Number(c.amount)) * 100) / 100) };
}

export function CreditCard({ list, left, error, bookings }: ReturnType<typeof useCredit> & { bookings: Booking[] }) {
  if (error) return <p className="err" role="alert">Your credit did not load. {error}</p>;
  if (!list.length) return null;
  const given = sum(list.filter(c => c.earned_at && c.amount > 0), c => Number(c.amount));
  return <section className="card credit"><div className="hd"><h3>Credit with us</h3><b className="big">{usd(left)}</b></div>
    <p>{left ? 'It covers our fee on your next payouts until it is used up.' : given ? 'All used. Our usual fee applies again.' : 'Waiting for a first stay at the home you brought in.'}</p>
    {given > 0 && <progress max={given} value={left} aria-label={`${usd(left)} left of ${usd(given)}`} />}
    {list.map(c => { const b = bookings.find(b => b.id === c.booking); return <div className="line" key={c.id}><span>{c.booking ? <>Our fee{b ? `, ${b.name || 'Guest'}, ${dates(b)}` : ''}</> : <>For bringing in {c.name || 'another owner'}</>}<span className="small">{c.earned_at ? day(c.earned_at) : 'Yours once their first stay is paid out'}</span></span><b className={c.earned_at ? '' : 'later'}>{c.amount > 0 ? '+ ' : '− '}{usd(Math.abs(Number(c.amount)))}</b></div>; })}
  </section>;
}

/** Ours to set: what an owner gets for bringing another in. Empty turns it off. */
export function CreditTerms({ act }: Pick<ViewProps, 'act'>) {
  const [now, setNow] = useState<number | null>(), [text, setText] = useState(''), [error, setError] = useState('');
  useEffect(() => { store.creditTerms().then(n => { setNow(n); setText(n ? String(n) : ''); }, e => setError(errorText(e))); }, []);
  const save = async (e: FormEvent) => { e.preventDefault(); const n = Number(text) || null; if (await act(() => store.setCreditTerms(n), n ? `New invitations promise ${usd(n)}` : 'Invite credit is off')) setNow(n); };
  return <><h2>Invite credit</h2><form className="card stack" onSubmit={save}>
    <p>{now ? `An owner who brings another in gets ${usd(now)} in credit.` : 'Off. Owners are not promised anything for bringing another in.'} They earn it when the new home’s first stay is paid out, and it covers our fee on their own payouts until it is used up.</p>
    <div className="f"><label>Credit for each home, $<span className="hint">Leave empty to turn it off. Invitations already sent keep what they promised</span><input type="number" min="1" max="100000" step="1" inputMode="numeric" value={text} onChange={e => setText(e.target.value)} /></label></div>
    {error && <p className="err" role="alert">{error}</p>}<div className="acts"><button disabled={now === undefined || (Number(text) || null) === now}>Save</button></div>
  </form></>;
}
