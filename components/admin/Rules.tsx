import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Tip } from '@/components/Tip';
import { usd } from '@/lib/format';
import { asksPrice, hasTerms, ownTerms } from '@/lib/site';
import { Terms } from './Terms';
import { More, saveData, type ViewProps } from './shared';

/** Who may book, and on what terms. Set once. The form starts again whenever saved rules change. */
export function Rules(p: ViewProps) {
  const { cancellation, taxRate, maxGuests, maxAdvanceDays, contactEmail, advisorPct, sample, instantBook, payOnline, notice, payDays, noRefundOnly, askPrice } = p.settings, key = JSON.stringify([cancellation, taxRate, maxGuests, maxAdvanceDays, contactEmail, advisorPct, sample, instantBook, payOnline, notice, payDays, noRefundOnly, askPrice]);
  return <><Form key={key} {...p} /><Terms home={p.home} act={p.act} /></>;
}

function Form({ me, home, settings: S, act, go, mine }: ViewProps) {
  const [ask, setAsk] = useState(''), [need, setNeed] = useState(''), [dirty, setDirty] = useState(false), sure = useRef(false), form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (!dirty) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', stay); return () => removeEventListener('beforeunload', stay); }, [dirty]);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), text = (k: string) => String(d.get(k)), num = (k: string) => +text(k), real = d.has('real'), stop = (k: string, why: string) => { setNeed(why); setAsk(''); (form.current!.elements.namedItem(k) as HTMLElement).focus(); };
    if (real && !hasTerms({ ...S, cancellation: text('cancellation') })) return stop('cancellation', 'Write your own cancellation terms first. Guests cannot book on empty or sample terms.');
    if (real && !text('contactEmail').trim()) return stop('contactEmail', 'Add a contact email first. Without one, guests get no email from us and cannot reply.');
    if (S.sample && real && !sure.current) { setAsk(`${asksPrice(S) ? 'Your rates are' : 'Guests will see'} ${usd(S.baseRate)} a night most of the year, ${S.cleaningFee ? `plus ${usd(S.cleaningFee)} for cleaning` : 'with no cleaning fee'}. Is that right?`); return; }
    setAsk('');
    act(() => saveData(home.id, now => ({
      ...now, taxRate: +(num('taxRate') / 100).toFixed(6), maxGuests: num('maxGuests'), maxAdvanceDays: num('maxAdvanceDays'), cancellation: text('cancellation'), contactEmail: text('contactEmail').trim(), sample: !real, advisorPct: num('advisorPct'), notice: num('notice'), payDays: num('payDays'), askPrice: !d.has('shown'),
      ...me.team && { instantBook: text('pays') === 'instant', payOnline: text('pays') !== 'direct' },
    })), !real ? 'Saved. Guests cannot book until you switch on “Let guests book”.' : S.sample ? 'Booking is on. Guests can ask for dates now.' : 'Saved');
  };
  const num = (name: string, label: string, value: number, step = 1, min = 0, most?: number, tip?: string) => <label><span>{label}{tip && <Tip about={label}>{tip}</Tip>}</span><input aria-label={label} name={name} type="number" min={min} step={step} defaultValue={value} required {...most && { max: most }} /></label>;
  const pays = <fieldset className="opts in-card"><legend>Who can pay, and how</legend>{([
    ['direct', S.ours ? 'Straight to you: Zelle, Venmo or bank transfer' : 'No card payment yet', 'You say yes to each stay, and mark it as paid when the money arrives'],
    ['card', 'By card, once you say yes', 'Needs Stripe. Each stay is marked as paid by itself'],
    ['instant', 'By card, straight away', 'Needs Stripe. Guests book without waiting for your yes'],
  ] as const).map(([k, t, hint]) => <label key={k}><input type="radio" name="pays" value={k} defaultChecked={k === (S.instantBook ? 'instant' : S.payOnline ? 'card' : 'direct')} /><span>{t}<span className="hint">{hint}</span></span></label>)}</fieldset>;
  return <form ref={form} onSubmit={save} onChange={() => { setDirty(true); setAsk(''); setNeed(''); sure.current = false; }} onInvalidCapture={e => { const d = (e.target as HTMLElement).closest('details'); if (d) d.open = true; }}>
    <h2>Booking rules</h2>
    {S.sample && <p className="lead">Three things, then guests can book. Your price is {usd(S.baseRate)} a night most of the year. <button type="button" className="link" onClick={() => go('Rates')}>Change prices</button></p>}
    <div className="card stack">
      {S.noRefundOnly ? <><input type="hidden" name="cancellation" value={S.cancellation} /><p>Every stay is non-refundable. <button type="button" className="link" onClick={() => go('Rates')}>Change this under Prices</button></p></> : <label>Your cancellation terms<span className="hint">{S.cancellation && !ownTerms(S.cancellation) ? 'These are sample words. Write your own.' : 'Guests see these before they book.'}</span><textarea name="cancellation" rows={3} maxLength={300} defaultValue={S.cancellation} aria-describedby={need ? 'need-rule' : undefined} /></label>}
      <label>Contact email shown to guests<span className="hint">Their replies go here.</span><input name="contactEmail" type="email" defaultValue={S.contactEmail || (S.sample && mine ? me.email : '')} /></label>
      <label className="sw tick"><input type="checkbox" name="real" defaultChecked={!S.sample} /><span>My prices are right. Let guests book<span className="hint">It starts when you press Save</span></span></label>
      {S.instantBook ? <input type="hidden" name="shown" value="on" /> : <label className="sw tick"><input type="checkbox" name="shown" defaultChecked={!S.askPrice} /><span>Show my prices to guests<span className="hint">When off, guests ask for dates and you send the price with your yes</span></span></label>}
      {need && <p className="err" id="need-rule" role="alert">{need}</p>}
    </div>
    <More title="Tax, guests, notice and days to pay" hint={`${+(S.taxRate * 100).toFixed(2)}% tax, up to ${S.maxGuests} guests${S.notice ? `, ${S.notice} ${S.notice === 1 ? 'day' : 'days'} of notice` : ''}${S.payDays ? `, ${S.payDays} ${S.payDays === 1 ? 'day' : 'days'} to pay` : ''}`}><div className="stack">
      <div className="f">{num('taxRate', 'Tax, %', +(S.taxRate * 100).toFixed(4), 0.01, 0, undefined, 'Added to what each guest pays. At 0, your page does not mention tax, so the total is all a guest pays. Ask a tax adviser what applies to your home.')}{num('maxGuests', 'Most guests', S.maxGuests, 1, 1)}{num('maxAdvanceDays', 'How many days ahead guests can book', S.maxAdvanceDays, 1, 0, undefined, 'How far ahead your calendar is open. 365 means guests can book up to a year from today.')}</div>
      <div className="f">{num('notice', 'Days of notice before a guest arrives (0 for none)', S.notice ?? 0, 1, 0, 60, 'The shortest time between asking and arriving. With 2, a guest who asks today can arrive in two days at the earliest. Dates you choose for a guest yourself are not held to this.')}{num('payDays', 'Days to pay after you say yes (0 for no date)', S.payDays ?? 0, 1, 0, 60, 'When you say yes, the guest sees a date to pay by, this many days later. If it passes, we remind you and nothing is cancelled.')}</div>
      <p className="small">If a payment is late, we tell you. We never cancel a stay by ourselves.</p>
      {num('advisorPct', 'Travel advisor commission, % of the nights (0 for none)', S.advisorPct ?? 0, 0.5, 0, undefined, 'A travel advisor books for their own client. This is their share of the nights, and you pay them yourself after the stay.')}
    </div></More>
    {me.team ? <More title={S.payOnline || S.instantBook ? 'Card payment' : 'Take cards later'} hint={S.instantBook ? 'On. Guests pay when they book' : S.payOnline ? 'On. Guests pay once you say yes' : S.ours ? 'For now, guests pay you directly' : 'Off'}>{pays}</More>
      : <p className="small">{S.instantBook ? 'Guests pay online when they book, without waiting for approval.' : 'Guests ask first, and you approve each stay.'} Ask our team to change this.</p>}
    {ask && <div className="ask" role="alert"><p>{ask}</p><div className="acts"><button type="button" onClick={() => { sure.current = true; form.current?.requestSubmit(); }}>Yes, let guests book</button><button type="button" className="ghost" onClick={() => go('Rates')}>Change prices</button></div></div>}
    <div className="savebar on"><button>Save</button><span className="small" role="status">{dirty ? 'You have changes to save' : ''}</span></div>
  </form>;
}
