// What AI can write for an owner setting up a home. Used by our server, the Home page and the demo.

/** Each piece: where it goes, what the owner sees it called, and the longest it can be. The first three are what guests read first. */
export const PIECES = [
  ['headline', 'Headline', 120], ['tagline', 'One line under it', 160], ['intro', 'Introduction', 900],
  ['area', 'Area', 80], ['beds', 'Beds in each room', 300], ['inside', 'What is in the home', 600], ['building', 'About the building', 300], ['amenities', 'Anything else guests can use there', 600],
  ['placeTitle', 'The area, title', 80], ['placeText', 'What the area is like', 900], ['nearby', 'Nearby', 300], ['gettingHere', 'Getting here', 300],
  ['arrival', 'Arrival and departure times', 300], ['rules', 'House rules', 600], ['tips', 'Tips for your guests, on their private page', 2000],
] as const;
export const COUNTS = [['bedrooms', 'Bedrooms'], ['bedCount', 'Beds'], ['bathrooms', 'Bathrooms'], ['sqft', 'Square feet']] as const;
export type Piece = typeof PIECES[number][0];
export type Count = typeof COUNTS[number][0];
/** Blank or 0 where the owner's words did not say. */
export type Draft = Record<Piece, string> & Record<Count, number>;

/** For an owner with no listing to paste. */
export const QUESTIONS = ['What do people notice first when they walk in?', 'How many bedrooms and bathrooms, and which beds are in each room?', 'What is in the home? The kitchen, laundry, terrace, a pool of your own', 'What do you love about the area? Where do you walk to?', 'When can guests arrive, and when do they leave?', 'What are your house rules?', 'What would you tell a friend who was staying there?'];
export const MOST = 12_000;

/** Emails, phone numbers and web addresses, which AI does not need. */
export const plain = (s: string) => s.replace(/\S+@\S+\.\S+/g, '').replace(/\b(?:https?:\/\/|www\.)\S+/gi, '').replace(/\+?\(?\d[\d\s().-]{8,}\d/g, '').trim();
/** Cut at the end of a sentence when it is too long, so the owner never sees half a word. */
export const fit = (s: string, max: number) => { const t = s.trim(); if (t.length <= max) return t; const cut = t.slice(0, max), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n')); return end > 0 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')).trim(); };
