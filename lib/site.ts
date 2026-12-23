import type { Settings } from './types.ts';

export type Room = 'hero' | 'living' | 'kitchen' | 'primary' | 'twin' | 'bath' | 'terrace' | 'pool';

interface SiteConfig {
  name: string;
  photos: Record<Room, string>;
  logos: Record<string, string>;
  demo: Settings;
}

export const SITE: SiteConfig = {
  name: 'Casa Arco', // working name

  // Upload photos to the R2 bucket and name them here, e.g. living: '/photos/living.jpg'.
  // A drawing is shown wherever a photo is missing.
  photos: { hero: '', living: '', kitchen: '', primary: '', twin: '', bath: '', terrace: '', pool: '' },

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
