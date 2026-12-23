import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { errorText, fmt, usd } from '@/lib/format';
import { SITE } from '@/lib/site';
import { store } from '@/lib/store';
import type { Channel, Status } from '@/lib/types';
import { LABEL, sourceOf, type Draft, type Say } from './shared';

const CHOICES: Status[] = ['request', 'confirmed', 'blocked', 'declined', 'cancelled'];

const confirmation = (b: Draft) => {
  const long = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }), total = b.total ?? 0, due = total - (b.paid ?? 0);
  return `Hi ${(b.name ?? '').split(' ')[0]},\n\nYour stay at ${SITE.name} is confirmed: ${long(b.checkin)} to ${long(b.checkout)}${b.guests ? `, ${b.guests} guests` : ''}.\n\nTotal: ${usd(total)}${due > 0 ? `\nStill due: ${usd(due)}` : '\nPaid in full.'}\n\nCheck-in is from 3 pm and check-out is by 12 pm. Reply here with your flight details and any questions.`;
};

export function EditStay({ b, channels, toast, say, saved, close }: { b: Draft; channels: Channel[]; toast: ReactNode; say: Say; saved(): Promise<void>; close(): void }) {
  const ref = useRef<HTMLDialogElement>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [fee, setFee] = useState(String(b.fee_pct ?? 0)), id = b.id;
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k) ?? '');
    if (t('checkout') <= t('checkin')) { setError('Departure must be after arrival.'); return; }
    const n = {
      checkin: t('checkin'), checkout: t('checkout'), name: t('name'), status: t('status') as Status, email: t('email'), phone: t('phone'),
      guests: +t('guests') || null, total: +t('total') || 0, paid: +t('paid') || 0, fee_pct: +fee || 0, notes: t('notes'),
      channel: b.uid ? b.channel ?? null : t('channel') || null,
    };
    setBusy(true); setError('');
    try { await (id ? store.update(id, n) : store.insert(n)); await saved(); close(); say('Saved'); }
    catch (x) { setError(errorText(x)); setBusy(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(confirmation(b)); say('Copied'); } catch { say('Copy was blocked by the browser.', true); } };

  return <dialog ref={ref} onClose={close} aria-labelledby="edit-title"><form onSubmit={save}>
    <h3 id="edit-title">{id ? b.name || LABEL[b.status] : b.status === 'blocked' ? 'Block dates' : 'Add booking'}</h3>
    {id && <p className="small">{sourceOf({ channel: b.channel ?? null }, channels)}{b.message ? `: “${b.message}”` : ''}</p>}
    <div className="f"><label>Arrival<input name="checkin" type="date" required defaultValue={b.checkin} /></label><label>Departure<input name="checkout" type="date" required defaultValue={b.checkout} /></label></div>
    <div className="f"><label>{b.status === 'blocked' ? 'Reason' : 'Name'}<input name="name" defaultValue={b.name} /></label>
      <label>Status<select name="status" defaultValue={b.status}>{(CHOICES.includes(b.status) ? CHOICES : [...CHOICES, b.status]).map(k => <option key={k} value={k}>{LABEL[k]}</option>)}</select></label></div>
    <div className="f"><label>Email<input name="email" type="email" defaultValue={b.email} /></label><label>Phone<input name="phone" type="tel" defaultValue={b.phone} /></label><label>Guests<input name="guests" type="number" min="1" max="20" defaultValue={b.guests ?? ''} /></label></div>
    <div className="f"><label>Total, $<input name="total" type="number" min="0" step="0.01" defaultValue={b.total ?? ''} /></label><label>Paid, $<input name="paid" type="number" min="0" step="0.01" defaultValue={b.paid ?? ''} /></label></div>
    <div className="f"><label>Source<select name="channel" disabled={!!b.uid} defaultValue={b.channel ?? ''} onChange={e => setFee(String(channels.find(c => c.id === e.target.value)?.fee ?? 0))}><option value="">Direct</option>{channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Platform fee, %<input type="number" min="0" max="100" step="0.01" value={fee} onChange={e => setFee(e.target.value)} /></label></div>
    <label>Private notes<textarea name="notes" rows={2} defaultValue={b.notes} /></label>
    {b.uid && <p className="small">Dates and status follow the channel’s calendar. Change or cancel the stay there.</p>}
    <p className="err" role="alert">{error}</p>
    <div className="acts"><button disabled={busy}>Save</button><button type="button" className="ghost" onClick={close}>Close</button>{b.status === 'confirmed' && b.email && <><a className="btn ghost" href={`mailto:${encodeURIComponent(b.email)}?subject=${encodeURIComponent(`Your stay at ${SITE.name} is confirmed`)}&body=${encodeURIComponent(confirmation(b))}`}>Email the guest</a><button type="button" className="ghost" onClick={copy}>Copy confirmation email</button></>}</div>
  </form>{toast}</dialog>;
}
