import type { Home, Settings } from './types.ts';

export const ROOMS = { hero: 'Opening view', living: 'Living room', dining: 'Dining table', kitchen: 'Kitchen', terrace: 'Terrace', pool: 'Plunge pool', primary: 'King bedroom, bay view', king2: 'King bedroom, marina view', twin: 'Third bedroom', bath: 'Bathroom with a tub', bath2: 'Bathroom with a shower' };
export type Room = keyof typeof ROOMS;

interface SiteConfig {
  home: Home;
  logos: Record<string, string>;
  demo: Settings;
}

export const SITE: SiteConfig = {
  // Shown until the owners save their own under Home in the admin. The name is a working name; beds, pool and amenities need confirming.
  home: {
    name: 'Casa Arco',
    beds: 'Two king rooms and a third with two doubles.',
    amenities: 'Three pools, a spa, a gym, beachfront access and a beachside food truck.',
    pool: true,
    photos: { hero: '/home/hero.webp', living: '/home/living.webp', dining: '/home/dining.webp', kitchen: '/home/kitchen.webp', terrace: '/home/terrace.webp', pool: '/home/pool.webp', primary: '/home/primary.webp', king2: '/home/king2.webp', twin: '/home/twin.webp', bath: '/home/bath.webp', bath2: '/home/bath2.webp' },
  },

  // Logos for the admin, only with permission, e.g. { Airbnb: '/logos/airbnb.svg' }. Colored initials show otherwise.
  logos: {},

  // Demo-mode settings. Once Supabase is connected, the admin's Rates page takes over.
  demo: {
    baseRate: 1450, cleaningFee: 350, taxRate: 0, minNights: 4, maxGuests: 7, maxAdvanceDays: 540,
    seasons: [
      { name: 'Festive', from: '12-20', to: '01-04', rate: 3200, minNights: 7 },
      { name: 'High season', from: '01-05', to: '04-30', rate: 1950, minNights: 4 },
    ],
    cancellation: 'Full refund up to 60 days before arrival, half up to 30 days, none after that.',
    contactEmail: '', instantBook: false, sample: true,
  },
};

/** The home's details: what the owners saved, over the defaults above. */
export const homeOf = (s: Settings): Home => ({ ...SITE.home, ...s.home });
