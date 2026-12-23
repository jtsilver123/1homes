import { useState } from 'react';
import { OURS, SITES, compare, mixed } from '@/lib/compare';
import { usd } from '@/lib/format';

const round = (n: number) => usd(Math.round(n / 100) * 100);
const HELP = ['One calendar, so a stay booked in one place closes those nights in the others', 'A checklist for every stay, from cleaning to welcome', 'Price ideas for each season', 'A page of your own, so your next guests can book direct', 'The best weeks to use your home yourself'];

function Slide({ label, value, set, min, max, step, show }: { label: string; value: number; set(n: number): void; min: number; max: number; step: number; show: string }) {
  return <label className="o-slide"><span>{label}<b>{show}</b></span><input type="range" {...{ min, max, step, value }} aria-valuetext={show} onChange={e => set(+e.target.value)} /></label>;
}
function Bar({ name, keep, cost, note, best }: { name: string; keep: number; cost: number; note: string; best?: boolean }) {
  return <li className={best ? 'o-best' : ''}><div><b>{name}</b><span>You keep <strong>{round(keep)}</strong></span></div><i aria-hidden="true"><s style={{ width: `${keep / (keep + cost) * 100}%` }} /></i><small>Costs you {round(cost)}. {note}</small></li>;
}

/** What an owner has left in a year, and what each way of renting costs. */
export function Savings() {
  const [price, setPrice] = useState(1500), [nights, setNights] = useState(60), [share, setShare] = useState(40), [at, setAt] = useState(0), [direct, setDirect] = useState(5);
  const total = price * nights, site = SITES[at], c = compare(total, share, site.fee), mix = mixed(total, site.fee, direct), more = c.direct.keep - c.building.keep, gap = mix.keep - c.site.keep;
  return <section className="band o-save" id="savings"><div className="in">
    <h2>See what you keep</h2><p className="g-lead">The same nights at the same price, rented three ways. Move the sliders to match your home.</p>
    <div className="o-calc">
      <div className="o-set"><Slide label="Price a night" value={price} set={setPrice} min={500} max={6000} step={100} show={usd(price)} /><Slide label="Nights rented a year" value={nights} set={setNights} min={7} max={250} step={1} show={String(nights)} />
        <Slide label="Your building’s rental program keeps" value={share} set={setShare} min={10} max={60} step={1} show={`${share}%`} /><p className="small">We start at 40% only as an example. Your own agreement has the real number.</p>
        <div><p>Compare with</p><div className="o-pick" role="group" aria-label="Which site to compare with">{SITES.map((s, i) => <button key={s.name} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{s.name}</button>)}</div></div></div>
      <div className="o-out"><p className="o-total">Guests pay <b>{usd(total)}</b> in a year</p>
        <ul><Bar name="Your building’s program" {...c.building} note={`Their ${share}%.`} /><Bar name={`${site.name}, on your own`} {...c.site} note={`Their ${site.fee}% fee.`} /><Bar name="Booked direct, with us" {...c.direct} best note={`Our ${OURS.direct}%, and about ${OURS.card}% to take cards. Guests you send yourself cost only the card charge.`} /></ul>
        <p className="o-more" aria-live="polite">{more > 0 ? <>Booked direct with us, you keep about <b>{round(more)}</b> more a year than with your building’s program.</> : 'At that share, your building’s program costs no more than we do.'}</p></div>
    </div>
    <div className="o-calc o-keep">
      <div><h3>Already on {site.name}? Stay there.</h3><p>Run those stays from here too, free. We earn only when a guest finds your home on our site. You get:</p><ul className="o-help">{HELP.map(h => <li key={h}>{h}</li>)}</ul></div>
      <div className="o-out"><Slide label="Stays booked direct, out of 10" value={direct} set={setDirect} min={0} max={10} step={1} show={String(direct)} />
        <ul><Bar name={`All on ${site.name}, on your own`} {...c.site} note={`Their ${site.fee}% fee.`} /><Bar name="With us" {...mix} best note={`${direct < 10 ? `On ${site.name} stays, only their ${site.fee}% fee. ` : ''}${direct ? `${OURS.direct}% and card costs on direct stays.` : ''}`} /></ul>
        <p className="o-more" aria-live="polite">{gap > 0 ? <>You keep about <b>{round(gap)}</b> more a year, and get all that help.</> : gap < 0 ? <>You keep about <b>{round(-gap)}</b> less a year, because taking cards on direct stays costs a little more than {site.name}’s fee.</> : <>You keep the same, and get all that help <b>free</b>.</>}</p></div>
    </div>
    <p className="small">An estimate, not a promise. Our share is an example until we agree it with you, and here every direct guest is counted as one we found, so your own guests would leave you more. Airbnb’s fee is for homes in Mexico, and Vrbo’s can be higher in some places. Both were checked in December 2026. Taxes, cleaning and upkeep are not included. Some building programs include cleaning or bring their own guests, so check yours.</p>
  </div></section>;
}
