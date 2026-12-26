import { SIGHTS, type Credit } from './cabo.ts';
import { OPEN } from './phase.ts';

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

/** The part of the address that opens a guide at one heading. */
export const anchor = (h: string) => h.toLowerCase().replace(/’/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The last part of every guide. */
export const ASKED = 'Common questions';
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
    photo: seen(0), next: ['medano-beach', 'cabo-with-a-group', 'cabo-wedding-weekend', 'renting-from-an-owner'], sources: [OYSTER, AVOID, SWIM], checked: '2026-12-23',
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
    next: ['medano-beach', 'things-to-do', 'where-to-stay'], sources: [SWIM, AVOID, OYSTER, BLUE], checked: '2026-12-23',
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
    next: ['christmas-new-year', 'whale-watching', 'before-you-go'], sources: [NORMALS, SEA, ['US National Hurricane Center: storm seasons', 'https://www.nhc.noaa.gov/climo/']], checked: '2026-12-23',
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
    next: ['before-you-go', 'is-cabo-safe', 'where-to-stay'], sources: [ROAD, ARRIVE, ['Los Cabos airport', 'https://www.aeropuertosgap.com.mx/en/los-cabos-3.html']], checked: '2026-12-23',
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
      { h: 'Pay safely', p: ['Pay by card when you do not know the owner, because your card company may be able to help if something goes wrong. A bank transfer, Zelle or Venmo is hard to get back, so speak to the owner first and check the details with them by phone.', 'If you book here and are not sure a payment request is from us, write to the email address on this site before you send anything.', 'Be careful with a price far below the homes around it, or with anyone who rushes you.'] },
      { h: 'How it works on this site', p: [`${OPEN ? 'We look at each home before guests see it, and each owner shows us the home is theirs.' : 'This is our own home, and you book it with us, the people who own it.'} You know the price for your dates, and what is private and what is shared, before you pay.`, OPEN ? 'You pay nothing when you ask for dates. Once the owners say yes, your private page says how to pay. The owners answer you themselves.' : 'You pay nothing when you ask for dates. Once we say yes, your private page says how to pay. That may be straight to us, such as by Zelle or Venmo, rather than by card. So take the same care with us: ask us anything you like before you send money.'] },
    ],
    ask: [
      ['Is it cheaper to book direct?', 'Not always. There is no booking site’s fee on top, but compare the full price for the same dates, with every fee included.'],
      ['Do you still get help during your stay?', 'That depends on the home. Ask who to call before you book, and save the number.'],
    ],
    next: ['where-to-stay', 'medano-beach', 'airport-to-cabo-san-lucas'], sources: [], checked: '2026-12-23',
  },
  {
    slug: 'before-you-go', title: 'Before you fly to Cabo: passport, fees and money', name: 'Before you go', say: 'Papers, money and what to pack',
    about: 'What US and Canadian visitors need for Cabo: passport and entry form, the state’s 488 peso visitor fee, cash and tips, tap water, plugs, and what not to bring.',
    h1: 'Before you go to Cabo',
    answer: 'Bring a passport that is valid for your whole stay. US and Canadian visitors need no visa for trips of up to 180 days. Pay the state’s visitor fee online: 488 pesos a person in 2026, for visitors over 12. Carry some pesos, drink bottled water, and leave vapes at home.',
    parts: [
      { h: 'At the airport', list: [
        ['Your passport', 'Everyone who flies in needs one, children too. It must be valid for your whole stay. Some airlines ask for more, so check with yours.'],
        ['Coming in', 'An officer stamps your passport and writes how many days you may stay. Or you scan it yourself at an electronic gate, which prints a receipt with the number of days.'],
        ['The entry form (FMM)', 'If you fly in, this form is now digital. Fill it in online when you arrive, download it and keep a copy. You may be asked for it when you leave.'],
        ['How long you may stay', 'Up to 180 days. The officer decides the exact number, so read what is on your stamp or receipt.'],
      ] },
      { h: 'The state’s visitor fee', p: ['Baja California Sur charges foreign visitors a fee called Embrace It. It is separate from the federal visitor fee, which is usually in the price of your air ticket.'], list: [
        ['Who pays', 'Foreign visitors over 12 who stay more than 24 hours. Children of 12 and under, and legal residents of Mexico, do not.'],
        ['How much', '488 pesos a person for each stay in 2026, plus a card processing fee. We found no 2027 amount on the official site when we checked, so look there before you pay.'],
        ['Where to pay', 'Only online, at embraceit.bcs.gob.mx. You can pay before you fly, during your stay or as you leave. There are no refunds once you have your receipt.'],
        ['Does anyone check?', 'The state says visitors may be picked at random to show their receipt. One Baja travel company says there are no airport checks or fines for now. It is still required by law, so pay it and keep the QR code on your phone.'],
      ] },
      { h: 'Money and tips', list: [
        ['Pesos or dollars', 'Dollars are widely accepted, but pesos usually go further. Carry small peso notes for buses, street stands and beach sellers.'],
        ['Cards', 'Visa and Mastercard work at most resorts, restaurants and shops. American Express and Discover work in fewer places. If the machine offers pesos or dollars, choose pesos.'],
        ['Cash machines', 'Use one inside a bank, and cover your PIN. Machines in hotel lobbies and shops can charge more.'],
        ['Tips', 'In beach towns, 15 to 20 percent is usual in restaurants.'],
      ] },
      { h: 'Water, plugs and phones', list: [
        ['Tap water', 'Do not drink it. Use bottled or purified water, for brushing your teeth too. Ask how the ice is made.'],
        ['Plugs', 'Mexico has the same two sockets as the US and Canada, with two flat pins or with two flat pins and a round one. The power is 127 volts.'],
        ['Phone', 'Ask your phone company what it charges in Mexico before you fly. For a longer stay, consider a plan from Telcel, which has the widest coverage in the country.'],
      ] },
      { h: 'What not to bring', list: [
        ['Vapes and e-cigarettes', 'It is illegal to bring them in, liquid included. Customs may take them, and you could be fined or detained.'],
        ['Guns and ammunition', 'Never without written permission from Mexico first. People go to prison for this, so check old bags for loose bullets.'],
        ['Large knives', 'A blade longer than 6 cm, about two and a half inches, is illegal.'],
        ['A lot of cash', 'You must declare more than 10,000 US dollars, on the way in and on the way out.'],
      ] },
    ],
    ask: [
      ['Do US and Canadian citizens need a visa for Cabo?', 'Not for a vacation of up to 180 days. You need a valid passport and the digital entry form.'],
      ['Is the Cabo visitor fee in my air ticket?', 'The federal one usually is. The state’s Embrace It fee is not, unless your travel company says so. You pay that one yourself online.'],
      ['Can you smoke on the beach in Cabo?', 'No. Smoking and vaping are banned in public places in Mexico, including beaches, hotels and restaurants, except in marked smoking areas.'],
    ],
    next: ['airport-to-cabo-san-lucas', 'is-cabo-safe', 'best-time-to-visit', 'cabo-with-grandparents'],
    sources: [
      ['Government of Baja California Sur: Embrace It questions', 'https://embraceit.bcs.gob.mx/faq'],
      ['Government of Canada: travel advice for Mexico', 'https://travel.gc.ca/destinations/mexico'],
      ['Cabo Adventures: travel tips, November 2026', 'https://www.cabo-adventures.com/en/blog/cabo-travel-tips'],
      ['Baja Bound: the Embrace It fee', 'https://www.bajabound.com/before/permits/embrace-it-tourist-fee-bcs-erik-murillo'],
      ['AFAR: when and how much to tip in Mexico', 'https://www.afar.com/magazine/when-and-how-much-to-tip-in-mexico'],
      ['World Standards: plugs and voltage in Mexico', 'https://www.worldstandards.eu/electricity/plug-voltage-by-country/mexico/'],
    ], checked: '2026-12-25',
  },
  {
    slug: 'is-cabo-safe', title: 'Is Cabo safe? What the US and Canada say', name: 'Is Cabo safe?', say: 'Official advice, and what to watch for',
    about: 'What the US and Canadian governments say about Cabo now, the June 2026 alert near the airport, the everyday risks, and who to call in an emergency.',
    h1: 'Is Cabo safe?',
    answer: 'The US and Canada do not tell people to stay away from Cabo, but both ask for extra care in Mexico. The US puts Mexico at Level 2, “Exercise increased caution.” Know the sea before you swim, use official taxis, watch your drink, and call 911 in an emergency.',
    parts: [
      { h: 'What the governments say', list: [
        ['United States', 'Mexico as a whole is at Level 2, “Exercise increased caution”. Baja California Sur, the state Cabo is in, is at Level 2 too, because of terrorism and crime. US government staff have no special limits on travel there.'],
        ['Canada', '“Exercise a high degree of caution” for Mexico, updated December 3, 2026. Canada also lists states to avoid unless you must go. Baja California Sur is not one of them.'],
        ['The June 2026 alert', 'On June 2, 2026 the US consulate in Tijuana warned of two clashes between criminal groups and Mexican forces near the airport at San José del Cabo. They were outside the tourist areas. It asked travelers to stay alert, above all around the airport.'],
      ] },
      { h: 'The sea', p: ['Take the water seriously. Canada warns that riptides are common in Mexico and that several people drown each year. Many of Cabo’s beaches are not for swimming.'], list: [
        ['Choose the beach first', 'Swim at a sheltered one, such as Médano, Chileno, Santa María or Palmilla.'],
        ['Read the flag', 'Green is fine and yellow means take care. Red means do not go in, and black means the beach is closed. Purple or white warns of jellyfish.'],
        ['No flag, no lifeguard', 'Ask someone local before you go in.'],
      ] },
      { h: 'Getting around', list: [
        ['From the airport', 'Book a ride before you fly, or use a marked taxi with a number and plates you can read. The US consulate says Uber may drop you off there but may not pick you up.'],
        ['In town', 'Do not wave down a taxi in the street. Use a taxi stand, a known company or an app. Taxis have no meter, so agree the price first.'],
        ['After dark', 'US government staff may not travel between cities in Mexico after dark, and visitors are advised to do the same. Plan longer drives for the day.'],
      ] },
      { h: 'Everyday care', list: [
        ['Drinks', 'Keep yours in sight, and choose sealed bottles or cans. Some bars and resorts in Mexico have served unregulated alcohol. If you feel ill, get medical help.'],
        ['Sun', 'Use sunscreen, cover up and find shade from 10 to 4, the hottest part of the day. Drink plenty of water.'],
        ['Timeshares', 'Sellers can be persistent. If you sign and change your mind, the law gives you 5 working days to cancel without a penalty. Do it in writing, to the company.'],
        ['Cards and cash', 'Card fraud is common in Mexico. Use cash machines inside a bank, and keep your card in sight.'],
      ] },
      { h: 'If something goes wrong', list: [
        ['Emergency', 'Call 911. It is the same number as at home.'],
        ['US citizens', 'There is a US consular agency in San José del Cabo, by appointment. Look up its current phone number on the US embassy’s site, mx.usembassy.gov, and save it before you fly.'],
        ['Canadians', 'Canada has a consular agency in Cabo San Lucas. For help at any hour, call Ottawa toll-free from Mexico at 001-800-514-0129.'],
        ['Doctors', 'Private hospitals are often expensive, and most want a card or transfer before they treat you. Buy travel insurance that covers hospital stays and a medical flight home.'],
      ] },
    ],
    ask: [
      ['Is there a travel warning for Cabo?', 'Mexico is at Level 2 in the US advice, “Exercise increased caution.” It asks for extra care, and is not advice to stay away. Read the latest at travel.state.gov or travel.gc.ca the week before you fly.'],
      ['Can you call 911 in Cabo?', 'Yes. 911 is the emergency number in Mexico.'],
      ['Is Baja California the same as Baja California Sur?', 'No. They are two states. Baja California is in the north, by the US border. Cabo is at the southern tip, in Baja California Sur. Check which one a news story means.'],
    ],
    next: ['swimmable-beaches', 'before-you-go', 'airport-to-cabo-san-lucas'],
    sources: [
      ['US State Department: travel advice for Mexico', 'https://travel.state.gov/en/international-travel/travel-advisories/mexico.html'],
      ['Government of Canada: travel advice for Mexico', 'https://travel.gc.ca/destinations/mexico'],
      ['La Razón: the US consulate’s June 2026 alert (in Spanish)', 'https://www.razon.com.mx/mexico/2026/06/02/consulado-de-eu-alerta-por-hechos-violentos-cerca-del-aeropuerto-de-san-jose-del-cabo/'],
      ['Cabo Adventures: travel tips, November 2026', 'https://www.cabo-adventures.com/en/blog/cabo-travel-tips'],
      ['CDC: staying healthy in Mexico', 'https://wwwnc.cdc.gov/travel/destinations/traveler/none/mexico'],
      ['Consulate Info: the US consular agency in San José del Cabo', 'https://www.consulate-info.com/consulate/30666/United-States-in-San-Jose-del-Cabo'],
    ], checked: '2026-12-25',
  },
  {
    slug: 'things-to-do', title: 'Things to do in Cabo on a first visit: a 5-day plan', name: 'Things to do', say: 'What to see, and how many days',
    about: 'What to do in Cabo on a first visit and how many days you need: the arch, snorkeling, San José, Todos Santos, fishing, and a simple 5-day plan.',
    h1: 'Things to do in Cabo on a first visit',
    answer: 'Plan four or five full days, with one main thing a day. Take a boat to the arch, snorkel at Chileno or Santa María, spend an evening in San José del Cabo, and drive to Todos Santos. Keep one day for the beach. Add a morning of fishing if someone in your group loves it.',
    parts: [
      { h: 'What is worth your time', list: [
        ['The arch and Lover’s Beach', 'Go by boat. Some morning trips pass the arch, Lover’s Beach and the sea lions, then stop at Chileno to snorkel. That covers two things in one outing, and you are back by early afternoon.'],
        ['Snorkeling', 'Chileno and Santa María are the two beaches to choose from, and you can reach either by road if someone in your group would rather not go on a boat.'],
        ['San José del Cabo', 'The older town, with art galleries on cobbled streets near the main square. On Thursday evenings from November to June, from 5 to 9, the galleries stay open for the Art Walk. It is free, and streets close to cars.'],
        ['Todos Santos', 'A small town with galleries, an old church and colonial buildings, about 50 miles up the Pacific coast. Allow up to an hour each way from Cabo San Lucas.'],
        ['Sport fishing', 'Boats go out all year. The local tourism board gives November to March for striped marlin. For other fish, ask the captain what is being caught that week.'],
        ['The hill above Land’s End', 'Cerro del Vigía, which many people call Mount Solmar, has a view over the arch and both seas. It is on private land, so you can climb it only with an authorized guide.'],
      ] },
      { h: 'A simple plan for five days', p: ['Move the days around so that San José falls on a Thursday if you are here between November and June.'], list: [
        ['Day 1', 'Settle in. Swim, walk around the marina, and have an early dinner.'],
        ['Day 2', 'A morning boat to the arch, with a stop to snorkel. Rest in the afternoon.'],
        ['Day 3', 'A slow day at the beach, then San José del Cabo for the galleries and dinner.'],
        ['Day 4', 'Todos Santos, with lunch there. Drive back before dark.'],
        ['Day 5', 'Your choice: fishing, whales in winter, the hill, or the beach again.'],
      ] },
      { h: 'If you have four days', p: ['Leave out day 5. If a long drive does not suit your group, leave out Todos Santos instead.'] },
      { h: 'With older people or small children', list: [
        ['On the water', 'Ask how you get on and off the boat, and whether it has shade and a restroom. Those who do not want to snorkel can ask to stay aboard.'],
        ['In San José', 'The streets are cobbled, so wear flat shoes. On Art Walk nights, book dinner ahead, because restaurants fill up.'],
        ['The hill', 'Leave it to the fit walkers. It is short, but rocky, with some scrambling and no shade. Allow 1 to 1.5 hours.'],
        ['The pace', 'One plan a day is enough. The group can split up in the morning and meet again for dinner.'],
      ] },
    ],
    ask: [
      ['How many days do you need in Cabo?', 'Four full days are enough for the arch, a beach, San José del Cabo and Todos Santos. A fifth gives you time to rest, or to go fishing.'],
      ['Do you need a license to fish in Cabo?', 'Yes, to fish from a boat. A charter usually includes it, so ask before you pay. You do not need one to fish from the shore.'],
      ['Is San José del Cabo worth visiting without the Art Walk?', 'Yes. Most galleries are open daily, usually from about 10 to 7, and it is quieter than on a Thursday night.'],
      ['Can you climb Mount Solmar on your own?', 'No. The trail crosses private land and you need an authorized guide. There is no parking at the start, so go by taxi.'],
    ],
    next: ['swimmable-beaches', 'whale-watching', 'cabo-with-a-group', 'before-you-go'],
    sources: [
      ['Cabo Adventures: four days in Cabo San Lucas', 'https://www.cabo-adventures.com/en/blog/4-days-in-cabo-san-lucas'],
      ['Club Solaris: the San José del Cabo Art Walk', 'https://clubsolaris.com/cabo-tourist-guide/art-walk'],
      ['Visit Los Cabos: Todos Santos', 'https://www.visitloscabos.travel/insider-experiences/todos-santos/'],
      ['Visit Los Cabos: a beginner’s guide to fishing', 'https://www.visitloscabos.travel/blog/post/beginners-guide-to-fishing-in-los-cabos'],
      ['Visit Los Cabos: hiking', 'https://www.visitloscabos.travel/things-to-do/outdoor-adventures/hiking/'],
    ],
    checked: '2026-12-25',
  },
  {
    slug: 'christmas-new-year', title: 'Christmas and New Year in Cabo: what to expect', name: 'Christmas and New Year', say: 'Weather, crowds and what is open',
    about: 'Christmas and New Year in Cabo: the weather, how early to book, what is open on each day, how Mexico celebrates, and what to know about the fireworks.',
    h1: 'Christmas and New Year in Cabo',
    answer: 'Expect warm, dry days of about 81°F (27°C), cool evenings and the busiest week of the year. Book your home and flights first, then your dinners. Many hotels and restaurants serve holiday dinners, but big stores close early on December 24.',
    parts: [
      { h: 'The weather', p: ['December days reach about 81°F (27°C), and nights drop to about 57°F (14°C). It rarely rains: about 0.3 inches in the whole month. January is much the same. Bring a sweater or a light jacket for dinner outside.'] },
      { h: 'How busy it is, and when to book', p: ['The week between Christmas and New Year is the busiest of the year for visitors. For the end of December 2026, hotels were expected to be about 90% full. Early December is calmer.'], list: [
        ['Your home and flights', 'Book these first, as soon as you know your dates. Ask if the home has a minimum stay over the holidays, and read the cancellation terms.'],
        ['Dinners', 'Book December 24, 25 and 31 before you travel. Many places serve a set menu on those nights, so ask what it costs and what children can eat.'],
        ['Boats and drivers', 'Book whale trips and your ride from the airport before you leave home.'],
      ] },
      { h: 'What is open, day by day', list: [
        ['December 24', 'Shop early. In 2026, Walmart, Chedraui and Soriana planned to close at 8 in the evening, and Costco at 5.'],
        ['December 25', 'Banks and government offices close. In 2026, Walmart and Chedraui planned to open at 10 and Soriana at 11. Costco closed all day. Some small shops open late or close early.'],
        ['December 31', 'Buy food and drinks in the morning, and check when your store closes. Settle how you will get home before you go out.'],
        ['January 1', 'Do not plan on early shopping. Have breakfast and coffee at home, and check hours before you set out.'],
      ] },
      { h: 'How Mexico celebrates', list: [
        ['Nochebuena, December 24', 'This matters more than Christmas Day. Families share a large dinner, often with cod, turkey or a green called romeritos.'],
        ['December 25', 'A quiet day, for eating what is left from the night before.'],
        ['Reyes, January 6', 'Three Kings’ Day. In some homes children get presents. People share a sweet bread, the rosca, with a small figure of the baby Jesus hidden inside. Whoever finds it serves tamales on February 2.'],
      ] },
      { h: 'New Year’s Eve on the bay', p: ['Médano Beach is the main place to see in the new year, and thousands of people come. The show changes from year to year. For the start of 2026 it was a laser show in place of fireworks, though fireworks over the bay are the older custom. Ask what is planned for your year.', 'Do not bring or buy your own fireworks. The city bans people from selling or using them over the holidays.'] },
      { h: 'Flights and the road', p: ['Expect a busy airport and busy roads. Take an early flight if you can, so a delay does not cost you the day. Going home, leave more time than you normally would for the drive and the lines.'] },
    ],
    ask: [
      ['Is Cabo warm enough to swim at Christmas?', 'The days are warm, but the sea is cooler than in fall. Choose a swimming beach and check the flag first.'],
      ['Can you see whales at Christmas?', 'Yes, often. Humpbacks arrive from about mid-December. January and February are usually better still.'],
      ['Are restaurants open on Christmas Day?', 'Many hotels and restaurants serve a Christmas dinner. Book ahead, because tables fill up.'],
    ],
    next: ['whale-watching', 'best-time-to-visit', 'cabo-with-a-group'],
    sources: [
      ['Mexico News Daily: the holidays in Los Cabos, December 2026', 'https://mexiconewsdaily.com/baja-california-peninsula/mnd-local-bcs-new-years-eve'],
      ['The Cabo Sun: visiting at Christmas, December 2026', 'https://thecabosun.com/3-important-things-all-travelers-visiting-cabo-this-christmas-need-to-know/'],
      ['Crónica: supermarket hours on December 24 and 25, 2026 (in Spanish)', 'https://www.cronica.com.mx/tendencias/2026/12/21/que-supermercados-estaran-abiertos-el-24-y-25-de-diciembre/'],
      ['Mexico News Daily: what Christmas means in Mexico', 'https://mexiconewsdaily.com/culture/what-is-the-true-meaning-of-christmas-for-mexicans'],
      ['Posta: the New Year show at Médano for 2026 (in Spanish)', 'https://www.posta.com.mx/bcs/asi-sera-el-espectaculo-de-ano-nuevo-en-el-medano-para-recibir-el-2026-en-los-cabos/vl2144184'],
    ],
    checked: '2026-12-25',
  },
  {
    slug: 'cabo-with-a-group', title: 'Cabo with a family or group of 8: how to plan it', name: 'Cabo with a group', say: 'Beds, vans, food and a big table',
    about: 'Planning Cabo for a family or a group of about 8: one home or hotel rooms, what to ask about beds and rules, airport vans, groceries, a cook and dinner.',
    h1: 'Cabo with a family or a group',
    answer: 'For about 8 people, one home gives you a shared table, a kitchen and one place to meet. Hotel rooms give you more privacy and daily service. Before you book, check the beds, the stairs, the guest limit and how far it is to a beach you can swim at.',
    parts: [
      { h: 'One home, or several hotel rooms?', list: [
        ['One home', 'You eat together, talk late and make breakfast when you like. It suits families with children, and grandparents who want company without going out.'],
        ['Hotel rooms', 'Everyone has their own door, and meals and cleaning are taken care of. It suits groups who keep different hours. Ask for rooms close together, in writing.'],
        ['Compare the whole cost', 'Add up every room, with taxes, fees and breakfast. Then compare it with the full price of the home, with cleaning and taxes.'],
      ] },
      { h: 'Ask before you book', list: [
        ['Which beds are in which room?', 'Ask for a list. A king does not suit two friends, and two queens may not suit two couples. Ask if any bed is a sofa bed.'],
        ['How many bathrooms?', 'Ask which ones open off a bedroom, and which are shared.'],
        ['Are there stairs or steps?', 'Ask about the way in, inside the home, and down to the pool and beach. Ask if there is an elevator.'],
        ['How far is a beach for swimming?', 'Ask for the name of the beach and the walking time. Many beaches in Cabo are not safe to swim at.'],
        ['How many people may stay?', 'Ask for the home’s limit and the building’s limit, if it has one. Ask if babies count, and if friends may visit for the day.'],
        ['What are the pool rules?', 'Ask about hours, children, and whether anyone watches the water. Never count on a lifeguard.'],
      ] },
      { h: 'One bill, and who pays', p: ['Usually one person books and is responsible for the whole stay. Agree each person’s share, and collect it before that person pays. Settle early what happens if someone drops out. Read the cancellation terms together.'] },
      { h: 'From the airport', p: ['One large van is often easier than two cars. Sizes vary, so tell the company how many people and how many large bags you have.'], list: [
        ['A large SUV', 'About 5 or 6 people, and fewer with a lot of bags. Usually too small for 8.'],
        ['A passenger van', 'One local company lists its vans for 10 to 14 people, depending on bags. For 8 with suitcases, start here.'],
        ['Child seats', 'Ask for them when you book, with each child’s age and weight.'],
        ['Different flights', 'If you land hours apart, book two rides. Nobody wants to wait at the airport.'],
      ] },
      { h: 'Food at home', list: [
        ['Supermarkets', 'Walmart, La Comer and Chedraui all have stores in Cabo San Lucas. There is also a Costco, which needs a membership.'],
        ['Delivery', 'Walmart offers pickup and delivery. Someone must be there to take it in.'],
        ['Before you arrive', 'Ask if someone can stock the kitchen, what they charge and whether you will get the receipts. Water, coffee, milk, fruit and breakfast are enough for the first day.'],
        ['A private cook', 'A cook can often buy the food, make the meal in your kitchen and clean up. Ask if food, service and tips are in the price, tell them about allergies, and check that the home allows it.'],
      ] },
      { h: 'Dinner out for eight', p: ['Book a large table well ahead, and ask if there is a set menu or a deposit. Some restaurants have private rooms for groups. Eating early is easier with children. Ask about steps if someone finds them hard.'] },
      { h: 'Things to do together', list: [
        ['A boat to the arch', 'A private glass-bottom boat suits small children and grandparents, and nobody has to swim. Ask for a life jacket that fits each child.'],
        ['Snorkeling at Chileno', 'A calm bay with fish close by. Check the flag first.'],
        ['A camel ride', 'On sandy trails above the Pacific. Children usually need to be at least 5.'],
        ['A day with no plan', 'Leave one. A big group needs a slow morning.'],
      ] },
    ],
    ask: [
      ['What size van do you need for 8 people in Cabo?', 'Ask for a passenger van, not an SUV. Give the number of people and large bags, and ask the company to confirm that everything fits.'],
      ['Which part of Cabo is easiest for a group?', 'Near Médano Beach or the marina. People can walk to the beach, dinner and boats, so not everyone has to do the same thing.'],
    ],
    next: ['cabo-with-grandparents', 'where-to-stay', 'swimmable-beaches', 'things-to-do'],
    sources: [
      ['Pure Cabo: vans and how many people they hold', 'https://www.purecabo.com/cabo-transportation/'],
      ['Cabo Adventures: shops and supermarkets, November 2026', 'https://www.cabo-adventures.com/en/blog/shopping-in-cabo-san-lucas'],
      ['Take a Chef: what a private cook does', 'https://www.takeachef.com/en-mx/private-chef/cabo-san-lucas'],
      ['Harry’s: private rooms for groups', 'https://harrys.com.mx/en/the-perfect-restaurant-for-groups-and-celebrations-in-los-cabos/'],
      ['The Cabo Sun: family trips, April 2026', 'https://thecabosun.com/4-safe-family-friendly-excursions-in-los-cabos-for-2026/'],
    ],
    checked: '2026-12-25',
  },
  {
    slug: 'cabo-wedding-weekend', title: 'Where to stay for a Cabo wedding: a guest’s guide', name: 'A wedding weekend', say: 'Where to sleep, how long, and getting back',
    about: 'Going to a wedding in Cabo? How to choose where to stay, how many nights to book, when to come, how to get back at night, and what makes it legal.',
    h1: 'Staying in Cabo for a wedding',
    answer: 'Find out where the wedding is before you book a place to sleep. Venues are spread from Cabo San Lucas along the coast to San José del Cabo. Most weddings here fall between October and May. Plan on three or four nights, and settle your ride back before the day.',
    parts: [
      { h: 'First, find the venue on a map', p: ['Ask the couple for the name of every place you need to be, not only the ceremony. The welcome drinks and the dinner may be somewhere else.'], list: [
        ['In or near Cabo San Lucas', 'Stay by Médano Beach or the marina if you want to walk to dinner and the beach on the free days.'],
        ['On the Corridor', 'Many of the wedding hotels are here, on the coast between the two towns. Few places are within a walk, so you will need a ride wherever you sleep.'],
        ['In or near San José del Cabo', 'Hotels by the sea, and farms outside town. If all the events are here, compare staying nearby with the drive from Cabo San Lucas.'],
      ] },
      { h: 'How many nights', p: ['The tourism board’s wedding guide describes a usual weekend as Thursday to Sunday. It asks guests to stay until Monday if they can.'], list: [
        ['Thursday', 'Arrive. There is often a short welcome drink.'],
        ['Friday', 'A free morning, then a dinner or a boat trip for everyone.'],
        ['Saturday', 'A quiet morning. The ceremony is usually in the late afternoon.'],
        ['Sunday', 'A slow day by the pool, and time to talk about it all.'],
      ] },
      { h: 'When to come, and when to book', list: [
        ['October to May', 'The main wedding season. By November there is little rain, and the days are cooler.'],
        ['August and September', 'The hottest and wettest months. September has about 4.3 inches of rain on average. The Pacific storm season runs from May 15 to November 30, so buy travel insurance that covers storms.'],
        ['If you are the couple', 'One wedding travel company says to allow 12 to 18 months for busy-season dates.'],
        ['If you are a guest', 'Book when you have the date in writing. For Christmas and New Year, book your bed and flights first.'],
      ] },
      { h: 'The hotel block, or one home for the family', list: [
        ['The hotel block', 'Rooms held for guests, often at one hotel. You are close to everyone, and any shuttle may leave from there. Ask the date when unsold rooms go back.'],
        ['One home', 'Parents, brothers and sisters get a kitchen, a table and somewhere to sit together between events. It is also quieter for grandparents and babies.'],
        ['Ask before you choose', 'Can guests who sleep elsewhere come to every event, and is there a charge at the gate? Ask the couple before you book anywhere else.'],
      ] },
      { h: 'Getting there and back', list: [
        ['Ask about the shuttle', 'Which hotels does it stop at, when does the last one leave, and can you use it if you are staying elsewhere?'],
        ['No shuttle?', 'Book a driver for both ways, with a fixed time and place to meet. Do it before the day, so nobody is looking for a ride late at night.'],
        ['Going as a family', 'Book one van, and a second, earlier ride for children and older people.'],
      ] },
      { h: 'Getting ready, and coming home late', list: [
        ['Getting ready', 'If hair, makeup or photographs will be where you stay, ask first. Find out how many visitors may come, and whether someone needs their names.'],
        ['Quiet hours', 'Ask what they are. One wedding planner says music in residential areas may have to stop by 10 or 11. Los Cabos officials can measure noise after a complaint, and fines can follow repeated warnings.'],
        ['After the party', 'Keep it at the venue or in town. A home full of sleeping family is for tea and shoes off.'],
      ] },
      { h: 'For the couple: legal or symbolic?', p: ['In Mexico only a civil marriage counts in law. A religious or symbolic ceremony alone does not change your status. Many couples marry legally at home and hold a symbolic ceremony here.'], list: [
        ['A civil wedding here', 'The registry office marries people Monday to Friday, never on a weekend or a Mexican holiday. An officer can come to your venue for an extra fee.'],
        ['What it takes', 'The tourism board’s guide lists passports, birth certificates, witnesses who are not your parents, and a blood test done in Mexico. It says to be here at least three working days before.'],
        ['Check with the registry', 'The guide is not dated, and gives more than one time for the blood test. Rules differ by state. Ask the civil registry in Los Cabos, or your planner, for the current list in writing.'],
      ] },
      { h: OPEN ? 'The homes on this site' : 'Staying with us', p: [OPEN
        ? 'The homes here are for sleeping, eating and resting, not for weddings, parties or events. Each home’s page says how many people may stay. If someone wants to get ready there, ask the owners before you book.'
        : 'Our home is for the days around the wedding, not the wedding itself. We do not host weddings, parties or events. It is a private condo above Médano Beach, next to the marina, with three bedrooms for up to 8 guests. If someone wants to get ready there, ask us before you book.'] },
    ],
    ask: [
      ['Where do most people get married in Cabo?', 'At hotels in and around Cabo San Lucas, on the Corridor and in San José del Cabo, and at a few farms and restaurants. Ask for the exact place, because the two towns are far enough apart to need a ride.'],
      ['How many days should you stay for a wedding in Cabo?', 'Three nights covers a Thursday to Sunday weekend. A fourth gives you the Sunday with everyone, and a calmer trip home.'],
      ['Is a symbolic wedding in Mexico legal?', 'No. Only a civil marriage is legal in Mexico. Couples who choose a symbolic ceremony usually do the legal part at home.'],
    ],
    photo: seen(0), next: ['cabo-with-grandparents', 'cabo-with-a-group', 'best-time-to-visit', 'where-to-stay'],
    sources: [
      ['Visit Los Cabos: the wedding guide (PDF)', 'https://assets.simpleviewinc.com/sv-loscabos/image/upload/v1/clients/loscabosmx/Wedding_Guide_ING_be84305d-ed0e-4ba0-ac3b-a3edb4ed5a16.pdf'],
      ['Consulate of Mexico in Calgary: marriage in Mexico', 'https://consulmex.sre.gob.mx/calgary/index.php/consular-services/147-marriage-in-mexico'],
      ['Gringo Gazette: the Los Cabos wedding planners’ meeting, June 2026', 'https://gringogazette.com/cabo-hosts-third-annual-wedding-coordinators-conference/'],
      ['Destination Weddings: getting married in Cabo', 'https://blog.destinationweddings.com/getting-married-in-cabo'],
      ['Destination I Do: choosing a venue in Cabo', 'https://destinationido.com/planning-and-advice/guide-to-selecting-your-cabo-wedding-venue/'],
      ['The Cabo Sun: the noise complaint rules, July 2026', 'https://thecabosun.com/los-cabos-rolls-out-new-noise-complaint-rules-for-visitors-expats/'],
      NORMALS,
      ['US National Hurricane Center: storm seasons', 'https://www.nhc.noaa.gov/climo/'],
    ],
    checked: '2026-12-26',
  },
  {
    slug: 'cabo-with-grandparents', title: 'Cabo with grandparents: steps, boats, heat and papers', name: 'Cabo with grandparents', say: 'Steps, boats, heat, doctors and papers',
    about: 'Planning Cabo for three generations: beaches and boats when walking is hard, wheelchairs, heat, Medicare, and papers for children with grandparents.',
    h1: 'Cabo with grandparents, or several families',
    answer: 'Cabo can suit three generations if you check three things early. Ask how people get on each boat and onto the sand. Buy medical insurance, because Medicare usually pays nothing in Mexico. If a child travels without both parents, bring papers that show the family tie and a signed letter.',
    parts: [
      { h: 'If walking is hard', list: [
        ['The marina', 'The easiest walk in town: a flat, paved path with benches and restaurants. Go early or late in the day.'],
        ['El Corsario', 'A small beach by the marina, near the cruise port. The tourism board describes a wooden ramp to the sand and two shaded spots made for easier access.'],
        ['Chileno', 'A smooth, paved path runs to the edge of the sand, so there is less soft sand to cross.'],
        ['Santa María', 'You walk down a slope, and back up. One boat company calls it manageable but not flat.'],
        ['San José del Cabo', 'The streets by the galleries are cobbled and uneven. Go for dinner and have the driver stop at the door.'],
      ] },
      { h: 'Wheelchairs at the beach', p: ['What people write about Médano Beach does not quite match. One travel guide lists paved paths and beach wheelchairs. The tourism board calls it easy to reach, above all from the marina, and says little more. We have not found a recent, independent check of either.', 'In June 2025 a local paper said the city was placing floating beach chairs at Médano, Palmilla and Chileno, with staff to help. Ask your hotel, or the lifeguards, if one is there and working before you promise anyone a swim.'] },
      { h: 'Getting on a boat', p: ['This is where a good day can go wrong. Do not rely on the word “accessible” in an advertisement. One cruise line says its clear-boat trip is not suitable for anyone who uses a wheelchair or walking aid, and that everyone must be able to climb aboard. The tourism board names other companies that take disabled travelers.'], list: [
        ['Ask how you board', 'Is it a step from a dock, a ladder, or wading in from the beach? A dock at the marina is usually the simplest.'],
        ['Lover’s Beach', 'You climb out of a low boat onto the sand, sometimes with waves. There is almost no shade and no restroom. Anyone unsure can ask to stay aboard and see the arch from the water.'],
        ['Ask what is on board', 'A restroom, shade, a seat with a back, and somewhere to leave a folded wheelchair.'],
        ['Seeing whales from land', 'In winter you can sometimes see their spray from a beach or terrace facing the Pacific. January to March is usually best.'],
      ] },
      { h: 'Heat and rest', p: ['People of 65 and over adjust less well to heat, and some medicines make it harder. The US health agency says to drink before you feel thirsty, rest often and stay where there is air conditioning.'], list: [
        ['Choose a cooler month', 'From December to March, average highs are 80 to 83°F (27 to 28°C). In August and September they are 93 to 94°F (34°C).'],
        ['Shape the day', 'Go out in the morning, come home for lunch and a sleep, and go out again near sunset.'],
        ['Know the signs', 'Cramps, headache, feeling sick or vomiting in the heat mean it is time for a doctor.'],
      ] },
      { h: 'Doctors and insurance', list: [
        ['Medicare', 'It usually does not cover care outside the US. Its drug plans do not cover medicine you buy abroad.'],
        ['Medigap', 'Some plans cover emergencies abroad: 80% after a $250 deductible, up to $50,000 in your lifetime, if the problem starts in the first 60 days of the trip. Ask your insurer if yours is one.'],
        ['Travel insurance', 'Read the medical part, because not every policy has one. Look for hospital care and a medical flight home. Tell them about illnesses you already have.'],
        ['Paying', 'Canada’s travel advice says private hospitals are often expensive and want a card or transfer first. Keep a card with room on it.'],
        ['What to carry', 'Enough medicine for the trip and a few days more, in its own boxes, with a list of names and doses.'],
      ] },
      { h: 'Children traveling with grandparents', p: ['The rules changed in November 2026. Hotels and other tourist businesses in Mexico must now ask adults who bring anyone under 18 to show how they are related, or that they have legal care of the child. Without proof they must refuse the service. The law does not list which papers count, so ask each place you will stay, and each tour, before you travel.'], list: [
        ['Bring for each child', 'A passport, and a birth certificate that names the parents. Grandparents should also carry something that ties them to that parent.'],
        ['A letter from the parents', 'If neither parent is there, both should sign. The US government prefers it in English and notarized. Canada strongly suggests a notary too, and says to carry the original.'],
        ['One parent traveling', 'Bring a signed letter from the other parent, and any custody papers.'],
        ['Children who are Mexican', 'A child who is also a citizen or resident of Mexico needs a Mexican consent form or a notarized one to leave the country without a parent. Check with a Mexican consulate.'],
      ] },
      { h: 'Who sleeps where', list: [
        ['Grandparents first', 'Give them the room nearest a bathroom, with the fewest steps and away from the early risers.'],
        ['Couples next', 'Then put children together in the room with two beds. Teenagers may need a different plan, so ask them.'],
        ['Two or three families', 'Agree a quiet hour, who makes breakfast and how you split the cost before you arrive.'],
      ] },
      { h: 'Days that split, then join again', p: ['Not everyone has to do everything. Fix one time each day when you all meet, and let the rest go.'], list: [
        ['Morning', 'Some snorkel or fish. Others walk the marina, or stay by the pool with the baby.'],
        ['Midday', 'Everyone comes home for lunch and a rest.'],
        ['Evening', 'One table, early. Eat at home on the first night and the last.'],
      ] },
      { h: OPEN ? 'The homes on this site' : 'Staying with us', p: [OPEN
        ? 'Ask the owners about every step before you book: from the car to the door, inside, and down to the pool and beach. Say who is coming and what they find hard.'
        : 'Our home is a three-bedroom condo above Médano Beach, next to the marina, for up to 8 guests. Two rooms have a king and the third has two queens, with 3.5 bathrooms. Tell us who is coming and what they find hard. Ask us about every step before you book: from the car to the door, inside, and down to the pool and beach.'] },
    ],
    ask: [
      ['Does Medicare cover you in Mexico?', 'Usually not. Medicare pays for care outside the US only in a few rare cases. Some Medigap plans help with emergencies, up to a limit. Most people need travel medical insurance.'],
      ['Do grandparents need a letter to take a grandchild to Mexico?', 'Carry one. Hotels and tours in Mexico must now ask for proof of the family tie or legal care, and border officers may want to see a letter signed by both parents. Bring the child’s passport and birth certificate with it.'],
      ['Is Cabo good for people in a wheelchair?', 'Parts of it. The marina path is flat and paved, and the tourism board describes a ramp at one small beach, El Corsario. Sand, boats and cobbled streets are harder. The tourism board says TransCabo has wheelchair vans if you book ahead. Ask your airline for help at the airport when you book.'],
      ['When is the best time to bring grandparents to Cabo?', 'December to March, when days are about 80 to 83°F and there is little rain. The sea is cooler then, so ask if the pool is heated.'],
    ],
    next: ['cabo-with-a-group', 'cabo-wedding-weekend', 'swimmable-beaches', 'is-cabo-safe'],
    sources: [
      ['Visit Los Cabos: an accessible travel guide', 'https://www.visitloscabos.travel/blog/post/exploring-los-cabos-an-accessible-travel-guide-for-all-abilities/'],
      ['Wheelchair Traveling: Cabo San Lucas', 'https://wheelchairtraveling.com/cabo-san-lucas-mexico-wheelchair-travel-guide/amp/'],
      ['Gringo Gazette: beach chairs for disabled visitors, June 2025', 'https://gringogazette.com/wheelchair-friendly-beaches-in-los-cabos/'],
      ['Cabo Sailing: Cabo for older travelers', 'https://cabosailing.com/travel-guide/activities-for-senior-travelers-in-cabo/'],
      ['Princess Cruises: who its clear-boat trip suits', 'https://www.princess.com/shore-excursions/cabo-san-lucas-mexico/transparent-boat-adventure-marine-wonders-lands-end-and-los-arcos'],
      ['Travels with Tam: getting off at Lover’s Beach', 'https://travelswithtam.com/what-you-must-know-about-cabos-water-taxis/?amp'],
      ['The Cabo Sun: Lover’s Beach, February 2026', 'https://thecabosun.com/is-it-worth-getting-off-the-boat-to-visit-lovers-divorce-beach-in-cabo/'],
      ['CDC: heat and older adults', 'https://www.cdc.gov/heat-health/risk-factors/heat-and-older-adults-aged-65.html'],
      NORMALS, WHALES,
      ['Medicare: travel outside the US', 'https://www.medicare.gov/coverage/travel-outside-the-u.s.'],
      ['Medicare: coverage outside the United States (PDF)', 'https://www.medicare.gov/media/4541'],
      ['Government of Canada: travel advice for Mexico', 'https://travel.gc.ca/destinations/mexico'],
      ['Government of Mexico: the November 2026 change to the tourism law (in Spanish)', 'https://sidof.segob.gob.mx/notas/docFuente/5803838'],
      ['The Points Guy: Mexico’s new rules for children, December 2026', 'https://thepointsguy.com/travel/mexico-updates-travel-requirements-children/'],
      ['USA.gov: travel papers for children', 'https://www.usa.gov/travel-documents-children'],
      ['Government of Canada: consent letters', 'https://travel.gc.ca/travelling/children/consent-letter'],
    ],
    checked: '2026-12-26',
  },
];
export const guideOf = (slug: string) => GUIDES.find(g => g.slug === slug);
