import type { Booking } from './types.ts';

const pct = (total: number, p: number) => Math.round(Number(total) * Number(p || 0)) / 100;
/** The platform's cut, such as Airbnb's. */
export const channelFee = (b: Pick<Booking, 'total' | 'fee_pct'>) => pct(b.total, b.fee_pct);
/** Our cut, at the rate saved when the stay was booked. */
export const ourFee = (b: Pick<Booking, 'total' | 'our_pct'>) => pct(b.total, b.our_pct);
/** Who a commission goes to. */
export const sender = (b: Partial<Pick<Booking, 'advisor' | 'partner_name'>>) => b.partner_name || b.advisor?.name || 'the travel advisor';
/** What a travel advisor is owed. Fixed when the stay was booked. */
export const advisorFee = (b: Partial<Pick<Booking, 'advisor_fee'>>) => Number(b.advisor_fee ?? 0);
/** What the owner keeps, before Stripe's card charge on stays paid here. */
export const kept = (b: Pick<Booking, 'total' | 'fee_pct' | 'our_pct'> & Partial<Pick<Booking, 'advisor_fee'>>) => Math.round((Number(b.total) - channelFee(b) - ourFee(b) - advisorFee(b)) * 100) / 100;
