import type { Booking } from './types.ts';

const pct = (total: number, p: number) => Math.round(Number(total) * Number(p || 0)) / 100;
/** The platform's cut, such as Airbnb's. */
export const channelFee = (b: Pick<Booking, 'total' | 'fee_pct'>) => pct(b.total, b.fee_pct);
/** Our cut, at the rate saved when the stay was booked. */
export const ourFee = (b: Pick<Booking, 'total' | 'our_pct'>) => pct(b.total, b.our_pct);
/** What the owner keeps, before Stripe's card charge on stays paid here. */
export const kept = (b: Pick<Booking, 'total' | 'fee_pct' | 'our_pct'>) => Math.round((Number(b.total) - channelFee(b) - ourFee(b)) * 100) / 100;
