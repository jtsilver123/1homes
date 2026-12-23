// What an owner keeps from the same nights at the same price, rented three ways. Used on /owners.

/** Our share is an example until we agree one with each owner. `card` is Stripe's usual US charge. */
export const OURS = { direct: 10, other: 5, card: 2.9 };
/** What each site says it charges hosts: Airbnb for homes in Mexico, Vrbo since October 29, 2026. Checked December 2026. */
export const SITES = [{ name: 'Airbnb', fee: 16 }, { name: 'Vrbo', fee: 12 }];
export interface Way { keep: number; cost: number }

const less = (total: number, pct: number): Way => { const cost = Math.round(total * pct / 100); return { keep: total - cost, cost }; };
/** `share`: what the building's rental program keeps. The owner reads it off their own agreement. */
export const compare = (total: number, share: number, site: number) => ({ building: less(total, share), site: less(total, site), direct: less(total, OURS.direct + OURS.card) });
/** Some stays booked direct here and the rest on another site, all run from here. `direct` is out of ten. */
export const mixed = (total: number, site: number, direct: number) => less(total, (direct * (OURS.direct + OURS.card) + (10 - direct) * (site + OURS.other)) / 10);
/** How many stays in ten must book direct before an owner keeps at least as much as on that site alone. Null when it never does. */
export const evenAt = (site: number) => Array.from({ length: 11 }, (_, n) => n).find(n => mixed(1e6, site, n).keep >= less(1e6, site).keep) ?? null;
