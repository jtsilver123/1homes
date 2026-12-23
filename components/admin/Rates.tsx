import { useRef, useState, type FormEvent } from 'react';
import type { Season } from '@/lib/types';
import { RateHelp } from './Advice';
import { saveData, type ViewProps } from './shared';

const DAY = '(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])';

/** The form starts again whenever saved rates change, so it always shows what guests see. */
export const Rates = (p: ViewProps) => { const { home: _, ...rates } = p.settings; return <><RateHelp {...p} /><Form key={JSON.stringify(rates)} {...p} /></>; };

function Form({ me, home, settings: S, act }: ViewProps) {
  const nextId = useRef(S.seasons.length);
  const [seasons, setSeasons] = useState<{ id: number; s: Partial<Season> }[]>(() => S.seasons.map((s, id) => ({ id, s })));
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), text = (k: string) => String(d.get(k)), num = (k: string) => +text(k);
    act(() => saveData(home.id, now => ({
      ...now,
      baseRate: num('baseRate'), cleaningFee: num('cleaningFee'), taxRate: +(num('taxRate') / 100).toFixed(6),
      minNights: num('minNights'), maxGuests: num('maxGuests'), maxAdvanceDays: num('maxAdvanceDays'),
      seasons: seasons.map(({ id }) => ({ name: text(`name-${id}`), from: text(`from-${id}`), to: text(`to-${id}`), rate: num(`rate-${id}`), minNights: num(`min-${id}`) })),
      cancellation: text('cancellation'), contactEmail: text('contactEmail'), sample: !d.has('real'), advisorPct: num('advisorPct'), ...me.team && { instantBook: d.has('instantBook'), payOnline: d.has('payOnline') },
    })), home.status === 'live' ? 'Rates saved. The site shows them now.' : 'Rates saved');
  };
  const num = (name: string, label: string, value: number, step = 1, min = 0) => <label>{label}<input name={name} type="number" min={min} step={step} defaultValue={value} required /></label>;
  return <form onSubmit={save}>
    <h2>Rates</h2>
    <div className="card"><div className="f">
      {num('baseRate', 'Standard night, $', S.baseRate)}{num('cleaningFee', 'Cleaning, $', S.cleaningFee)}{num('taxRate', 'Tax, %', +(S.taxRate * 100).toFixed(4), 0.01)}
      {num('minNights', 'Minimum nights', S.minNights, 1, 1)}{num('maxGuests', 'Most guests', S.maxGuests, 1, 1)}{num('maxAdvanceDays', 'Bookable days ahead', S.maxAdvanceDays)}
    </div></div>
    <h2>Seasons</h2>
    <div className="card"><p className="small">Dates are month-day, such as 12-20. If two seasons overlap, the higher one in the list wins.</p>
      {seasons.map(({ id, s }) => <div className="sea" key={id}>
        <label>Name<input name={`name-${id}`} required maxLength={40} defaultValue={s.name} /></label>
        <label>From<input name={`from-${id}`} required pattern={DAY} defaultValue={s.from} /></label>
        <label>To<input name={`to-${id}`} required pattern={DAY} defaultValue={s.to} /></label>
        <label>Night, $<input name={`rate-${id}`} type="number" min="1" required defaultValue={s.rate} /></label>
        <label>Min nights<input name={`min-${id}`} type="number" min="1" required defaultValue={s.minNights ?? S.minNights} /></label>
        <button type="button" className="ghost" onClick={() => setSeasons(l => l.filter(x => x.id !== id))}>Remove</button>
      </div>)}
      <button type="button" className="ghost" onClick={() => { const id = nextId.current++; setSeasons(l => [...l, { id, s: {} }]); }}>Add season</button>
    </div>
    <h2>Booking</h2>
    <div className="card f" style={{ gridTemplateColumns: '1fr' }}>
      <label>Cancellation terms<textarea name="cancellation" rows={2} maxLength={300} defaultValue={S.cancellation} /></label>
      <label>Contact email shown to guests<input name="contactEmail" type="email" defaultValue={S.contactEmail} /></label>
      <label className="sw"><input type="checkbox" name="real" defaultChecked={!S.sample} />These rates and terms are real, not samples</label>
      {num('advisorPct', 'Travel advisor commission, % of the nights (0 for none)', S.advisorPct ?? 0, 0.5)}
      {me.team && <label className="sw"><input type="checkbox" name="payOnline" defaultChecked={!!S.payOnline} />Guests can pay by card on their own page once approved (needs Stripe)</label>}
      {me.team ? <label className="sw"><input type="checkbox" name="instantBook" defaultChecked={S.instantBook} />Take payment online without approval (needs Stripe)</label>
        : <p className="small">{S.instantBook ? 'Guests pay online when they book, without waiting for approval.' : 'Guests ask first, and you approve each stay.'} Ask a Superadmin to change this.</p>}
    </div>
    <button>Save rates</button>
  </form>;
}
