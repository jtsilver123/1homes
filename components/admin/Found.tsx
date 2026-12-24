import { useEffect, useState } from 'react';
import { toCheck } from '@/lib/found';
import { fmt, usd } from '@/lib/format';
import { RULE } from '@/lib/rules';
import { store } from '@/lib/store';
import type { Booking } from '@/lib/types';
import { More, Sure, dates, type ViewProps } from './shared';

const HOW = { email: 'the same email', phone: 'the same phone number', name: 'the same name', dates: 'the same dates, under another name' };
const day = (d: string) => fmt(d, { month: 'long', day: 'numeric', year: 'numeric' });

/** For the owner: why our fee is on a stay they typed in. */
export const whyFee = (b: Partial<Booking>) => b.claim && !b.sent && b.claim.why !== 'dates' ? `This guest first asked for this home on our site on ${day(b.claim.since)}, so our fee applies until ${day(b.claim.until)}. It has ${HOW[b.claim.why]}. If you already knew them, tell us and we will take the fee off.` : '';

/** For us only: stays where the guest may be one we introduced. */
export function WhoseGuest({ home, bookings, settings, act, edit, me }: ViewProps) {
  const list = me.team && +home.direct_pct > 0 ? bookings.filter(b => toCheck(b, settings.payOnline)) : [];
  const settle = (b: Booking, ours: boolean) => act(() => store.settleGuest(b.id, ours), ours ? 'Saved. Our fee stays on this stay.' : 'Saved. This stay is free for the owner.');
  return <>{list.map(b => <article className="card nextup" key={b.id}><div><b>Did we find {b.name || 'this guest'}?</b><p className="small">{toCheck(b, settings.payOnline) === 'paid' ? `They found the home here, and ${dates(b)} is marked as paid, but ${usd(b.paid - b.card_paid)} of it did not come through us.` : `${dates(b)} was ${b.channel ? 'added as a booking-site stay' : 'added by the owner'}. We know a guest here from ${day(b.claim!.since)} with ${HOW[b.claim!.why]}. ${b.claim!.flag ? 'No fee is on it now.' : 'Our fee is on it now.'}`}</p></div>
    <div className="acts"><button className="ghost" onClick={() => edit(b)}>Open the stay</button>{b.channel ? <button className="ghost" onClick={() => settle(b, false)}>I have looked at it</button> : <><Sure label="We found them" look="ghost" ask={`Our fee ${b.sent ? 'goes on' : 'stays on'} this stay.`} yes="Yes, keep our fee" no="Not yet" go={() => settle(b, true)} /><Sure label="The owner’s own guest" look="ghost" ask="This stay becomes free for the owner." yes="Yes, make it free" no="Not yet" go={() => settle(b, false)} /></>}</div></article>)}</>;
}

/** The one rule every main owner agrees to. New owners do it when they apply; this asks anyone who has not. */
export function Rule({ main, me, home, act }: ViewProps) {
  const [need, setNeed] = useState(false), ask = main && !me.team && !home.data.stayOnly && !home.data.ours;
  useEffect(() => { if (ask) store.agreed().then(ok => setNeed(!ok), () => {}); }, [ask]);
  if (!ask || !need) return null;
  return <article className="card stack"><h3>One rule to agree to</h3><p style={{ whiteSpace: 'pre-line' }}>{RULE}</p><div className="acts"><button onClick={async () => { if (await act(() => store.agree(), 'Thank you. That is saved.')) setNeed(false); }}>I agree</button></div></article>;
}

export const RuleAgain = () => <More title="Our rule about guests" hint="Who counts as yours, and who we found"><p style={{ whiteSpace: 'pre-line' }}>{RULE}</p></More>;
