import type { Home, Settings } from './types.ts';

/** The site's own name. A plain working name until the owners choose one. */
export const BRAND = 'Cabo Private Stays';
/** Logos for the admin, only with permission, e.g. { Airbnb: '/logos/airbnb.svg' }. Colored initials show otherwise. */
export const LOGOS: Record<string, string> = {};

const BLANK: Home = {
  name: 'Untitled home', area: 'Cabo San Lucas', headline: '', tagline: '', intro: '', bedrooms: 0, bedCount: 0, bathrooms: 0, sqft: 0, beds: '', inside: '', building: '', amenities: '',
  placeTitle: '', placeText: '', nearby: '', gettingHere: '', arrival: '', rules: '', photos: [],
};
/** A home's details: what its owners saved, with blanks for the rest. */
export const homeOf = (s: Settings): Home => ({ ...BLANK, ...Object.fromEntries(Object.entries(s.home ?? {}).filter(([, v]) => v != null)) });
/** "3 bedrooms, 4 beds, 3.5 bathrooms, 8 guests", leaving out what is not known. */
export const factsOf = (s: Settings): [string, string][] => {
  const h = homeOf(s), one = (n: number, w: string): [string, string][] => n ? [[n.toLocaleString('en-US'), n === 1 ? w : w + 's']] : [];
  return [...one(h.bedrooms, 'bedroom'), ...one(h.bedCount, 'bed'), ...one(h.bathrooms, 'bathroom'), ...one(s.maxGuests, 'guest'), ...(h.sqft ? [[h.sqft.toLocaleString('en-US'), 'square feet'] as [string, string]] : [])];
};
export const slugOf = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** The first home. The same details are the starting row in supabase/migrations/0006_homes.sql. The name is a working name; the amenities need confirming. */
const FIRST: Home = {
  property: 'one', plan: 'medano-residence', name: BRAND, area: 'Médano Beach, Cabo San Lucas',
  headline: 'A private home, with pools and the beach downstairs',
  tagline: 'A three-bedroom condo above Médano Beach, facing Land’s End across the bay.',
  intro: 'Three bedrooms, a full kitchen and a covered terrace, finished in wood, local stone and hand-applied stucco. It is a private condo in a larger building with shared pools. Médano is the main swimming beach in Cabo San Lucas. The marina is next door. You book with the people who own the home.',
  bedrooms: 3, bedCount: 4, bathrooms: 3.5, sqft: 3473,
  beds: 'Two king rooms and a third with two queens.',
  inside: 'A plunge pool on the terrace, full kitchen, washer and dryer, WiFi, TVs, Bluetooth speaker and Nespresso machine.',
  building: 'A private condo in a larger building.',
  amenities: 'There is also a food truck by the beach.',
  placeTitle: 'Médano Beach, on foot',
  placeText: 'Most beaches here are too rough for swimming. Médano Beach is on the calmer bay. Walk to dinner, or take a water taxi out to the arch.',
  nearby: 'The marina, for fishing charters, whale trips and boats to Land’s End.',
  gettingHere: 'Los Cabos International (SJD) is around 50 minutes by road.',
  arrival: 'Check in from 3 pm. Check out by noon.',
  rules: 'No pets; service animals are welcome. The home is smoke-free.',
  photos: [
    { id: 'hero', name: 'Living room', text: 'The glass folds back and the room becomes part of the terrace.', src: '/home/hero-hd.webp' },
    { id: 'living', name: 'The sofa', text: 'A wraparound sofa, facing the arch.', src: '/home/living-hd.webp' },
    { id: 'dining', name: 'Dining table', text: 'A long table under clay lamps, for the fish you caught that morning.', src: '/home/dining-hd.webp' },
    { id: 'kitchen', name: 'Kitchen', text: 'A full kitchen with a stone island to gather around.', src: '/home/kitchen-hd.webp' },
    { id: 'terrace', name: 'Terrace', text: 'Covered for the middle of the day, open to the breeze, with deep sofas and the water in front of you.', src: '/home/terrace-hd.webp' },
    { id: 'pool', name: 'Plunge pool', text: 'A private plunge pool, with the bay behind it. Good before breakfast and better after the beach.', src: '/home/pool-hd.webp' },
    { id: 'primary', name: 'King bedroom, bay view', text: 'A king bed, cotton sheets and Land’s End in the window. Wake up and check the water from bed.', src: '/home/primary-hd.webp' },
    { id: 'king2', name: 'King bedroom, marina view', text: 'A second king room, with a balcony that looks over the marina.', src: '/home/king2-hd.webp' },
    { id: 'twin', name: 'Third bedroom', text: 'Two queen beds, for kids or for friends.', src: '/home/twin-hd.webp' },
    { id: 'bath', name: 'Bathroom with a tub', text: 'A deep soaking tub between glass showers, with a sink on each side.', src: '/home/bath-hd.webp' },
    { id: 'bath2', name: 'Bathroom with a shower', text: 'A rain shower, a long stone sink and robes to come back to.', src: '/home/bath2-hd.webp' },
  ],
};

