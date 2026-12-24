'use client';
import { useEffect, useState } from 'react';
import { loadConnectAndInitialize, type StripeConnectInstance } from '@stripe/connect-js/pure';
import { ConnectAccountManagement, ConnectAccountOnboarding, ConnectComponentsProvider, ConnectNotificationBanner, ConnectPayouts } from '@stripe/react-connect-js';
import { store } from '@/lib/store';
import type { HomeRow } from '@/lib/types';
import type { ViewProps } from '@/components/admin/shared';

const KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';
// Stripe's forms take these and nothing else, so our type and colours are set here rather than in CSS.
const LOOK = { overlays: 'dialog' as const, variables: {
  fontFamily: 'Jost, Futura, sans-serif', fontSizeBase: '16px', borderRadius: '14px', buttonBorderRadius: '999px', spacingUnit: '10px', colorPrimary: '#22201c', colorBackground: '#ffffff', colorText: '#22201c', colorSecondaryText: '#635d53', colorDanger: '#9d2b16', colorBorder: '#a1978a',
  buttonPrimaryColorBackground: '#22201c', buttonPrimaryColorText: '#ffffff', formAccentColor: '#56613f', formHighlightColorBorder: '#56613f', actionPrimaryColorText: '#56613f',
} };
const font = [{ cssSrc: 'https://fonts.googleapis.com/css2?family=Jost:wght@400;500&display=swap' }];

/** Bank details and payouts, inside our admin. Stripe draws the forms and keeps what is typed; we never see it. */
export function Bank({ home, act, say, reload }: { home: HomeRow } & Pick<ViewProps, 'act' | 'say'> & { reload(): Promise<void> }) {
  const [country, setCountry] = useState<'' | 'US' | 'CA'>(''), [stripe, setStripe] = useState<StripeConnectInstance>(), [busy, setBusy] = useState(false), [ready, setReady] = useState(home.payouts_on);
  useEffect(() => { setStripe(undefined); setReady(home.payouts_on); }, [home.id, home.payouts_on]);
  // Stripe can finish checking after the owner has left its form, so ask again whenever this opens.
  useEffect(() => { if (home.stripe_account && !home.payouts_on && !store.demo) store.bankReady(home.id).then(ok => { if (ok) reload(); }, () => {}); }, [home.id, home.stripe_account, home.payouts_on, reload]);
  const open = async () => {
    setBusy(true);
    await act(async () => {
      const first = await store.bankSession(home.id, country || undefined); // an error here shows in our words, not inside Stripe's form
      let used = false;
      setStripe(loadConnectAndInitialize({ publishableKey: KEY, appearance: LOOK, fonts: font, fetchClientSecret: async () => { if (used) return store.bankSession(home.id); used = true; return first; } }));
    }, '');
    setBusy(false);
  };
  const finished = async () => {
    try { const ok = await store.bankReady(home.id); setReady(ok); say(ok ? 'Bank connected' : 'Saved, but not finished yet. Stripe is checking your details or needs one more. Please come back later to see.'); await reload(); }
    catch { say('We could not check the bank yet. Try again in a minute.', true); }
  };
  if (store.demo) return <div className="card"><h3>{home.payouts_on ? 'Bank connected (sample)' : 'Connect your bank'}</h3><p>{home.payouts_on ? 'Payouts and bank details show here once Stripe is connected.' : 'Once Stripe is connected, owners enter their details and choose their bank right here.'}</p></div>;
  if (!KEY) return <div className="card"><h3>Bank setup is not open yet</h3><p>It starts once Stripe is connected.</p></div>;
  if (!stripe) return <div className="card"><h3>{ready ? 'Your bank is connected' : home.stripe_account ? 'Finish connecting your bank' : 'Connect your bank'}</h3>
    <p>{ready ? 'See each deposit, or change your bank.' : 'Add your details and choose your bank here. A payment company called Stripe checks them and keeps them private. We never see your bank or ID numbers. A small Stripe window may open to check it is you.'}</p>
    <div className="acts" style={{ marginTop: 14 }}>
      {!home.stripe_account && <label>Where is your bank?<select value={country} onChange={e => setCountry(e.target.value as 'US' | 'CA')}><option value="">Choose a country</option><option value="US">United States</option><option value="CA">Canada</option></select></label>}
      <button disabled={busy || (!home.stripe_account && !country)} onClick={open}>{busy ? 'Opening…' : ready ? 'View deposits and bank' : 'Continue'}</button>
    </div></div>;
  return <ConnectComponentsProvider connectInstance={stripe}><div className="card">
    {ready ? <><ConnectNotificationBanner /><h3>Deposits to your bank</h3><ConnectPayouts /><h3 style={{ marginTop: 28 }}>Bank and details</h3><ConnectAccountManagement /></> : <ConnectAccountOnboarding onExit={finished} />}
  </div></ConnectComponentsProvider>;
}
