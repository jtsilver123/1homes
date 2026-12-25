import { OPEN } from '@/lib/phase';
import { useEffect, useState, type FormEvent } from 'react';
import { usd } from '@/lib/format';
import { channelFee, kept } from '@/lib/money';
import { exportUrl, store } from '@/lib/store';
import type { Channel, ChannelInput, Link } from '@/lib/types';
import { GENERAL, GUIDES } from './guides';
import { Badge, More, keeps, type ViewProps } from './shared';

export function Channels({ home, mine, channels, settings, act, say }: ViewProps) {
  const [more, setMore] = useState(false), [first] = useState(() => { const on = channels.filter(c => c.live || c.import_url); return (on.length ? on : channels.filter(c => c.name === 'Airbnb' || c.name === 'Vrbo')).map(c => c.id); }), linked = channels.some(c => c.import_url);
  // A card keeps its place until the page is opened again, so turning one on never loses a link just pasted into it.
  const [link, setLink] = useState<Link>(); useEffect(() => { store.link(home.id).then(setLink, () => {}); }, [home.id, channels]);
  const via = link?.live ? link.sites : [], calendars = channels.filter(c => !via.includes(c.name));
  const using = calendars.filter(c => first.includes(c.id)), rest = calendars.filter(c => !using.includes(c)), card = (c: Channel) => <ChannelCard key={c.id} c={c} total={settings.baseRate * 5} keeps={keeps(mine)} act={act} say={say} />;
  const [busy, setBusy] = useState(false), any = linked || !!link?.live;
  const sync = async () => {
    setBusy(true);
    let r: Awaited<ReturnType<typeof store.sync>> = [];
    if (await act(async () => { r = await store.sync(home.id); })) {
      const bad = r.filter(x => !x.ok);
      say(!r.length ? 'No booking site is connected yet. Open one below and follow the steps.' : bad.length ? `We could not read ${bad.map(x => x.name).join(', ')}. The reason is shown below.` : 'Done. Everything is up to date.', bad.length > 0);
    }
    setBusy(false);
  };
  const addChannel = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget;
    if (await act(() => store.addChannel(home.id, String(new FormData(f).get('name')).trim()), 'Added')) f.reset();
  };
  return <>
    <div className="mh"><h2>Booking sites</h2>{any && <button onClick={sync} disabled={busy}>{busy ? 'Checking…' : 'Check for new bookings'}</button>}</div>
    <p className="lead">{!any && 'Connect the sites you use. '}A stay booked on one site closes those dates on the rest. It can take a few hours.</p>
    {link?.live && <section className="card"><h3>{link.sites.join(' and ')}: connected directly</h3>
      <p>Change prices and dates here. We send them on, and stays booked there arrive here with the guest’s name and what it pays. It takes up to 15 minutes.</p>
      <p className={link.last_error ? 'err' : 'small'} role={link.last_error ? 'alert' : undefined}>{link.last_error || (link.last_sync ? 'Everything matches. Last checked ' + new Date(link.last_sync).toLocaleString() : 'Not checked yet.')}</p>
      <details className="fold"><summary>What stays on those sites</summary><p>Photos, cleaning fees, house rules and messages with those guests. Do not change prices or dates there, because ours replace them.</p></details></section>}
    {using.map(card)}
    <More title="Other booking sites" hint={rest.length ? rest.slice(0, 3).map(c => c.name).join(', ') + (rest.length > 3 ? ' and more' : '') : 'Add one you use'}>{rest.map(card)}{!more ? <button className="ghost" onClick={() => setMore(true)}>Add another booking site</button> :
    <form className="card" onSubmit={addChannel}><h3>Add a booking site</h3><div className="f" style={{ marginTop: 12 }}><label>Name<input name="name" maxLength={60} required placeholder="Booking.com" /></label></div><div className="acts" style={{ marginTop: 12 }}><button>Add</button></div></form>}</More>
  </>;
}

