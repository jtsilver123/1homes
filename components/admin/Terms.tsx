import { useEffect, useRef, useState } from 'react';
import { AGREEMENT, blanks } from '@/lib/agreement';
import { Signature } from '../Signature';
import { errorText, fmt, usd } from '@/lib/format';
import { add, today } from '@/lib/pricing';
import { store } from '@/lib/store';
import type { Booking, StayTerms } from '@/lib/types';
import { More, Sure, day, saveData, type ViewProps } from './shared';

/** The rental agreement and the damage deposit. Both apply to stays booked from then on. */
export function Terms({ home, act }: Pick<ViewProps, 'home' | 'act'>) {
  const was = home.data.agreement, live = !!was?.live, [text, setText] = useState(was?.text ?? AGREEMENT), [amount, setAmount] = useState(String(home.data.deposit ?? '')), left = blanks(text), next = left[0] ?? '', box = useRef<HTMLTextAreaElement>(null);
  // Takes them to the next part and selects it, so typing replaces it.
  const show = () => { const t = box.current, i = text.indexOf(next); if (!t) return; t.focus(); t.setSelectionRange(i, i + next.length); t.scrollTop = t.scrollHeight * i / text.length - t.clientHeight / 3; t.scrollIntoView({ block: 'center' }); };
  const put = (on: boolean, done: string) => act(() => saveData(home.id, s => ({ ...s, agreement: { text: text.trim(), live: on } })), done);
  const n = Math.round(+amount || 0);
  return <div style={{ marginTop: 28 }}>
    <h2>Protect your home</h2>
    <More id="agreement" title="Rental agreement" hint={live ? 'On. Guests sign it on their page' : left.length ? `Off. ${left.length} ${left.length === 1 ? 'part' : 'parts'} to fill in` : 'Off. Ready to turn on'}>
      <p>Guests who book direct read this and sign with their name, {home.data.instantBook ? 'after' : 'before'} they pay and before they see how to get in. Their name, dates, guests and price are filled in at the top for them.</p>
      {live ? <p>If you change the words, please have your lawyer read them again. Guests who already signed keep the words they signed.</p> : <ol className="steps">
        <li><b>Fill in the parts in [brackets].</b> {left.length ? <>{left.length} left. The next one is “{next.replace(/[[\]]/g, '').replace(/\.$/, '')}”. <button type="button" className="link" onClick={show}>Show me where</button></> : 'Done.'}</li>
        <li><b>Ask a lawyer to read it.</b> Choose one who knows Mexican rentals. This is a starting point, not legal advice. Ask your building too, in case it needs its own form.</li>
        <li><b>Turn it on.</b> Guests can then read it before they ask for dates. Stays already booked do not change.</li></ol>}
      <label>Your agreement<textarea ref={box} rows={14} maxLength={30000} value={text} onChange={e => setText(e.target.value)} /></label>
      {left.length > 0 && <p className="small" role="status">{left.length} {left.length === 1 ? 'part' : 'parts'} in [brackets] still to fill in. {live ? 'You can save once they are done.' : 'Save as you go. The button to turn it on appears here once they are done.'}</p>}
      <div className="acts">{live ? <><button disabled={text.trim() === was!.text || left.length > 0} onClick={() => put(true, 'Saved. Guests sign this from now on.')}>Save</button><button className="ghost" onClick={() => put(false, 'Off. New guests are not asked to sign.')}>Turn it off</button></>
        : <>{!left.length && <Sure label="Turn it on" look="" ask="Has a lawyer read it?" yes="Yes, turn it on" no="Not yet" go={() => put(true, 'On. Guests who book from now on sign it.')} />}<button className={left.length ? '' : 'ghost'} onClick={() => put(false, 'Saved. It is still off.')}>Save for later</button></>}</div>
    </More>
    <More id="deposit" title="Damage deposit" hint={home.data.deposit ? `Up to ${usd(home.data.deposit)}` : 'Off'}>
      <p>{home.data.payOnline ? home.data.ours ? 'When a guest who found you here pays by card, their card is kept. Nothing is charged unless something is damaged. You say what happened, the guest hears why, and then you choose what to charge.' : 'When a guest who found you here pays, we keep their card. Nothing is charged unless something is damaged. You tell us, we look at it, and the guest hears why first.' : 'Your guests see the amount, and you arrange it with them yourself. Keeping a card here starts once card payment is on.'}</p>
      <p className="small">A guest you send pays you directly, so you arrange the deposit with them too. A kept card can still be refused, so it is not a guarantee or an insurance.</p>
      <label>The most you could charge, $<span className="hint">Leave it empty for no deposit</span><input type="number" min="0" max="25000" step="50" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <div className="acts"><button disabled={n === (home.data.deposit ?? 0) || n < 0 || n > 25000} onClick={() => act(() => saveData(home.id, s => ({ ...s, deposit: n })), n ? `Saved. Guests who book from now on see a deposit of ${usd(n)}.` : 'Saved. No deposit from now on.')}>Save</button></div>
    </More>
  </div>;
}

