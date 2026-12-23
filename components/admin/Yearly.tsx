import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errorText, fmt, usd } from '@/lib/format';
import { today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Cost } from '@/lib/types';
import { KINDS, RULES, csvOf, gridOf, notesOf, pasteOf, yearly, yearsOf } from '@/lib/yearly';
import { More, Sure, type ViewProps } from './shared';

/** One year of the home's money, to hand to an accountant. */
export function Yearly({ home, bookings, payouts, channels, say }: Pick<ViewProps, 'home' | 'bookings' | 'payouts' | 'channels' | 'say'>) {
  const now = today(), [costs, setCosts] = useState<Cost[]>(), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false), [pick, setPick] = useState(now.slice(0, 4));
  const load = useCallback(() => store.costs(home.id).then(c => { setCosts(c); setFailed(false); }), [home.id]);
  useEffect(() => { load().catch(() => setFailed(true)); }, [load]);
  const run = async (f: () => Promise<unknown>, done: string) => { setBusy(true); try { await f(); await load(); say(done); return true; } catch (e) { say(errorText(e), true); return false; } finally { setBusy(false); } };
  const all = { bookings, payouts, channels, costs: costs ?? [] }, years = yearsOf(all, now), year = years.includes(pick) ? pick : years[0], y = yearly(all, year, now), t = y.totals, name = homeOf(home.data).name;
  const grid = () => gridOf(y, name);
  const download = () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([csvOf(grid())], { type: 'text/csv;charset=utf-8' }));
    a.href = url; a.download = `${home.slug}-${year}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(pasteOf(grid())); say('Copied. Paste it into a spreadsheet.'); } catch { say('Copy was blocked by the browser. Use Download instead.', true); } };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, d = new FormData(f), paid_on = String(d.get('paid_on'));
    if (await run(() => store.addCost({ home: home.id, paid_on, kind: String(d.get('kind')), what: String(d.get('what')).trim(), amount: Math.round(Number(d.get('amount')) * 100) / 100 }), 'Cost added')) { f.reset(); setPick(paid_on.slice(0, 4)); }
  };
  const less = ([['Refunded to guests', t.refund], ['Booking site fees', t.siteFee], ['Our fee', t.ourFee], ['Card charges', t.cardFee], ['Travel advisors', t.advisor]] as const).filter(([, n]) => n > 0);
  return <More title="For your accountant" hint="A year of income, fees and costs in one file"><div className="yearly">
    {failed ? <p className="err" role="alert">Your costs did not load. <button className="link" onClick={() => load().catch(() => say('That did not load. Please try again.', true))}>Try again</button></p> : !costs ? <p role="status">Loading…</p> : <>
      <label>Year<select value={year} onChange={e => setPick(e.target.value)}>{years.map(x => <option key={x} value={x}>{x}{x === now.slice(0, 4) ? ', so far' : ''}</option>)}</select></label>
      <dl>
        <div><dt>Income from {y.stays.length} {y.stays.length === 1 ? 'stay' : 'stays'}</dt><dd>{usd(t.income)}</dd></div>
        {y.bySource.length > 1 && y.bySource.map(s => <div className="sub" key={s.source}><dt>{s.source}, {s.stays}</dt><dd>{usd(s.income)}</dd></div>)}
        {less.map(([k, n]) => <div key={k}><dt>{k}</dt><dd>− {usd(n)}</dd></div>)}
        {t.costs > 0 && <div><dt>Costs you added</dt><dd>− {usd(t.costs)}</dd></div>}
        {y.byKind.length > 1 && y.byKind.map(c => <div className="sub" key={c.kind}><dt>{c.kind}</dt><dd>{usd(c.amount)}</dd></div>)}
        <div className="net"><dt>Left</dt><dd>{t.left < 0 ? '− ' : ''}{usd(Math.abs(t.left))}</dd></div>
      </dl>
      {notesOf(y).length > 0 && <ul className="notes">{notesOf(y).map(x => <li key={x}>{x}</li>)}</ul>}
      <div className="acts"><button onClick={download}>Download for my accountant</button><button className="ghost" onClick={copy}>Copy</button></div>
      {store.demo && <p className="small">This preview may not allow downloads. Copy works, and you can paste it into a spreadsheet.</p>}
      <h3>Costs</h3>
      <p>Add what the home cost you, such as cleaning or building fees.</p>
      <form className="f" onSubmit={add}>
        <label>Paid on<input name="paid_on" type="date" required min="2000-01-01" max={now} defaultValue={now} /></label>
        <label>What for<select name="kind">{KINDS.map(k => <option key={k}>{k}</option>)}</select></label>
        <label>Amount in US dollars<input name="amount" type="number" inputMode="decimal" min="0.01" max="9999999" step="0.01" required /></label>
        <label>Note, if you like<input name="what" maxLength={200} /></label>
        <button disabled={busy}>{busy ? 'One moment…' : 'Add cost'}</button>
      </form>
      {[...y.costs].reverse().map(c => <div className="line" key={c.id}><span><b>{usd(c.amount)}</b> {c.kind}<span className="small">{fmt(c.paid_on, { month: 'short', day: 'numeric', year: 'numeric' })}{c.what && `. ${c.what}`}</span></span>
        <Sure label="Remove" say={`Remove ${c.kind}, ${usd(c.amount)}`} ask={`Remove this ${usd(c.amount)} cost?`} yes="Remove" go={() => run(() => store.removeCost(c.id), 'Removed')} /></div>)}
      {RULES.map(x => <p className="small" key={x}>{x}</p>)}
      <p className="small">The file has no guest names.</p>
    </>}
  </div></More>;
}
