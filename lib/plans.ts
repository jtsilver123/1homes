/**
 * Floor plans guests can tap, drawn for one home at a time. A home shows one when its settings name it in `plan`.
 * Each spot opens the home's own photo with that id, so its words stay in one place and a removed photo takes its spot with it.
 */
export interface Spot { photo: string; name: string; sub?: string; box: [x: number, y: number, w: number, h: number]; at: [x: number, y: number]; tall?: boolean; /** An outline, for a room that is not a rectangle. */ shape?: string }
export interface Plan {
  /** What is on each side, for people who cannot see the drawing. */
  about: string; lead: string;
  view: [x: number, y: number, w: number, h: number]; art: [w: number, h: number];
  /** The rooms, and the moving views around them. */
  src: string; views: string;
  spots: Spot[];
  /** Rooms with no photo: named, but nothing to open. */
  names: [name: string, x: number, y: number][];
  /** Lettering on the water. */
  water: { text: string; x: number; y: number; turn?: number; size: number }[];
}

export const PLANS: Record<string, Plan> = {
  // The walls follow the owners' description, not a survey. Ask them before changing a room.
  'medano-residence': {
    about: 'Floor plan of the home, with the ocean on the left and the marina on the right', lead: 'The ocean on one side, the marina on the other. Tap a room to see it.',
    view: [-300, -40, 2390, 1020], art: [1850, 960], src: '/home/plan.webp', views: '/home/plan-views.svg',
    spots: [
      { photo: 'living', name: 'Living room', box: [317, 238, 458, 366], at: [586, 502] },
      { photo: 'terrace', name: 'Terrace', box: [60, 62, 904, 538], shape: 'M60 62H964V222H282V600H130V274H60Z', at: [204, 200] },
      { photo: 'pool', name: 'Plunge pool', box: [50, 280, 76, 276], at: [88, 418], tall: true },
      { photo: 'primary', name: 'Main bedroom', sub: 'King bed', box: [79, 620, 303, 273], at: [222, 688] },
      { photo: 'bath', name: 'Main bath', box: [400, 620, 375, 273], at: [600, 722] },
      { photo: 'dining', name: 'Dining', box: [778, 280, 192, 324], at: [873, 524] },
      { photo: 'kitchen', name: 'Kitchen', box: [988, 238, 218, 316], at: [1080, 505] },
      { photo: 'king2', name: 'Second bedroom', sub: 'King bed', box: [1364, 236, 292, 306], at: [1512, 422] },
      { photo: 'twin', name: 'Third bedroom', sub: 'Two doubles', box: [1364, 620, 292, 273], at: [1525, 678] },
    ],
    names: [['Entry', 1055, 770], ['Balcony', 1727, 562], ['Bath', 1294, 358], ['Bath', 1278, 836], ['Half bath', 834, 834], ['Laundry', 937, 800]],
    water: [{ text: 'The ocean', x: -205, y: 470, turn: -90, size: 30 }, { text: 'The marina', x: 1970, y: 513, turn: 90, size: 25 }, { text: 'Land’s End', x: -190, y: 168, size: 0 }],
  },
};
