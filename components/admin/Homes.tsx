import { Applications } from './Applications';
import { CreditTerms } from './Credit';
import { useEffect, useState, type FormEvent } from 'react';
import { fmt, usd } from '@/lib/format';
import { ourFee } from '@/lib/money';
import { today } from '@/lib/pricing';
import { homeOf, slugOf } from '@/lib/site';
import { toCheck } from '@/lib/found';
import { store } from '@/lib/store';
import type { HomeRow, Me, Owner, Review } from '@/lib/types';
import { missing, steps } from './Ready';
import { PROPERTIES } from '@/lib/properties';
import { Empty, HOME_STATUS, Pill, toRefund, clashesOf, dates, dueCount, payState, pickHome, saveData, requestsOf, sourceOf, sum, type Data, type Tab, type ViewProps } from './shared';

type Props = Data & { me: Me; homes: HomeRow[]; owners: Owner[]; act: ViewProps['act']; open(id: string, tab?: Tab): Promise<void>; /** Reports in the owners' community. */ reports: number; monitor(): void; answered: ViewProps['answered'] };
const s = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** The team's first page: what needs doing anywhere, then every home. */
export function Homes({ homes, owners, act, open, reports, monitor, answered, ...all }: Props) {
  const now = today(), [flagged, setFlagged] = useState<Review[]>([]);
  useEffect(() => { store.reviews().then(l => setFlagged(l.filter(r => r.reported_at && !r.removed_at)), () => {}); }, [all.bookings]);
  const rows = homes.map(h => {
    const d = pickHome(all, h.id), sold = d.bookings.filter(b => b.status === 'confirmed');
    const paid = d.bookings.filter(b => b.card_paid > 0).map(b => ({ b, state: payState(b, h, d.payouts) }));
    return { h, d, name: homeOf(h.data).name, next: sold.find(b => b.checkin >= now), inside: sold.find(b => b.checkin < now && b.checkout > now), requests: requestsOf(d.bookings), clashes: clashesOf(d.bookings), due: dueCount(d),
      pay: paid.filter(x => x.state === 'ready').map(x => x.b), bank: paid.filter(x => x.state === 'bank').map(x => x.b), back: d.bookings.filter(toRefund), broken: d.channels.filter(c => c.live && c.last_error), left: steps(h, d.channels, owners).filter(x => !x.done).length, stops: missing(h, d.channels, owners).length };
  });
  const todo: { key: string; home: HomeRow; name: string; kind: string; label: string; text: string; tab: Tab }[] = rows.flatMap(({ h, d, name, ...r }) => {
    const item = (key: string, kind: string, label: string, text: string, tab: Tab) => ({ key: h.id + key, home: h, name, kind, label, text, tab });
    return [
      ...r.clashes.map(b => item(b.id, 'bad', 'Double booked', `${b.name || 'Guest'} from ${sourceOf(b, d.channels)}, ${dates(b)}`, 'Bookings')),
      ...r.back.map(b => item(b.id, 'bad', 'Refund', `${b.name || 'A guest'} paid ${usd(b.card_paid)} and the stay was cancelled`, 'Payouts')),
      ...flagged.filter(x => x.home === h.id).map(x => item(x.id, 'warm', 'Review', `The owner reported what ${x.first} wrote`, 'Bookings')),
      ...(+h.direct_pct > 0 ? d.bookings : []).filter(b => toCheck(b, h.data.payOnline)).map(b => item(b.id + 'who', 'warm', 'Whose guest', `${b.name || 'A guest'}, ${dates(b)}, may be one we found`, 'Today')),
      ...r.requests.map(b => item(b.id, 'warm', 'Request', `${b.name}, ${dates(b)}, ${usd(b.total)}`, 'Bookings')),
      ...r.broken.map(c => item(c.id, 'bad', 'Calendar problem', `${c.name} could not be read`, 'Channels')),
      ...r.pay.length ? [item('pay', 'good', 'Pay owner', `${s(r.pay.length, 'stay')} ready to pay out`, 'Payouts')] : [],
      ...r.bank.length ? [item('bank', 'warm', 'Bank needed', `Guests paid ${usd(sum(r.bank, b => b.card_paid))} here and the owner’s bank is not connected`, 'Payouts')] : [],
      ...r.due ? [item('due', '', 'Checklist', `${s(r.due, 'job')} due now`, 'Checklist')] : [],
    ];
  }).concat(rows.filter(r => r.h.status === 'draft' && !r.h.data.stayOnly).map(r => ({ key: r.h.id + 'draft', home: r.h, name: r.name, kind: '', label: 'Draft', text: r.stops ? `${s(r.stops, 'thing')} needed before guests can see it` : 'Ready to go live', tab: 'Setup' as Tab }))).sort((a, b) => +(b.kind === 'bad') - +(a.kind === 'bad'));
  const year = now.slice(0, 4), got = sum(all.payouts.filter(p => p.created_at.startsWith(year)), p => Number(p.our_fee)), done = new Set(all.payouts.map(p => p.booking)), coming = sum(all.bookings.filter(b => b.status === 'confirmed' && b.card_paid > 0 && !done.has(b.id)), b => ourFee({ total: b.card_paid, our_pct: b.our_pct })), stays = all.bookings.filter(b => b.status === 'confirmed' && b.checkin.startsWith(year)), total = sum(stays, b => b.total), direct = sum(stays.filter(b => !b.channel), b => b.total);
  return <>
    <h2>Needs attention</h2>
    {todo.length || reports ? <div className="todo">{reports > 0 && <button className="need" onClick={monitor}><Pill kind="bad">Report</Pill><span>{s(reports, 'report')} from owners to look at</span><span className="small">Community</span></button>}{todo.map(t => <button key={t.key} className="need" onClick={() => open(t.home.id, t.tab)}><Pill kind={t.kind}>{t.label}</Pill><span>{t.text}</span><span className="small">{t.name}</span></button>)}</div>
      : <Empty>All caught up. Requests, double bookings and jobs due at any home appear here.</Empty>}
    <Applications act={act} open={open} answered={answered} />
    <h2>The business in {year}</h2>
    <div className="st">
      <div><b>{usd(total)}</b>booked across all homes</div>
      <div><b>{usd(got)}</b>our fees taken from payouts sent this year</div>
      <div><b>{usd(coming)}</b>our fees to come from every stay already paid for here, before any credit</div>
      <div><b>{stays.length}</b>{stays.length === 1 ? 'stay' : 'stays'} this year{total > 0 && `, ${Math.round(direct / total * 100)}% of it booked direct`}</div>
    </div>
    <p className="small">Bookings and stays are counted by arrival date. Platform stays count once their price is added.</p>
    <div className="mh"><h2>All homes</h2><span className="small">{s(homes.length, 'home')}, {homes.filter(h => h.status === 'live').length} live</span></div>
    {rows.length ? <div className="homes">{rows.map(({ h, name, next, inside, ...r }) => {
      const cover = homeOf(h.data).photos[0]?.src, mine = owners.filter(o => o.home === h.id);
      return <article className="card hm" key={h.id}>
        <div className="cover">{cover ? <img src={cover} alt="" loading="lazy" /> : <span className="small">No photos yet</span>}<Pill kind={h.status}>{h.data.stayOnly && h.status === 'draft' ? 'Community only' : HOME_STATUS[h.status]}</Pill></div>
        <h3><button onClick={() => open(h.id)}>{name}</button></h3>
        <p>{inside ? `Guest here until ${fmt(inside.checkout)}. ` : ''}{next ? `Next arrival ${fmt(next.checkin)}` : inside ? '' : 'No stays booked'}</p>
        <ul className="nums"><li className={r.requests.length ? 'on' : ''}><b>{r.requests.length}</b> {r.requests.length === 1 ? 'request' : 'requests'}</li><li className={r.clashes.length ? 'bad' : ''}><b>{r.clashes.length}</b> double booked</li><li className={r.due ? 'on' : ''}><b>{r.due}</b> {r.due === 1 ? 'job' : 'jobs'} due</li></ul>
        <p className="small">{mine.length ? mine.map(o => o.email).join(', ') : 'No owner added'}<br />{h.data.ours ? 'Our own home' : h.payouts_on ? 'Bank connected' : 'Bank not connected'}{r.left > 0 && !h.data.stayOnly && `. ${s(r.left, 'setup step')} left`}</p>
      </article>;
    })}</div> : <Empty>No homes yet. Add the first one below.</Empty>}
    <AddHome act={act} open={open} start={!homes.length} />
    <CreditTerms act={act} />
  </>;
}

