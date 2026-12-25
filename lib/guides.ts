import { SIGHTS, type Credit } from './cabo.ts';

/**
 * Cabo guides, one question to a page, at /cabo/<slug>. To add one, add an entry: its page, the sitemap, llms.txt and the links follow.
 * Say only what a source below says. Check the facts again when `checked` is a year old, and the whale dates every December.
 * Few and good: search engines mark a site down for many thin pages.
 */
export interface Guide {
  slug: string;
  /** The search result's title and text; the heading on the page; and a few words for links. */
  title: string; about: string; h1: string; name: string; say: string;
  /** The whole answer first, in two or three sentences. */
  answer: string;
  parts: { h: string; p?: string[]; list?: [string, string][]; months?: true }[];
  ask: [string, string][];
  photo?: { src: string; w: number; h: number; alt: string; credit?: Credit };
  /** What to read next. */
  next: string[];
  sources: [string, string][];
  checked: string;
}

const BLUE: [string, string] = ['Mexico News Daily: Blue Flag beaches in Los Cabos', 'https://mexiconewsdaily.com/travel/where-to-find-the-newest-blue-flag-beaches-in-los-cabos'];
const SWIM: [string, string] = ['Visit Los Cabos: swimming in Los Cabos', 'https://www.visitloscabos.travel/blog/post/swimming-beauty-los-cabos/'];
const OYSTER: [string, string] = ['Oyster: swimmable Cabo beaches', 'https://www.oyster.com/articles/the-definitive-guide-to-swimmable-cabo-beaches/'];
const AVOID: [string, string] = ['Mexico News Daily: the best beaches for every activity', 'https://mexiconewsdaily.com/travel/los-cabos-best-beaches-for-every-activity/'];
const NORMALS: [string, string] = ['Climate-Zone: 1991 to 2020 averages from Mexico’s weather service', 'https://www.climate-zone.com/climate/mx/cabo-san-lucas'];
const SEA: [string, string] = ['Weather2Travel: Cabo San Lucas by month', 'https://www.weather2travel.com/mexico/cabo-san-lucas/climate/'];
const WHALES: [string, string] = ['The Cabo Sun: the 2026 to 2027 whale season and its rules', 'https://thecabosun.com/cabo-whale-watching-season-officially-opens-tomorrow-the-rules-every-tourist-should-know/'];
const ROAD: [string, string] = ['Uber: airport to Cabo San Lucas', 'https://www.uber.com/global/en/r/routes/sjd-to-cabo-san-lucas-bs-mx/'];
const ARRIVE: [string, string] = ['Cabo Adventures: a guide to the airport', 'https://www.cabo-adventures.com/en/blog/sjd-airport'];

const seen = (i: number) => { const c = SIGHTS[i].photo!; return { src: c.src, w: c.w, h: c.h, alt: c.alt, credit: c }; };

/** Average high and low in °F, and rain in inches, January to December (NORMALS). */
export const MONTHLY: [number, number, number][] = [[80, 55, .2], [81, 55, .2], [83, 57, .1], [86, 60, 0], [90, 62, 0], [91, 65, 0], [94, 72, .3], [94, 75, 3.4], [93, 74, 4.3], [92, 70, 1], [87, 64, .7], [81, 57, .3]];