/** On a stay: whether they signed, what was sent, and asking for the deposit. */
export function StayPromise({ b, team, ours, direct, say }: { b: Booking; /** They pay the owner, so nothing is collected here. */ direct: boolean; team: boolean; /** Our own home, so the person asking also decides. */ ours: boolean } & Pick<ViewProps, 'say'>) {
  const [t, setT] = useState<StayTerms>(), [open, setOpen] = useState(false), [amount, setAmount] = useState(''), [why, setWhy] = useState(''), [error, setError] = useState('');
  const load = () => store.stayTerms(b.id).then(setT, () => {});
  useEffect(() => { load(); }, [b.id]);
  if (!t || b.status !== 'confirmed' || (!b.needs_sign && !b.deposit && !t.mailed.length)) return null;
  const d = t.deposit, can = d && !d.dropped_at && !d.asked_at && b.checkin <= today() && add(b.checkout, 14) >= today();
  const go = async (f: () => Promise<boolean>, done: string) => { setError(''); try { const told = await f(); say(`${done} ${told ? 'The guest has an email.' : 'No email was sent, so please tell the guest.'}`, !told); setOpen(false); setAmount(''); setWhy(''); await load(); } catch (x) { setError(errorText(x)); } };
  // Not a form, because the stay's own form is around it.
  const fields = (l: string, hint: string, max: number) => <><label>Amount, $<input type="number" min="0" max={max} step="1" value={amount} onChange={e => setAmount(e.target.value)} /></label><label>{l}<span className="hint">{hint}</span><textarea rows={3} maxLength={1000} value={why} onChange={e => setWhy(e.target.value)} /></label></>;
  return <div className="promise" onInput={e => e.stopPropagation()}>
    <dl className="facts">
      {b.needs_sign && <div><dt>Agreement</dt><dd>{t.signed ? <><Signature name={t.signed.name} />Signed by {t.signed.name}, {day(t.signed.at)}<details><summary>Read what they signed</summary><p className="small" style={{ whiteSpace: 'pre-wrap' }}>{t.signed.words}</p></details></> : b.checkout <= today() ? 'Not signed.' : 'Not signed yet. Their page asks them to, before it shows how to pay.'}</dd></div>}
      {!!b.deposit && <div><dt>Damage deposit</dt><dd>Up to {usd(b.deposit)}. {direct ? 'Arrange this with them yourself. Nothing is collected here.' : !d ? 'No card yet.' : d.answered_at ? d.taken ? `${usd(d.taken)} was charged. ${d.answer}` : `Nothing was charged. ${d.answer}` : d.asked_at ? `${team && !ours ? 'The owner' : 'You'} asked for ${usd(d.asked!)} on ${day(d.asked_at)}. ${team ? '' : ours ? 'It is waiting for an answer.' : 'We are looking at it.'}` : d.dropped_at ? 'Finished. The card is no longer kept.' : `Their card is kept until ${fmt(add(b.checkout, 14))}.`}</dd></div>}
      {t.mailed.length > 0 && <div><dt>Emails sent</dt><dd>{t.mailed.map(m => `${m.kind === 'arrival' ? 'Before arrival' : 'Before leaving'}, ${day(m.at)}`).join('. ')}</dd></div>}
    </dl>
    {can && (open ? <div className="ask">{fields('What was damaged?', 'Say what it costs to put right. The guest reads this.', b.deposit!)}<div className="acts"><button type="button" onClick={() => go(() => store.askDeposit(b.id, +amount, why), ours ? 'Saved. Nothing is charged yet.' : 'Sent to our team. Nothing is charged yet.')}>Ask for {+amount > 0 ? usd(+amount) : 'it'}</button><button type="button" className="ghost" onClick={() => setOpen(false)}>Go back</button></div></div> : <button type="button" className="link" onClick={() => setOpen(true)}>Something was damaged</button>)}
    {team && d?.asked_at && !d.answered_at && <div className="ask"><p>“{d.why}”</p>{fields('Why you decided this', ours ? 'The guest reads it.' : 'The guest and the owner read it.', d.asked!)}<div className="acts"><Sure look="" label={+amount > 0 ? `Charge ${usd(+amount)}` : 'Say no, charge nothing'} ask={+amount > 0 ? `Charge the guest’s card ${usd(+amount)} now?` : 'Close this and charge nothing?'} yes="Yes, do it" no="Go back" go={() => go(() => store.closeDeposit(b.id, +amount || 0, why), +amount > 0 ? ours ? 'Charged.' : 'Charged. Send it on to the owner in Stripe.' : 'Closed. Nothing was charged.')} /></div></div>}
    <p className="err" role="alert">{error}</p>
  </div>;
}
