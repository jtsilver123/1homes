import { useState } from 'react';
import { usd } from '@/lib/format';
import { paysOwner } from '@/lib/found';
import { arrived, partly } from '@/lib/messages';
import { store } from '@/lib/store';
import type { Booking } from '@/lib/types';
import type { ViewProps } from './shared';

/** What a guest who pays directly still owes, or 0. */
export const owes = (b: Partial<Booking>, payOnline?: boolean) => b.status === 'confirmed' && !b.channel && !b.gift?.from && (paysOwner(b as Booking, payOnline)) ? Math.max(0, Number(b.total ?? 0) - Number(b.paid ?? 0)) : 0;

/** The one way to say that a guest's money came, wherever the stay is shown. It marks the stay and emails the guest. */
export function Arrived({ b, home, act, say, done, look = '' }: { b: Booking; done?(): void; look?: string } & Pick<ViewProps, 'home' | 'act' | 'say'>) {
  const [step, setStep] = useState<'' | 'ask' | 'part'>(''), [some, setSome] = useState(''), [busy, setBusy] = useState(false);
  const left = Number(b.total) - Number(b.paid), first = b.name.split(' ')[0] || 'the guest', mail = !!home.data.ours && !home.data.payOnline && !!b.email;
  const take = async (n: number) => {
    setBusy(true); const all = n >= left, was = Number(b.paid);
    if (await act(() => store.update(b.id, { paid: all ? Number(b.total) : was + n }, { paid: was }), all ? `Marked as paid.${mail ? ` ${first} has an email.` : ''}` : `${usd(n)} received. ${usd(left - n)} is still to come.`, () => store.update(b.id, { paid: was }, { paid: all ? Number(b.total) : was + n }))) {
      if (mail) try { const page = `${location.origin}/stay/${b.guest_key}`; await store.write(b.id, all ? arrived(b, n, page) : partly(b, n, left - n, page), true); } catch { say('Saved, but the email to the guest did not go. Please tell them yourself.', true); }
      setStep(''); setSome(''); done?.();
    }
    setBusy(false);
  };
  if (!step) return <button type="button" className={look} aria-label={`The money from ${b.name || 'this guest'} has arrived`} onClick={() => setStep('ask')}>It has arrived</button>;
  const n = Math.round(+some * 100) / 100;
  return <span className="acts sure" role="group" aria-label="Has the money arrived?">{step === 'ask' ? <><span>Is all {usd(left)} in your account?{mail && ` We email ${first}.`}</span>
    <button type="button" autoFocus disabled={busy} onClick={() => take(left)}>{busy ? 'One moment…' : 'Yes, all of it'}</button><button type="button" className="ghost" disabled={busy} onClick={() => setStep('part')}>Only part of it</button><button type="button" className="link" disabled={busy} onClick={() => setStep('')}>Not yet</button></>
    : <><label>How much arrived, $<input type="number" inputMode="decimal" min="1" step="0.01" autoFocus value={some} onChange={e => setSome(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (n > 0 && n <= left && !busy) take(n); } }} /></label><button type="button" disabled={busy || !(n > 0 && n <= left)} onClick={() => take(n)}>{busy ? 'One moment…' : 'Save'}</button><button type="button" className="link" disabled={busy} onClick={() => setStep('ask')}>Go back</button>{n > left && <span className="err" role="alert">That is more than the {usd(left)} still to come.</span>}</>}</span>;
}
