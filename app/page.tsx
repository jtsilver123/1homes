import Link from 'next/link';
import { Booking } from '@/components/guest/Booking';
import { Header } from '@/components/guest/Header';
import { Rooms } from '@/components/guest/Rooms';
import { Scene, SceneDefs } from '@/components/guest/Scene';
import { Cancellation, ContactLink, SiteDataProvider } from '@/components/guest/SiteData';
import { SITE, type Room } from '@/lib/site';
import { store } from '@/lib/store';
import './guest.css';

const ROOMS: [Room, string, string][] = [
  ['living', 'Living room', 'The glass folds back and the room becomes part of the terrace. A wraparound sofa faces the arch, so nobody argues about seats.'],
  ['kitchen', 'Kitchen and dining', 'A full kitchen with an island to gather around, and a long table for the fish you caught that morning.'],
  ['terrace', 'Terrace', 'Covered for the middle of the day, open to the breeze, with loungers and a firepit for after dinner.'],
  ['pool', 'Plunge pool', 'Your own water, with the bay behind it. Good before breakfast and better after the beach.'],
  ['primary', 'King bedrooms', 'Two rooms with king beds, cotton sheets and robes. Wake up and check the water from bed.'],
  ['twin', 'Third bedroom', 'Two double beds, for kids or for friends who travel well together.'],
  ['bath', 'Bathrooms', 'Three and a half of them, with rain showers and a freestanding tub in wood and stone.'],
];

// Months as grid columns: 1 is January, and the end column is not included.
const YEAR: [string, number, string, string][] = [
  ['1 / 5', 2, 'Humpback whales', 'var(--sea)'], ['12 / 13', 2, '', 'var(--sea)'], ['5 / 8', 3, 'Warm, dry, quieter', '#7d5c40'],
  ['8 / 11', 2, 'Hottest, warmest sea', 'var(--clay)'], ['10 / 12', 3, 'Marlin season', 'var(--wood)'],
];

const KNOW: [string, React.ReactNode][] = [
  ['Arrival and departure', 'Check in from 3 pm, check out by 12 pm.'],
  ['Cancellation', <Cancellation key="c" />],
  ['Beds', 'Two king rooms and a third with two doubles.'],
  ['In the home', 'Full kitchen, washer and dryer, WiFi, TVs, Bluetooth speaker and Nespresso machine.'],
  ['Pets and smoking', 'No pets; service animals are welcome. The home is smoke-free.'],
  ['Booking direct', 'You deal with the owners, and there is no booking-platform fee on top.'],
];

export default function Page() {
  return <SiteDataProvider>
    <SceneDefs />
    {store.demo && <div className="demo">Preview: rates and terms are samples, and requests are saved only in this browser. <Link href="/admin">Open the owner side</Link></div>}
    <Header name={SITE.name} />
    <main>
      <section className="hero">
        <div className="art"><Scene room="hero" alt="Living room opening to the bay and Land’s End" eager /></div>
        <div className="t"><h1>{SITE.name}</h1><div><p>A three-bedroom home above Médano Beach, facing Land’s End across the bay.</p><a className="btn" href="#book">Check dates</a></div></div>
      </section>

      <section className="band intro"><div className="in">
        <h2>Your own house on the beach everyone else visits</h2>
        <p>Three bedrooms, a full kitchen and a terrace with a firepit, finished in timber, local stone and hand-applied stucco. Médano is the swimmable beach in Cabo San Lucas, and the marina is next door. You book with the people who own the home.</p>
        <div className="facts"><div><b>3</b>bedrooms</div><div><b>3.5</b>bathrooms</div><div><b>7</b>guests</div><div><b>3,473</b>square feet</div></div>
      </div></section>

      <Rooms names={ROOMS.map(r => r[1])}>
        {ROOMS.map(([room, title, text]) => <article key={room}><div className="pic"><Scene room={room} alt={title} /></div><div className="cap"><h3>{title}</h3><p>{text}</p></div></article>)}
      </Rooms>

      <section className="place" id="place">
        <div className="side"><Scene room="terrace" alt="Terrace above the bay" /></div>
        <div className="words"><h2>Médano Beach, on foot</h2>
          <p>Most of the coast here is for looking at: the surf is too strong to swim. Médano faces the calm bay. Leave the car, walk to dinner, and take a water taxi out to the arch.</p>
          <ul>
            <li><h3>At the property</h3>Three pools, a spa, a gym, beachfront access and a beachside food truck.</li>
            <li><h3>Next door</h3>The marina, for fishing charters, whale trips and boats to Land’s End.</li>
            <li><h3>Getting here</h3>Los Cabos International (SJD) is about 45 minutes by road.</li>
          </ul></div>
      </section>

      <section className="band year"><div className="in"><h2>When to come</h2><div className="yr">
        {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(m => <span key={m}><abbr title={m} style={{ textDecoration: 'none' }}>{m[0]}</abbr></span>)}
        {YEAR.map(([col, row, text, background]) => <i key={col} style={{ gridColumn: col, gridRow: row, background }}>{text}</i>)}
      </div></div></section>

      <Booking />

      <section className="band know"><div className="in"><h2>Before you book</h2><dl>{KNOW.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></div></section>
    </main>
    <footer className="foot"><div className="in"><div className="mark">{SITE.name}</div><div className="row2">
      <p>Médano Beach, Cabo San Lucas. Privately owned and rented by its owners. Not operated by or affiliated with 1 Hotels.</p><ContactLink /><Link href="/admin">Owner sign-in</Link>
    </div></div></footer>
  </SiteDataProvider>;
}
