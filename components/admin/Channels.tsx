import { useState, type FormEvent } from 'react';
import { usd } from '@/lib/format';
import { channelFee, kept, ourFee } from '@/lib/money';
import { exportUrl, store } from '@/lib/store';
import type { Channel, ChannelInput } from '@/lib/types';
import { GENERAL, GUIDES } from './guides';
import { Badge, keeps, type ViewProps } from './shared';

export function Channels({ home, mine, channels, settings, act, say }: ViewProps) {
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const sync = async () => {
    setBusy(true);
    let r: Awaited<ReturnType<typeof store.sync>> = [];
    if (await act(async () => { r = await store.sync(home.id); })) {
      const bad = r.filter(x => !x.ok);
      say(!r.length ? 'No booking site is connected yet. Open one below and follow the steps.' : bad.length ? `We could not read ${bad.map(x => x.name).join(', ')}. Check the calendar link you saved for it below.` : 'Done. Everything is up to date.', bad.length > 0);
    }
    setBusy(false);
  };
  const addChannel = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget;
    if (await act(() => store.addChannel(home.id, String(new FormData(f).get('name')).trim()), 'Added')) f.reset();
  };
  return <>
    <div className="mh"><h2>Booking sites</h2><button onClick={sync} disabled={busy}>{busy ? 'Checking…' : 'Check for new bookings'}</button></div>
    <p className="lead">Connect Airbnb, Vrbo and others here. A stay booked on one closes those dates on the rest. Other sites can take a few hours to catch up. If you turn a site off, it shows every date as taken.</p>
    {channels.map(c => <ChannelCard key={c.id} c={c} example={{ total: settings.baseRate * 5, our_pct: home.channel_pct }} keeps={keeps(mine)} act={act} say={say} />)}
    {!more ? <button className="ghost" onClick={() => setMore(true)}>Add another booking site</button> :
    <form className="card" onSubmit={addChannel}><h3>Add a booking site</h3><div className="f" style={{ marginTop: 12 }}><label>Name<input name="name" maxLength={60} required placeholder="Booking.com" /></label></div><div className="acts" style={{ marginTop: 12 }}><button>Add</button></div></form>}
  </>;
}

