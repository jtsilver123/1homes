import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fmt, usd } from '@/lib/format';
import { ownTerms } from '@/lib/site';
import type { Season } from '@/lib/types';
import { beside } from '@/lib/advice';
import { propertyOf } from '@/lib/properties';
import { today } from '@/lib/pricing';
import { gapText, RateHelp, useOfficial, type OfficialRows } from './Advice';
import { Terms } from './Terms';
import { More, saveData, type ViewProps } from './shared';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], two = (n: number) => String(n).padStart(2, '0');
const has = (s: Season, day: string) => s.from <= s.to ? day >= s.from && day <= s.to : day >= s.from || day <= s.to;
const meet = (a: Season, b: Season) => has(a, b.from) || has(b, a.from);
const said = (day: string) => fmt(`2024-${day}`);

/** A month and a day, kept as "12-20". */
function Day({ label, value, set }: { label: string; value: string; set(v: string): void }) {
  const [m, d] = value.split('-').map(Number), last = new Date(Date.UTC(2024, m, 0)).getUTCDate();
  return <fieldset className="day"><legend>{label}</legend><select aria-label={`${label}, month`} value={m} onChange={e => set(`${two(+e.target.value)}-${two(Math.min(d, new Date(Date.UTC(2024, +e.target.value, 0)).getUTCDate()))}`)}>{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select><select aria-label={`${label}, day`} value={d} onChange={e => set(`${two(m)}-${two(+e.target.value)}`)}>{Array.from({ length: last }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></fieldset>;
}

/** The form starts again whenever saved rates change, so it always shows what guests see. */
export function Rates(p: ViewProps) {
  const { home: _, agreement: __, deposit: ___, ...rates } = p.settings, key = JSON.stringify(rates), [dirty, setDirty] = useState(''), official = useOfficial(p);
  return <><Form key={key} {...p} dirty={dirty === key} touch={() => setDirty(key)} official={official} />{p.home.status === 'live' && <RateHelp {...p} dirty={dirty === key} official={official} />}<Terms home={p.home} act={p.act} /></>;
}

function Form({ me, home, settings: S, act, dirty, touch, mine, official }: ViewProps & { dirty: boolean; touch(): void; official: OfficialRows }) {
  // Beside each price as it is typed: is a guest better off here or with the building?
  const [base, setBase] = useState(S.baseRate), [clean, setClean] = useState(S.cleaningFee), place = propertyOf(S.home?.property)?.name ?? 'the building';
  const [out, setOut] = useState<{ i: number; x: { id: number; s: Season } }>(), [ask, setAsk] = useState(''), [need, setNeed] = useState(false), sure = useRef('');
  const nextId = useRef(S.seasons.length), form = useRef<HTMLFormElement>(null);
  const [seasons, setSeasons] = useState<{ id: number; s: Season; fresh?: boolean }[]>(() => S.seasons.map((s, id) => ({ id, s })));
  const put = (id: number, s: Partial<Season>) => setSeasons(l => l.map(x => x.id === id ? { ...x, s: { ...x.s, ...s } } : x));
  const now = today(), side = beside({ ...S, baseRate: base, cleaningFee: clean, seasons: seasons.map(x => ({ ...x.s, name: String(x.id) })) }, official.rows ?? [], now).filter(x => !x.old);
  const gap = (id?: number) => { const x = side.find(y => y.season === (id === undefined ? null : String(id))); return x && x.rate > 0 ? <span className={`small gap ${x.saves > 0 ? 'under' : 'over'}`}>{gapText(x, place, mine)}</span> : null; };
  const up = (i: number) => setSeasons(l => l.map((x, n) => n === i - 1 ? l[i] : n === i ? l[i - 1] : x));
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), text = (k: string) => String(d.get(k)), num = (k: string) => +text(k);
    if (d.has('real') && !ownTerms(text('cancellation'))) { setNeed(true); setAsk(''); const t = e.currentTarget.elements.namedItem('cancellation') as HTMLTextAreaElement; t.closest('details')!.open = true; t.focus(); return; }
    // A slip of the finger, such as 150 for 1500, is asked about once.
    const pairs: [string, number, number][] = [['Your usual price', S.baseRate, num('baseRate')], ...seasons.flatMap(({ s }) => { const was = S.seasons.find(x => x.name === s.name.trim()); return was ? [[s.name, was.rate, s.rate] as [string, number, number]] : []; })];
    const odd = S.sample ? undefined : pairs.find(([, a, b]) => b < a / 2 || b > a * 2), first = S.sample && d.has('real') ? `Guests will see ${usd(num('baseRate'))} a night, ${num('cleaningFee') ? `plus ${usd(num('cleaningFee'))} for cleaning` : 'cleaning included'}. Is that right?` : '', q = first ? first : odd ? `${odd[0]} goes from ${usd(odd[1])} to ${usd(odd[2])} a night. Is that right?` : '';
    if (q && sure.current !== q) { setAsk(q); return; }
    setAsk(''); setOut(undefined);
    act(() => saveData(home.id, now => ({
      ...now,
      baseRate: num('baseRate'), cleaningFee: num('cleaningFee'), taxRate: +(num('taxRate') / 100).toFixed(6),
      minNights: num('minNights'), maxGuests: num('maxGuests'), maxAdvanceDays: num('maxAdvanceDays'),
      seasons: seasons.map(({ s }) => ({ ...s, name: s.name.trim() })),
      cancellation: text('cancellation'), contactEmail: text('contactEmail'), sample: !d.has('real'), advisorPct: num('advisorPct'), ...me.team && { instantBook: text('pays') === 'instant', payOnline: text('pays') !== 'direct' },
    })), !d.has('real') ? 'Rates saved. Guests cannot book until you switch on “Let guests book”.' : home.status === 'live' ? 'Rates saved. The site shows them now.' : 'Rates saved');
  };
  useEffect(() => { if (!dirty) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', stay); return () => removeEventListener('beforeunload', stay); }, [dirty]);
  const num = (name: string, label: string, value: number, step = 1, min = 0) => <label>{label}<input name={name} type="number" min={min} step={step} defaultValue={value} required /></label>;
  // A closed season with something missing is opened, so the browser can point at it.
  return <form ref={form} onSubmit={save} onChange={() => { touch(); setAsk(''); setNeed(false); }} onInvalidCapture={e => { const d = (e.target as HTMLElement).closest('details'); if (d) d.open = true; }}>
    <h2>Rates</h2>
    <div className="card"><div className="f level">
      <label>Usual price a night, $<input name="baseRate" type="number" min={1} step={1} defaultValue={S.baseRate} required onChange={e => setBase(+e.target.value)} />{gap()}</label><label>Cleaning fee, $ (optional)<span className="hint">Leave it empty if your price includes cleaning</span><input name="cleaningFee" type="number" min={0} step={1} defaultValue={S.cleaningFee || ''} onChange={e => setClean(+e.target.value)} /></label>
      {num('minNights', 'Minimum nights', S.minNights, 1, 1)}
    </div></div>
    <h2>Seasons</h2>
    <div className="card">{!seasons.length && <p>Your usual rate applies all year. Add a season to charge a different rate for some weeks.</p>}
      {seasons.map(({ id, s, fresh }, i) => { const over = seasons.slice(0, i).filter(x => meet(x.s, s)).map(x => x.s.name || 'the one above'); return <details className="season" key={id} open={fresh}>
        <summary><b>{s.name || 'New season'}</b><span>{said(s.from)} to {said(s.to)}</span><span>{usd(s.rate)} a night</span>{gap(id)}{over.length > 0 && <span className="small">Overlaps {over.join(' and ')}, which comes first on shared days.</span>}</summary>
        <div className="f"><label>Name<input required maxLength={40} pattern=".*\S.*" value={s.name} onChange={e => put(id, { name: e.target.value })} /></label><Day label="From" value={s.from} set={from => put(id, { from })} /><Day label="To" value={s.to} set={to => put(id, { to })} />
          <label>Night, $<input type="number" min="1" required value={s.rate || ''} onChange={e => put(id, { rate: +e.target.value })} /></label><label>Minimum nights<input type="number" min="1" required value={s.minNights || ''} onChange={e => put(id, { minNights: +e.target.value })} /></label></div>
        <div className="acts">{over.length > 0 && <button type="button" className="ghost" onClick={() => up(i)}>Move up</button>}<button type="button" className="link" onClick={() => { setOut({ i, x: { id, s } }); setSeasons(l => l.filter(x => x.id !== id)); touch(); }}>Remove this season</button></div>
      </details>; })}
      {out && <p role="status">{out.x.s.name || 'That season'} goes when you press Save. <button type="button" className="link" onClick={() => { setSeasons(l => [...l.slice(0, out.i), out.x, ...l.slice(out.i)]); setOut(undefined); }}>Put it back</button></p>}
      <button type="button" className="ghost" onClick={() => { touch(); const id = nextId.current++; setSeasons(l => [...l, { id, fresh: true, s: { name: '', from: '12-20', to: '01-04', rate: S.baseRate, minNights: S.minNights } }]); }}>Add a season</button>
    </div>
    <More title="Tax, cancellation and other rules" hint="Set once, and change them when you need to"><div className="stack">
      <div className="f">{num('taxRate', 'Tax, %', +(S.taxRate * 100).toFixed(4), 0.01)}{num('maxGuests', 'Most guests', S.maxGuests, 1, 1)}{num('maxAdvanceDays', 'How many days ahead guests can book', S.maxAdvanceDays)}</div>
      <label>Cancellation terms{!ownTerms(S.cancellation) && <span className="hint">{S.cancellation ? 'These are sample words. Write your own.' : 'Guests see these before they book.'}</span>}<textarea name="cancellation" rows={2} maxLength={300} defaultValue={S.cancellation} aria-describedby={need ? 'need-terms' : undefined} /></label>
      {need && <p className="err" id="need-terms" role="alert">Write your own cancellation terms here first. Guests cannot book on empty or sample terms.</p>}
      {num('advisorPct', 'Travel advisor commission, % of the nights (0 for none)', S.advisorPct ?? 0, 0.5)}
    </div></More>
    <h2>Taking bookings</h2>
    <div className="card f" style={{ gridTemplateColumns: '1fr' }}>
      <label>Contact email shown to guests<input name="contactEmail" type="email" defaultValue={S.contactEmail} /></label>
      {me.team ? <fieldset><legend>How guests pay</legend>{([
        ['direct', S.ours ? 'Straight to you: Zelle, Venmo or bank transfer' : 'No card payment yet', 'You say yes to each stay, and mark it as paid when the money arrives'],
        ['card', 'By card, once you say yes', 'Needs Stripe. Each stay is marked as paid by itself'],
        ['instant', 'By card, straight away', 'Needs Stripe. Guests book without waiting for your yes'],
      ] as const).map(([k, t, hint]) => <label key={k} className="sw tick"><input type="radio" name="pays" value={k} defaultChecked={k === (S.instantBook ? 'instant' : S.payOnline ? 'card' : 'direct')} /><span>{t}<span className="hint">{hint}</span></span></label>)}</fieldset>
        : <p className="small">{S.instantBook ? 'Guests pay online when they book, without waiting for approval.' : 'Guests ask first, and you approve each stay.'} Ask our team to change this.</p>}
      <label className="sw tick"><input type="checkbox" name="real" defaultChecked={!S.sample} /><span>My prices are right. Let guests book<span className="hint">{ownTerms(S.cancellation) ? 'It starts when you press Save rates' : 'First write your own cancellation terms, under Tax, cancellation and other rules'}</span></span></label>
    </div>
    {ask && <div className="ask" role="alert"><p>{ask}</p><div className="acts"><button type="button" onClick={() => { sure.current = ask; form.current?.requestSubmit(); }}>Yes, save it</button><button type="button" className="ghost" onClick={() => setAsk('')}>Let me change it</button></div></div>}
    <div className="savebar on"><button>Save rates</button><span className="small" role="status">{dirty ? 'You have changes to save' : ''}</span></div>
  </form>;
}