export const GUIDES: Guide[] = [
  {
    slug: 'where-to-stay', title: 'Where to stay in Cabo: each area, compared', name: 'Where to stay', say: 'Each area, and who it suits',
    about: 'Médano Beach, the marina, the Pacific side, the Corridor and San José del Cabo: who each one suits, and what to know before you choose.',
    h1: 'Where to stay in Cabo',
    answer: 'Stay by Médano Beach if you want to swim and walk to dinner. Choose the Corridor for a quiet resort, San José del Cabo for galleries and an older town, and the Pacific side for big views and privacy.',
    parts: [
      { h: 'The areas', list: [
        ['Médano Beach', 'The main swimming beach in Cabo San Lucas, with restaurants along the sand and the marina next to it. It is lively by day, so it suits people who like to have everything close.'],
        ['The marina and downtown', 'Boats, bars and shops, and the most going on at night. Good for a fishing trip. Less good for light sleepers.'],
        ['Pedregal and the Pacific side', 'Homes and hotels on the hill and along the open ocean. Quiet, with sunsets over the water. The surf is dangerous, so you go elsewhere to swim.'],
        ['The Corridor', 'The coast between the two towns, with large resorts, golf and two good swimming beaches, Chileno and Santa María. You need a car or a taxi for most things.'],
        ['San José del Cabo', 'The older, quieter town, close to the airport, with galleries and a town square. Most of the beaches near it are not for swimming.'],
      ] },
      { h: 'Three questions that settle it', list: [
        ['Do you want to swim in the sea?', 'Then stay by Médano, Chileno, Santa María or Palmilla. Many hotels on the beach here face water you cannot swim in.'],
        ['Do you want to walk to dinner?', 'Then choose Médano Beach, the marina or the middle of San José del Cabo.'],
        ['How many of you are there?', 'A family or a few couples may prefer one home with a kitchen and a shared table to several hotel rooms.'],
      ] },
    ],
    ask: [
      ['Is it better to stay in Cabo San Lucas or San José del Cabo?', 'Cabo San Lucas for the beach, boats and going out. San José del Cabo for a slower pace and art. They are about half an hour apart by road, so you can visit one from the other.'],
      ['Can you get by without a car?', 'By Médano Beach and the marina, yes. Restaurants, the beach and the boats are close together. On the Corridor you will want a car or taxis.'],
    ],
    photo: seen(0), next: ['medano-beach', 'swimmable-beaches', 'renting-from-an-owner'], sources: [OYSTER, AVOID, SWIM], checked: '2026-12-23',
  },
  {
    slug: 'swimmable-beaches', title: 'Which Cabo beaches can you swim at?', name: 'Beaches for swimming', say: 'Where it is safe, and where it is not',
    about: 'Médano, Chileno, Santa María and Palmilla are the main beaches for swimming in Cabo. See which beaches to stay out of, and what each flag means.',
    h1: 'Which Cabo beaches can you swim at?',
    answer: 'The four main beaches for swimming are Médano, Chileno, Santa María and Palmilla. Many others here have waves and currents strong enough to kill, even on a calm-looking day. Check the flag every time.',
    parts: [
      { h: 'Good for swimming', list: [
        ['Médano Beach', 'In Cabo San Lucas, on the bay. The easiest to reach, with food and drink all along it.'],
        ['Chileno Beach', 'On the Corridor. Lifeguards by day, roped-off places to swim, restrooms, showers and parking. Good for snorkeling, so bring a mask.'],
        ['Santa María Beach', 'A sheltered cove on the Corridor, also good for snorkeling. Bring your own water, food and shade.'],
        ['Palmilla Beach', 'Near San José del Cabo, with a lifeguard. The water can be livelier than at the other three.'],
        ['Lover’s Beach', 'Beside the arch, and reached by boat. Swim only on the bay side. There are no services.'],
      ] },
      { h: 'Do not swim here', list: [
        ['Divorce Beach', 'It is on the other side of the rocks from Lover’s Beach, on the open Pacific. The undertow is notorious.'],
        ['Solmar Beach', 'Wide, beautiful and dangerous. Walk it, and stay well back from the water.'],
        ['Costa Azul', 'A surf beach, for strong swimmers and surfers.'],
      ] },
      { h: 'What the flags mean', list: [['Green', 'Good to swim.'], ['Yellow', 'Take care.'], ['Red', 'Dangerous.'], ['Black', 'Stay out of the water.']] },
      { h: 'What a Blue Flag means', p: ['It is an international award for clean, well-run beaches. Los Cabos had 25 in 2026. It does not mean the sea is calm that day.'] },
    ],
    ask: [
      ['Which beach is best with small children?', 'Médano or Chileno. Médano has restaurants beside you. Chileno has lifeguards, restrooms and showers. Stay close to children at both.'],
      ['Are the beaches public?', 'Yes. Every beach in Mexico is public, including the sand in front of hotels.'],
    ],
    photo: { src: '/shared/beach.webp', w: 1600, h: 1143, alt: 'Two beach chairs on Médano Beach, looking across the bay to the rocks at Land’s End' },
    next: ['medano-beach', 'best-time-to-visit', 'where-to-stay'], sources: [SWIM, AVOID, OYSTER, BLUE], checked: '2026-12-23',
  },
  {
    slug: 'medano-beach', title: 'Médano Beach, Cabo San Lucas: what to know', name: 'Médano Beach', say: 'Cabo’s main swimming beach',
    about: 'Médano is the main swimming beach in Cabo San Lucas. What it is like, when it is quiet, how to reach the arch from it, and who should stay near it.',
    h1: 'Médano Beach',
    answer: 'Médano is a two-mile beach on the bay in Cabo San Lucas, and the easiest place in town to swim. Restaurants line the sand, the marina is beside it, and boats leave from it for the arch.',
    parts: [
      { h: 'What it is like', p: ['It faces the bay rather than the open Pacific, so the water is usually calmer than at most beaches here. The rocks of Land’s End are straight across.', 'It is also the busiest beach in Cabo, with music, boats and people selling things. Come early in the morning for a quiet swim or a walk.'] },
      { h: 'Good to know', list: [
        ['Swimming', 'Look at the flag first. Keep to the parts marked for swimmers, away from the boats.'],
        ['The arch', 'Water taxis go from the sand to El Arco and Lover’s Beach. Agree the price and the time back before you get in.'],
        ['Parking', 'There is little beside the beach. Come on foot or by taxi.'],
        ['Pets', 'Not allowed on the Blue Flag parts of the beach, except service animals.'],
      ] },
      { h: 'Is it right for you?', p: ['Stay near Médano if you want to walk to the sea, to dinner and to the marina. If you want silence and an empty beach, look at the Corridor or the Pacific side instead.'] },
    ],
    ask: [
      ['Is Médano Beach safe to swim at?', 'It is one of the safest in Cabo. Conditions still change, so follow the flags.'],
      ['Can you walk from Médano Beach to the marina?', 'Yes. They are next to each other.'],
    ],
    photo: { src: '/shared/beach.webp', w: 1600, h: 1143, alt: 'Two beach chairs on Médano Beach, looking across the bay to the rocks at Land’s End' },
    next: ['swimmable-beaches', 'whale-watching', 'where-to-stay'], sources: [SWIM, OYSTER, AVOID], checked: '2026-12-23',
  },
  {
    slug: 'best-time-to-visit', title: 'Best time to visit Cabo, month by month', name: 'When to come', say: 'Weather, month by month',
    about: 'Cabo’s weather month by month: average highs, lows and rain, how warm the sea is, and when to come for whales, quiet weeks or warm water.',
    h1: 'The best time to visit Cabo',
    answer: 'For dry, sunny days, come from November to June. January and February are best for whales, May and June are warm and quieter, and November has warm sea and little rain. August and September are the hottest and wettest.',
    parts: [
      { h: 'Month by month', months: true, p: ['Averages for Cabo San Lucas, 1991 to 2020.'] },
      { h: 'How warm is the sea?', p: ['About 84°F (29°C) in September and October, when it is warmest. It is coolest from February to April, at about 70°F (21°C).'] },
      { h: 'Which month suits you', list: [
        ['December to April', 'Dry days, cool evenings and humpback whales. The busiest time, above all at Christmas and New Year. Bring a sweater for after dark.'],
        ['May to July', 'Hot, dry and quieter. Good for long days outside.'],
        ['August to October', 'The hottest months, with the warmest sea and most of the year’s rain. The Pacific storm season runs from mid-May to the end of November, so take travel insurance.'],
        ['November', 'The heat eases, there is little rain and the sea is still warm.'],
      ] },
    ],
    ask: [
      ['What is the rainiest month in Cabo?', 'September, with about 4.3 inches (109 mm) on average. April, May and June have almost none.'],
      ['Is Cabo warm at Christmas?', 'Yes. December days reach about 81°F (27°C), and nights drop to about 57°F (14°C).'],
      ['What time is it in Cabo?', 'Seven hours behind UTC all year. The clocks do not change, so the difference from home may change in spring and fall.'],
    ],
    next: ['whale-watching', 'swimmable-beaches', 'airport-to-cabo-san-lucas'], sources: [NORMALS, SEA, ['US National Hurricane Center: storm seasons', 'https://www.nhc.noaa.gov/climo/']], checked: '2026-12-23',
  },
  {
    slug: 'whale-watching', title: 'Whale watching in Cabo: season and rules', name: 'Whale season', say: 'When they come, and how to see them',
    about: 'Humpback whales come to Cabo from mid-December to April. The best months, how to choose a boat, and the rules it has to follow.',
    h1: 'Whale watching in Cabo',
    answer: 'Humpback whales are here from about mid-December to mid-April, and January and February are usually the best months. This winter’s official season for boat trips runs from December 15, 2026 to April 30, 2027.',
    parts: [
      { h: 'How to see them', list: [
        ['From a boat', 'Trips leave from the marina. A small boat feels closer. A larger one is steadier if you get seasick.'],
        ['From the shore', 'Look for the spray out past the bay. A high terrace and a pair of binoculars help.'],
      ] },
      { h: 'Choosing a boat', p: ['A boat needs a government permit to take you to the whales, and has to show its marker. Ask to see it before you pay.'], list: [
        ['How close', 'At least 60 meters (about 200 feet) away for a small boat, and 80 meters for a large one.'],
        ['How long', 'No more than 30 minutes with the same whales, and no more than four boats around them.'],
        ['In the water', 'Swimming, paddling or riding a jet ski to see the whales is not allowed.'],
      ] },
    ],
    ask: [
      ['Which whales come to Cabo?', 'Mostly humpbacks, which come to have their young. Gray whales gather farther up the Pacific coast, in Magdalena Bay.'],
      ['Can you see whales from Médano Beach?', 'Sometimes. You may see spray or a jump from the shore in January and February. A boat gives you a much better chance.'],
    ],
    photo: seen(1), next: ['best-time-to-visit', 'medano-beach', 'where-to-stay'], sources: [WHALES, ['Posta: the best dates to see whales (in Spanish)', 'https://www.posta.com.mx/mexico/cual-es-la-mejor-fecha-para-ver-ballenas-en-los-cabos/vl1732462']], checked: '2026-12-23',
  },
  {
    slug: 'airport-to-cabo-san-lucas', title: 'Los Cabos airport (SJD) to Cabo San Lucas', name: 'From the airport', say: 'How long, and which way',
    about: 'It is about 29 miles from Los Cabos airport (SJD) to Cabo San Lucas, and around 50 minutes by road. The ways to get there, and what to do when you land.',
    h1: 'From the airport to Cabo San Lucas',
    answer: 'It is about 29 miles (46 km) from Los Cabos International Airport (SJD) to Cabo San Lucas, and takes around 50 minutes by road. The easiest way is a private driver, booked before you fly.',
    parts: [
      { h: 'Ways to get there', list: [
        ['Private driver', 'Book before you fly. They track your flight, wait outside and take you to the door. Best with children, or for a late arrival.'],
        ['Shared shuttle', 'Costs less and takes longer, because it stops on the way.'],
        ['Airport taxi', 'From the official stands outside the terminal, at fixed fares. Ask the price first.'],
        ['Rental car', 'Useful if you want to explore. Not needed if you stay by Médano Beach or the marina.'],
        ['Uber and similar', 'The rules for pickups at the airport have changed over the years, so do not count on one when you land. They are easy to use in town.'],
      ] },
      { h: 'When you land', p: ['Most international flights use Terminal 2. After customs, people may offer you rides, tours or gifts, and some are selling timeshares. A polite “no, thank you” is enough. Walk outside and look for your driver.', 'The road is slowest from about 3 to 6 in the afternoon.'] },
    ],
    ask: [
      ['Which airport do you fly to for Cabo?', 'Los Cabos International, with the code SJD. It is near San José del Cabo, not in Cabo San Lucas.'],
      ['How early should you leave for your flight home?', 'Plan on an hour for the drive from Cabo San Lucas, more in the afternoon, then the time your airline asks for.'],
    ],
    next: ['where-to-stay', 'best-time-to-visit', 'medano-beach'], sources: [ROAD, ARRIVE, ['Los Cabos airport', 'https://www.aeropuertosgap.com.mx/en/los-cabos-3.html']], checked: '2026-12-23',
  },
  {
    slug: 'renting-from-an-owner', title: 'Renting in Cabo direct from an owner: what to check', name: 'Renting from an owner', say: 'What to check before you pay',
    about: 'What to ask before you rent a private home or condo in Cabo direct from its owner: the full price, who you pay, how to cancel and what is shared.',
    h1: 'Renting in Cabo direct from an owner',
    answer: 'Booking direct means you talk to the person who knows the home best. Before you pay, get the full price, the cancellation terms and the name of who you are paying in writing, and check who they are before you send money.',
    parts: [
      { h: 'Ask before you pay', list: [
        ['What is the full price?', 'With cleaning, taxes and any building charge. Ask what is not included.'],
        ['What if plans change?', 'Get the cancellation terms in writing, with dates and amounts.'],
        ['What is private, and what is shared?', 'In a condo, the pool, gym and beach chairs may belong to the building. Ask what you may use.'],
        ['Can you swim in the sea there?', 'At many beaches in Cabo you cannot.'],
        ['Who helps if something breaks?', 'Ask for a name and a number in Cabo.'],
      ] },
      { h: 'Pay safely', p: ['Pay by card when you do not know the owner, because your card company may be able to help if something goes wrong. A bank transfer, Zelle or Venmo is hard to get back, so speak to the owner first and check the details with them by phone.', 'Be careful with a price far below the homes around it, or with anyone who rushes you.'] },
      { h: 'How it works on this site', p: ['We look at each home before guests see it, and each owner shows us the home is theirs. You see the full price for your dates before you ask for them, and what is private and what is shared.', 'You pay nothing when you ask for dates. Once the owners say yes, your private page says how to pay. The owners answer you themselves.'] },
    ],
    ask: [
      ['Is it cheaper to book direct?', 'Not always. There is no booking site’s fee on top, but compare the full price for the same dates, with every fee included.'],
      ['Do you still get help during your stay?', 'That depends on the home. Ask who to call before you book, and save the number.'],
    ],
    next: ['where-to-stay', 'medano-beach', 'airport-to-cabo-san-lucas'], sources: [], checked: '2026-12-23',
  },
];
export const guideOf = (slug: string) => GUIDES.find(g => g.slug === slug);
