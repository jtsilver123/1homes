import { fmt, usd } from './format.ts';
import type { Booking, HomeRow, Settings } from './types.ts';

/** Where an owner starts. Each [part] must be filled in before it can be switched on, and a lawyer should read it first. */
export const AGREEMENT = `Rental agreement

1. Who this is between
This agreement is between [the owner’s full name] (the owner) and the person who signs below (the guest).

2. The home and the dates
The owner rents [the home’s name and unit] to the guest for the dates, number of guests and price shown on the guest’s booking page. It is a short holiday stay. It does not make the guest a tenant.

3. Who may stay
Only the people the guest has told the owner about may stay, up to the number on the booking. The person who signs must be at least [age] and must stay in the home.

4. Payment and cancelling
The price and the cancellation terms are those shown when the guest booked.

5. Looking after the home
The guest follows the house rules and the rules of the building, and leaves the home as they found it, apart from normal use. No smoking, parties or events unless the owner agrees in writing.

6. Damage
The guest tells the owner about any damage straight away. If there is a damage deposit, it is shown on the booking page. It may be used for damage, missing items or extra cleaning, and the guest is told the reason first.

7. Safety and responsibility
The guest is responsible for the safety of their group, including children, on the terrace and in the pool. [What the owner is and is not responsible for.]

8. If the home cannot be used
[What happens if a storm, a repair or something else outside the owner’s control makes the home unusable.]

9. The law that applies
[The country and state whose law applies, and where a dispute is settled.]
`;
/** The parts still to fill in. */
export const blanks = (text: string) => text.match(/\[[^\]]*\]?/g) ?? [];
export const agreed = (s: Settings) => s.agreement?.live ? s.agreement.text : '';
const day = (d: string) => fmt(d, { month: 'long', day: 'numeric', year: 'numeric' });
/** What a guest signs: their booking, filled in for them, then the owner's words. The same as `to_sign` in 0046_sign.sql. */
export const filled = (b: Pick<Booking, 'name' | 'advisor' | 'checkin' | 'checkout' | 'guests' | 'total' | 'gift' | 'deposit'>, s: Settings) => ['Your booking', !b.advisor?.name && `Guest: ${b.name.trim()}`, `Home: ${s.home?.name ?? ''}`, `Dates: ${day(b.checkin)} to ${day(b.checkout)}`, `Guests: ${b.guests}`,
  b.gift?.from ? 'Price: none, this stay is a gift' : `Total price: ${usd(b.total)}`, !!b.deposit && `Damage deposit: up to ${usd(b.deposit)}`].filter(Boolean).join('\n') + '\n\n' + agreed(s);
/** Whether a guest's card can be kept, which needs card payment to be on. */
export const keepsCards = (h: Pick<HomeRow, 'data'>) => !!h.data.payOnline && !h.data.sample;