function ChannelCard({ c, total, keeps, act, say }: { c: Channel; total: number; keeps: string } & Pick<ViewProps, 'act' | 'say'>) {
  const link = exportUrl(c), guide = GUIDES[c.name] ?? GENERAL, stay = { total, our_pct: 0, fee_pct: c.fee ?? 0 };
  const [bad, setBad] = useState(''), [busy, setBusy] = useState(false), alone = c.kind === 'calendar' && c.live && !c.import_url, [open, setOpen] = useState(false), linked = c.kind !== 'calendar' || !!c.import_url;
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBad('');
    const d = new FormData(e.currentTarget), fee = String(d.get('fee'));
    const p: ChannelInput = { live: d.has('live'), fee: fee === '' ? null : +fee, listing_url: String(d.get('listing_url')) };
    if (c.kind === 'calendar') p.import_url = String(d.get('import_url')).trim().replace(/^webcal:/, 'https:');
    // The most common slip is to copy the page's own address, not the calendar's.
    if (p.import_url && !/ical|\.ics|calendar/i.test(p.import_url)) { setBad(`That link is not a calendar. In ${c.name}, copy the calendar link. It usually ends in .ics.`); return; }
    // A new calendar link turns the site on, so there is no second step to miss.
    const fresh = !!p.import_url && p.import_url !== c.import_url; if (fresh) p.live = true;
    setBusy(true);
    const ok = await act(() => store.updateChannel(c.id, p), fresh ? undefined : 'Saved');
    if (ok && fresh) { // read it at once, so they know it worked
      let r: Awaited<ReturnType<typeof store.sync>> = [];
      if (await act(async () => { r = await store.sync(c.home); })) { const mine = r.find(x => x.name === c.name); say(mine && !mine.ok ? `Saved, but we could not read ${c.name}. Check that the link is copied in full.` : mine ? `${c.name} is connected. Now copy our link to ${c.name}.` : 'Saved', !!mine && !mine.ok); }
    }
    setBusy(false);
  };
  const put = (live: boolean) => () => store.updateChannel(c.id, { live, fee: c.fee, listing_url: c.listing_url });
  const turn = (live: boolean) => { if (live && !c.import_url) setOpen(true); return act(put(live), c.kind === 'manual' ? 'Saved' : live ? c.import_url ? `${c.name} is on` : `${c.name} is on. Now connect its calendar below.` : `${c.name} is off. Its calendar will show every date as taken.`, put(c.live)); };
  const copy = async () => { try { await navigator.clipboard.writeText(link); say('Copied'); } catch { say('Copy was blocked. Select the text instead.', true); } };
  const fee = <>
      {c.note && <p style={{ marginBottom: 12 }}>{c.note}</p>}
      <p>{c.fee == null ? `Add the fee to see what ${keeps === 'you keep' ? keeps : 'the ' + keeps}.` : `On a 5-night ${usd(stay.total)} stay, the platform takes ${usd(channelFee(stay))}${OPEN ? ', we take nothing' : ''} and ${keeps === 'you keep' ? keeps : 'the ' + keeps} ${usd(kept(stay))}.`}</p>
      <div className="f"><label>Fee, %<input name="fee" type="number" min="0" max="100" step="0.01" defaultValue={c.fee ?? ''} placeholder="Add the fee" /></label><label>Listing link<input name="listing_url" type="url" defaultValue={c.listing_url} /></label></div>
  </>;
  return <form className="card" onSubmit={save} onInvalidCapture={e => { const d = (e.target as HTMLElement).closest('details'); if (d) d.open = true; }}>
    <div className="hd"><h3><Badge name={c.name} /></h3>{linked && <label className="sw"><input type="checkbox" name="live" key={String(c.live)} defaultChecked={c.live} aria-label={c.kind === 'manual' ? `Using ${c.name}` : `${c.name}, open for booking`} onChange={e => turn(e.currentTarget.checked)} />{c.live ? 'On' : 'Off'}</label>}</div>
    {c.kind === 'calendar' && <p className={alone ? 'small c-not' : 'small'}>{alone ? 'Not connected yet. Stays booked there do not close dates here' : !c.import_url ? 'Calendar not connected yet' : c.last_error ? 'We could not read its calendar' : c.last_sync ? 'Calendar connected' : 'Calendar link saved, not checked yet'}{c.live || !c.import_url ? '' : '. Turned off, so it shows every date as taken'}</p>}
    <details open={open || !!c.last_error} onToggle={e => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}><summary>{c.kind === 'calendar' ? c.import_url ? 'Calendar, fee and links' : `Connect ${c.name}` : 'Fee and link'}</summary>
      {c.kind === 'calendar' && !c.import_url && <p><b>You will need a computer for this.</b> It takes about 5 minutes.{OPEN && ' Stuck? Ask us and we will do it with you.'}</p>}
      {c.kind === 'calendar' && <ol className="how">
        {guide.theirs.map(t => <li key={t}>{t}</li>)}
        <li>Paste it here, then press Save.<label>Calendar link from {c.name}<input name="import_url" type="url" defaultValue={c.import_url} placeholder="https://" onChange={() => setBad('')} /></label>{bad && <p className="err" role="alert">{bad}</p>}{!c.import_url && <button disabled={busy}>{busy ? 'Checking…' : 'Save'}</button>}</li>
        {c.import_url && c.live ? <li>Now copy our link. {guide.ours}<label>Our calendar link<input readOnly value={link} onFocus={e => e.target.select()} /></label><button type="button" className="ghost" onClick={copy}>Copy our link</button></li> : <li>{c.import_url ? `Turn ${c.name} on at the top of this card. ` : 'Our own link then appears here. '}You paste it into {c.name}, so it closes dates booked elsewhere.</li>}
        {guide.note && <li>{guide.note}</li>}
      </ol>}
      {c.kind === 'calendar' && <details className="fold"><summary>Not on {c.name} yet?</summary><p>{guide.start ?? `Create an owner account on ${c.name} and list the home.`} Set up, then Your page, has text you can paste.{guide.join && <> <a href={guide.join} target="_blank" rel="noopener">Start on {c.name}</a></>}</p></details>}
      {c.kind === 'calendar' ? <details className="fold"><summary>Fee and listing link</summary>{fee}{!linked && <div className="acts" style={{ marginTop: 12 }}><button className="ghost" disabled={busy}>Save</button></div>}</details> : fee}
      {!linked ? null : c.kind === 'calendar' ? <p className={c.last_error ? 'err' : 'small'} style={{ marginTop: 10 }}>{c.last_error ? 'We could not read this calendar. ' + c.last_error : c.last_sync ? 'Last checked ' + new Date(c.last_sync).toLocaleString() : 'Not checked yet.'}</p> : <p className="small">No calendar link, so this switch is only your own record.</p>}
      <div className="acts" style={{ marginTop: 12 }}>{linked && <button disabled={busy}>{busy ? 'Checking…' : 'Save'}</button>}{c.listing_url.startsWith('https://') && <a className="btn ghost" href={c.listing_url} target="_blank" rel="noopener">Open listing</a>}</div>
    </details>
  </form>;
}
