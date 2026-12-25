import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Tip } from '@/components/Tip';
import { fmt, usd } from '@/lib/format';
import type { Season } from '@/lib/types';
import { beside } from '@/lib/advice';
import { propertyOf } from '@/lib/properties';
import { asksPrice, ownTerms } from '@/lib/site';
import { store } from '@/lib/store';
import { meet, placed, today } from '@/lib/pricing';
import { Below, gapText, RateHelp, useOfficial, type OfficialRows } from './Advice';
import { More, saveData, type ViewProps } from './shared';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], two = (n: number) => String(n).padStart(2, '0');
const said = (day: string) => fmt(`2024-${day}`);

/** A month and a day, kept as "12-20". */
function Day({ label, value, set }: { label: string; value: string; set(v: string): void }) {
  const [m, d] = value.split('-').map(Number), last = new Date(Date.UTC(2024, m, 0)).getUTCDate();
  return <fieldset className="day"><legend>{label}</legend><select aria-label={`${label}, month`} value={m} onChange={e => set(`${two(+e.target.value)}-${two(Math.min(d, new Date(Date.UTC(2024, +e.target.value, 0)).getUTCDate()))}`)}>{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select><select aria-label={`${label}, day`} value={d} onChange={e => set(`${two(m)}-${two(+e.target.value)}`)}>{Array.from({ length: last }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></fieldset>;
}

/** The form starts again whenever saved rates change, so it always shows what guests see. */
export function Rates(p: ViewProps) {
  const { baseRate, cleaningFee, minNights, noRefund, noRefundOnly, seasons } = p.settings, key = JSON.stringify([baseRate, cleaningFee, minNights, noRefund, noRefundOnly, seasons]), [dirty, setDirty] = useState(''), official = useOfficial(p);
  return <>{p.home.status === 'live' && <Below {...p} dirty={dirty === key} official={official} />}<Form key={key} {...p} dirty={dirty === key} touch={() => setDirty(key)} official={official} />{p.home.status === 'live' && <RateHelp {...p} dirty={dirty === key} />}</>;
}

function Form({ home, settings: S, act, go, dirty, touch, mine, official }: ViewProps & { dirty: boolean; touch(): void; official: OfficialRows }) {
  // Beside each price as it is typed: is a guest better off here or with the building?
  const [base, setBase] = useState(S.baseRate), [clean, setClean] = useState(S.cleaningFee), [off, setOff] = useState(S.noRefund ?? 0), [refunds, setRefunds] = useState<'terms' | 'choose' | 'none'>(S.noRefundOnly ? 'none' : S.noRefund ? 'choose' : 'terms'), place = propertyOf(S.home?.property)?.name ?? 'the building';
  const [out, setOut] = useState<{ i: number; x: { id: number; s: Season } }>(), [ask, setAsk] = useState(''), sure = useRef('');
  const nextId = useRef(S.seasons.length), form = useRef<HTMLFormElement>(null);
  const [seasons, setSeasons] = useState<{ id: number; s: Season; fresh?: boolean }[]>(() => S.seasons.map((s, id) => ({ id, s })));
  const put = (id: number, s: Partial<Season>) => setSeasons(l => l.map(x => x.id === id ? { ...x, s: { ...x.s, ...s } } : x));
  const now = today(), side = beside({ ...S, baseRate: base, cleaningFee: clean, seasons: seasons.map(x => ({ ...x.s, name: String(x.id) })) }, official.rows ?? [], now).filter(x => !x.old);
  const gap = (id?: number) => { const x = side.find(y => y.season === (id === undefined ? null : String(id))); return x && x.rate > 0 ? <span className={`small gap ${x.saves > 0 ? 'under' : 'over'}`}>{gapText(x, place, mine)}</span> : null; };
  const up = (i: number) => setSeasons(l => l.map((x, n) => n === i - 1 ? l[i] : n === i ? l[i - 1] : x));
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), text = (k: string) => String(d.get(k)), num = (k: string) => +text(k);
    // A slip of the finger, such as 150 for 1500, is asked about once.
    const pairs: [string, number, number][] = [['Your usual price', S.baseRate, num('baseRate')], ...seasons.flatMap(({ s }) => { const was = S.seasons.find(x => x.name === s.name.trim()); return was ? [[s.name, was.rate, s.rate] as [string, number, number]] : []; })];
    const odd = S.sample ? undefined : pairs.find(([, a, b]) => b < a / 2 || b > a * 2), q = odd ? `${odd[0]} goes from ${usd(odd[1])} to ${usd(odd[2])} a night. Is that right?` : !S.sample && refunds !== 'none' && !ownTerms(S.cancellation) ? 'You have not written your own cancellation terms, so booking closes until you do, under Booking rules. Save it anyway?' : '';
    if (q && sure.current !== q) { setAsk(q); return; }
    setAsk(''); setOut(undefined);
    const list = seasons.map(x => ({ ...x, s: { ...x.s, name: x.s.name.trim() } })), ordered = placed(list.filter(x => !x.fresh).map(x => x.s), list.filter(x => x.fresh).map(x => x.s));
    const rule = home.status === 'live' ? await store.rateRule(home.id).catch(() => null) : null;
    act(() => saveData(home.id, now => ({
      ...now,
      baseRate: num('baseRate'), cleaningFee: num('cleaningFee'),
      noRefund: refunds === 'choose' ? num('noRefund') : 0, noRefundOnly: refunds === 'none', minNights: num('minNights'),
      seasons: ordered,
    })), rule?.keep ? `Saved. Next week we move your prices to ${rule.under}% below ${place} again. To keep these, tap Stop near the top.` : home.status === 'live' ? asksPrice(S) ? 'Saved. We suggest these when a guest asks.' : 'Saved. The site shows your new prices now.' : 'Prices saved');
  };
  useEffect(() => { if (!dirty) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', stay); return () => removeEventListener('beforeunload', stay); }, [dirty]);
  const num = (name: string, label: string, value: number, step = 1, min = 0) => <label>{label}<input name={name} type="number" min={min} step={step} defaultValue={value} required /></label>;
  // A closed season with something missing is opened, so the browser can point at it.
  return <form ref={form} onSubmit={save} onChange={() => { touch(); setAsk(''); }} onInvalidCapture={e => { const d = (e.target as HTMLElement).closest('details'); if (d) d.open = true; }}>
    <h2>Set prices yourself</h2>
    {asksPrice(S) && <p>Guests do not see these. We use them to suggest a price when someone asks for dates.</p>}
    {S.sample && <p className="lead">Guests cannot book yet. When these are right, <button type="button" className="link" onClick={() => go('Rules')}>turn on booking</button>.</p>}
    <div className="card"><div className="f level">
      <label>Usual price a night, $<input name="baseRate" type="number" min={1} step={1} defaultValue={S.baseRate} required onChange={e => setBase(+e.target.value)} />{gap()}</label><label>Cleaning fee, $ (optional)<span className="hint">Leave it empty if your price includes cleaning</span><input name="cleaningFee" type="number" min={0} step={1} defaultValue={S.cleaningFee || ''} onChange={e => setClean(+e.target.value)} /></label>
      {num('minNights', 'Minimum nights', S.minNights, 1, 1)}
    </div></div>
    <h2>Seasons<Tip about="seasons">Dates with their own price. All other dates use your usual price. If two seasons share a day, the one higher in this list sets the price.</Tip></h2>
    <div className="card">{!seasons.length && <p>Your usual rate applies all year. Add a season to charge a different rate for some weeks.</p>}
      {seasons.map(({ id, s, fresh }, i) => { const over = fresh ? [] : seasons.slice(0, i).filter(x => meet(x.s, s)).map(x => x.s.name || 'the one above'); return <details className="season" key={id} open={fresh}>
        <summary><b>{s.name || 'New season'}</b><span>{said(s.from)} to {said(s.to)}</span><span>{usd(s.rate)} a night</span>{gap(id)}{over.length > 0 && <span className="small">Overlaps {over.join(' and ')}, which comes first on shared days.</span>}</summary>
        <div className="f"><label>Name<input required maxLength={40} pattern=".*\S.*" value={s.name} onChange={e => put(id, { name: e.target.value })} /></label><Day label="From" value={s.from} set={from => put(id, { from })} /><Day label="To" value={s.to} set={to => put(id, { to })} />
          <label>Night, $<input type="number" min="1" required value={s.rate || ''} onChange={e => put(id, { rate: +e.target.value })} /></label><label>Minimum nights<input type="number" min="1" required value={s.minNights || ''} onChange={e => put(id, { minNights: +e.target.value })} /></label></div>
        <div className="acts">{over.length > 0 && <button type="button" className="ghost" onClick={() => up(i)}>Move up</button>}<button type="button" className="link" onClick={() => { setOut({ i, x: { id, s } }); setSeasons(l => l.filter(x => x.id !== id)); touch(); }}>Remove this season</button></div>
      </details>; })}
      {out && <p role="status">{out.x.s.name || 'That season'} goes when you press Save. <button type="button" className="link" onClick={() => { setSeasons(l => [...l.slice(0, out.i), out.x, ...l.slice(out.i)]); setOut(undefined); }}>Put it back</button></p>}
      <button type="button" className="ghost" onClick={() => { touch(); const id = nextId.current++; setSeasons(l => [...l, { id, fresh: true, s: { name: '', from: '12-20', to: '01-04', rate: S.baseRate, minNights: S.minNights } }]); }}>Add a season</button>
    </div>
    <More title="If a guest cancels" hint={S.noRefundOnly ? 'Every stay is non-refundable' : S.noRefund ? `Guests choose: your terms, or ${S.noRefund}% less with no refund` : 'Your own cancellation terms'}><div className="stack">
      <fieldset className="opts in-card"><legend>What guests are offered</legend>{([
        ['none', 'Only non-refundable stays', 'Your usual price. If they cancel, nothing is paid back. If you cancel, they get everything back'],
        ['terms', 'Your own cancellation terms', 'You write them under Booking rules'],
        ['choose', 'Guests choose', 'Your terms at your usual price, or a lower price with no refund'],
      ] as const).map(([k, t, hint]) => <label key={k}><input type="radio" name="refunds" value={k} checked={refunds === k} onChange={() => { setRefunds(k); if (k === 'choose' && !off) setOff(10); }} /><span>{t}<span className="hint">{hint}</span></span></label>)}</fieldset>
      {refunds === 'choose' && <><label>How much less with no refund, %<input name="noRefund" type="number" min={1} max={50} step={1} required value={off || ''} onChange={e => setOff(+e.target.value)} /></label>
        {off > 0 && <p>Guests pay {usd(base)} a night with your cancellation terms, or {usd(base * (100 - off) / 100)} with no refund.</p>}</>}
      <p className="small">Stays already asked for or booked keep the terms they had.</p>
    </div></More>
    {ask && <div className="ask" role="alert"><p>{ask}</p><div className="acts"><button type="button" onClick={() => { sure.current = ask; form.current?.requestSubmit(); }}>Yes, save it</button><button type="button" className="ghost" onClick={() => setAsk('')}>Let me change it</button></div></div>}
    <div className="savebar on"><button>Save prices</button><span className="small" role="status">{dirty ? 'You have changes to save' : ''}</span></div>
  </form>;
}
