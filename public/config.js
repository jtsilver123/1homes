globalThis.SITE = {
  name: 'Casa Arco', // working name

  // From Supabase: Project Settings > API. Both are safe to publish; the database rules protect the data.
  // While these are blank the site runs in demo mode and saves only in the visitor's own browser.
  supabaseUrl: '',
  supabaseKey: '',

  // Put files in public/photos and name them here, e.g. living: 'photos/living.jpg'.
  // A drawing is shown wherever a photo is missing.
  photos: { hero: '', living: '', kitchen: '', primary: '', twin: '', bath: '', terrace: '', pool: '' },

  // Optional official logos for the admin, e.g. { Airbnb: 'logos/airbnb.svg' }. Colored initials show otherwise.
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