function ChannelCard({ c, example, keeps, act, say }: { c: Channel; example: { total: number; our_pct: number }; keeps: string } & Pick<ViewProps, 'act' | 'say'>) {
  const link = exportUrl(c), guide = GUIDES[c.name] ?? GENERAL, stay = { ...example, fee_pct: c.fee ?? 0 };
  const [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBad('');
    const d = new FormData(e.currentTarget), fee = String(d.get('fee'));
    const p: ChannelInput = { live: d.has('live'), fee: fee === '' ? null : +fee, listing_url: String(d.get('listing_url')) };
    if (c.kind === 'calendar') p.import_url = String(d.get('import_url')).trim().replace(/^webcal:/, 'https:');
    // The most common slip is to copy the page's own address, not the calendar's.
    if (p.import_url && !/ical|\.ics|calendar/i.test(p.import_url)) { setBad(`That link is not a calendar. In ${c.name}, copy the calendar link. It usually ends in .ics.`); return; }
    setBusy(true);
    const ok = await act(() => store.updateChannel(c.id, p), p.import_url && p.import_url !== c.import_url ? undefined : 'Saved');
    if (ok && p.import_url && p.import_url !== c.import_url) { // read it at once, so they know it worked
      let r: Awaited<ReturnType<typeof store.sync>> = [];
      if (await act(async () => { r = await store.sync(c.home); })) { const mine = r.find(x => x.name === c.name); say(mine && !mine.ok ? `Saved, but we could not read ${c.name}. Check that the link is copied in full.` : mine ? `${c.name} is connected.` : `Saved. Turn ${c.name} on to start using it.`, !!mine && !mine.ok); }
    }
    setBusy(false);
  };
  const put = (live: boolean) => () => store.updateChannel(c.id, { live, fee: c.fee, listing_url: c.listing_url });
  const turn = (live: boolean) => act(put(live), c.kind === 'manual' ? 'Saved' : live ? c.import_url ? `${c.name} is on` : `${c.name} is on. Now connect its calendar below.` : `${c.name} is off. Its calendar will show every date as taken.`, put(c.live));
  const copy = async () => { try { await navigator.clipboard.writeText(link); say('Copied'); } catch { say('Copy was blocked. Select the text instead.', true); } };
  return <form className="card" onSubmit={save}>
    <div className="hd"><h3><Badge name={c.name} /></h3><label className="sw"><input type="checkbox" name="live" key={String(c.live)} defaultChecked={c.live} aria-label={c.kind === 'manual' ? `Using ${c.name}` : `${c.name}, open for booking`} onChange={e => turn(e.currentTarget.checked)} />{c.live ? 'On' : 'Off'}</label></div>
    {c.note && <p style={{ marginBottom: 12 }}>{c.note}</p>}
    <p>{c.fee == null ? `Add the fee to see what ${keeps === 'you keep' ? keeps : 'the ' + keeps}.` : `On a 5-night ${usd(stay.total)} stay, the platform takes ${usd(channelFee(stay))}${stay.our_pct ? `, our fee is ${usd(ourFee(stay))}` : ''} and ${keeps === 'you keep' ? keeps : 'the ' + keeps} ${usd(kept(stay))}.`}</p>
    {c.kind === 'calendar' && <p className="small">{!c.import_url ? 'Calendar not connected yet' : c.last_error ? 'We could not read its calendar' : c.last_sync ? 'Calendar connected' : 'Calendar link saved, not checked yet'}{c.live ? '' : '. Turned off, so it shows every date as taken'}</p>}
    <details open={!!(c.import_url || c.last_error)}><summary>{c.kind === 'calendar' ? 'Connect the calendar, fee and links' : 'Fee and link'}</summary>
      {c.kind === 'calendar' && <ol className="how">
        <li>{guide.theirs} Paste it here.<label>Calendar link from {c.name}<input name="import_url" type="url" defaultValue={c.import_url} placeholder="https://" onChange={() => setBad('')} /></label></li>
        <li>Now copy our link. {guide.ours}<label>Our calendar link<input readOnly value={link} onFocus={e => e.target.select()} /></label><button type="button" className="ghost" onClick={copy}>Copy our link</button></li>
        <li>Turn {c.name} on at the top of this card, then press Save below. We check it right away.</li>
        {guide.note && <li>{guide.note}</li>}
      </ol>}
      {c.kind === 'calendar' && <p className="err" role="alert">{bad}</p>}
      {c.kind === 'calendar' && <details className="fold"><summary>Not on {c.name} yet?</summary><p>{guide.start ?? `Create an owner account on ${c.name} and list the home.`} The Home page here has text you can paste.{guide.join && <> <a href={guide.join} target="_blank" rel="noopener">Start on {c.name}</a></>}</p></details>}
      <div className="f"><label>Fee, %<input name="fee" type="number" min="0" max="100" step="0.01" defaultValue={c.fee ?? ''} placeholder="Add the fee" /></label><label>Listing link<input name="listing_url" type="url" defaultValue={c.listing_url} /></label></div>
      {c.kind === 'calendar' ? <p className={c.last_error ? 'err' : 'small'} style={{ marginTop: 10 }}>{c.last_error ? 'We could not read this calendar. ' + c.last_error : c.last_sync ? 'Last checked ' + new Date(c.last_sync).toLocaleString() : 'Not checked yet.'}</p> : <p className="small">No calendar link, so this switch is only your own record.</p>}
      <div className="acts" style={{ marginTop: 12 }}><button disabled={busy}>{busy ? 'Checking…' : 'Save'}</button>{c.listing_url.startsWith('https://') && <a className="btn ghost" href={c.listing_url} target="_blank" rel="noopener">Open listing</a>}</div>
    </details>
  </form>;
}
