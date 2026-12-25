/** A photo in public/cabo with the credit its licence asks for. `by` is written as the photographer requests. */
export interface Credit { src: string; w: number; h: number; alt: string; by: string; page: string; licence: string; licenceUrl: string; changes: string }
export interface Sight { name: string; text: string; photo?: Credit }

/** Places anyone visiting Cabo can reach. Distances belong with each home, not here. */
export const SIGHTS: Sight[] = [
  { name: 'The Arch at Land’s End', text: 'El Arco stands at the southern tip of Baja California, where the Pacific meets the Sea of Cortez. Boats go out to it from the marina and Médano Beach, past a colony of sea lions.', photo: {
    src: '/cabo/arch.webp', w: 960, h: 640, alt: 'The stone arch at Land’s End rising from blue water', by: 'Diego Delso, delso.photo', page: 'https://commons.wikimedia.org/wiki/File:El_Arco,_Cabo_San_Lucas,_M%C3%A9xico,_2024-12-22,_DD_03.jpg',
    licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', changes: 'resized' } },
  { name: 'Humpback whales', text: 'Humpback whales come here to have their young, from about mid-December to mid-April. Boats go out daily in season. Sometimes you can see their spray from the shore.', photo: {
    src: '/cabo/whale.webp', w: 960, h: 672, alt: 'A humpback whale breaching close to the coast', by: 'Juan Cruzado Cortés', page: 'https://commons.wikimedia.org/wiki/File:Humpback_whale_breaching_off_Cabo_San_Lucas.jpg',
    licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/', changes: 'cropped and adjusted' } },
  { name: 'Médano Beach', text: 'The main swimming beach in Cabo San Lucas, on the calm side of the bay. Many other beaches nearby have surf and currents too strong to swim in.' },
  { name: 'The marina', text: 'Fishing charters, whale trips and boats to Land’s End leave from here. A walkway runs around the water, with restaurants along it.' },
  { name: 'San José del Cabo', text: 'The older, quieter town to the northeast. Its galleries sit in the streets around Álvaro Obregón, and from November to June they open on Thursday evenings for the Art Walk.' },
];

/** What the year is like. Months run from 1 to 12, both included; row is the line of the chart. */
export const YEAR: { from: number; to: number; row: number; name: string; short?: string; color: string }[] = [
  { from: 1, to: 4, row: 1, name: 'Humpback whales', color: 'var(--sea)' },
  { from: 5, to: 7, row: 2, name: 'Warm, dry, quieter', color: '#7d5c40' },
  { from: 8, to: 10, row: 1, name: 'Hottest, with the most rain', color: 'var(--clay)' },
  { from: 11, to: 12, row: 2, name: 'Striped marlin', color: 'var(--wood)' },
  { from: 1, to: 3, row: 2, name: 'Striped marlin', color: 'var(--wood)' },
  { from: 12, to: 12, row: 1, name: 'Humpback whales', short: 'Whales', color: 'var(--sea)' },
];