export function AddHome({ act, open, start = false, label = 'Add a home' }: Pick<Props, 'act' | 'open'> & { start?: boolean; label?: string }) {
  const [show, setShow] = useState(start), [name, setName] = useState(''), [slug, setSlug] = useState<string>(), [property, setProperty] = useState(''), [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); let id = '';
    if (await act(async () => { id = await store.addHome(name.trim(), slug ?? slugOf(name)); await saveData(id, d => ({ ...d, home: { ...d.home, property: PROPERTIES.find(p => p.id === property)?.id } })); }, 'Home added. It stays private until you set it live.')) await open(id);
    setBusy(false);
  };
  if (!show) return <button className="ghost" style={{ marginTop: 6 }} onClick={() => setShow(true)}>{label}</button>;
  return <form className="card" onSubmit={save}><h3>{label}</h3>
    <p className="small" style={{ margin: '4px 0 14px' }}>It starts as a private draft with the usual channels and checklist.</p>
    <div className="f"><label>Name<input required maxLength={60} pattern=".*\S.*" autoFocus={!start} value={name} onChange={e => setName(e.target.value)} /></label><label>Which property is it in?<select required value={property} onChange={e => setProperty(e.target.value)}><option value="">Choose one</option>{PROPERTIES.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><SlugField value={slug ?? slugOf(name)} set={setSlug} /></div>
    <div className="acts" style={{ marginTop: 14 }}><button disabled={busy}>{busy ? 'Adding…' : 'Add home'}</button>{!start && <button type="button" className="ghost" onClick={() => setShow(false)}>Cancel</button>}</div>
  </form>;
}

export const SlugField = ({ value, set }: { value: string; set(v: string): void }) => <label>Web address<span className="pre"><span aria-hidden="true">/homes/</span><input required maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, numbers and single dashes" autoCapitalize="none" spellCheck={false} value={value} onChange={e => set(e.target.value.toLowerCase().replace(/\s+/g, '-'))} /></span></label>;