/** Terms that came with the site. Booking stays closed on these; the database has the same two in own_terms() (0030_safety_gaps.sql). */
const SAMPLE_TERMS = ['Full refund up to 60 days before arrival, half up to 30 days, none after that.', 'Cancel 60 days or more before you arrive for a full refund. Cancel 30 to 59 days before and you get half back. After that, there is no refund.'];
const words = (s?: string | null) => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Has the owner written their own cancellation terms? Spaces, capitals and punctuation do not count. */
export const ownTerms = (s?: string | null) => !!words(s) && !SAMPLE_TERMS.some(x => words(x) === words(s));
/** What a guest agrees to at the non-refundable rate. The same words as no_refund_terms() in 0036_easier_rates.sql. */
export const NO_REFUND = 'This is the non-refundable rate. If you cancel, nothing is paid back. If the owners have to cancel, you get everything back.';
type Terms = Pick<Settings, 'cancellation' | 'noRefundOnly'>;
/** The terms a guest books on, unless they choose the non-refundable rate. */
export const termsOf = (S: Terms) => S.noRefundOnly ? NO_REFUND : S.cancellation;
/** Can booking open on these? The database asks the same in open_booking() (0040_no_refunds.sql). */
export const hasTerms = (S: Terms) => !!S.noRefundOnly || ownTerms(S.cancellation);
/** Do guests ask before they see a price? Never where they pay by card straight away. As price_hidden() in 0041_ask_price.sql. */
export const asksPrice = (S: Pick<Settings, 'askPrice' | 'instantBook'>) => !!S.askPrice && !S.instantBook;
/** The settings anyone may read. The same as public_settings() in the database. */
export const publicSettings = (S: Settings): Settings => asksPrice(S) ? { ...S, baseRate: 0, cleaningFee: 0, noRefund: 0, seasons: S.seasons.map(s => ({ ...s, rate: 0 })) } : S;
/** Goes beside every price until the owner says the prices are real. */
export const sampleNote = (S: Pick<Settings, 'sample'>) => S.sample ? ' Sample rates.' : '';

/** Sample settings: demo mode, and what the price tests compare against the database's starting row. */
export const SAMPLE: Settings = {
  baseRate: 1450, cleaningFee: 350, taxRate: 0, minNights: 4, maxGuests: 8, maxAdvanceDays: 540,
  seasons: [
    { name: 'Christmas and New Year', from: '12-20', to: '01-04', rate: 3200, minNights: 7 },
    { name: 'Presidents’ week', from: '02-12', to: '02-22', rate: 2250, minNights: 4 },
    { name: 'Spring break and Easter', from: '03-08', to: '04-20', rate: 2250, minNights: 4 },
    { name: 'Thanksgiving week', from: '11-20', to: '11-30', rate: 2000, minNights: 4 },
    { name: 'High season', from: '01-05', to: '04-30', rate: 1950, minNights: 4 },
    { name: 'Early December', from: '12-01', to: '12-19', rate: 1650, minNights: 4 },
    { name: 'Summer', from: '06-01', to: '08-14', rate: 1350, minNights: 4 },
    { name: 'Late summer', from: '08-15', to: '10-10', rate: 1200, minNights: 4 },
  ],
  cancellation: SAMPLE_TERMS[1],
  contactEmail: '', instantBook: false, sample: true, home: FIRST,
};
