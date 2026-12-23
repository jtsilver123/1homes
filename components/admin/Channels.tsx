import { useState, type FormEvent } from 'react';
import { usd } from '@/lib/format';
import { channelFee, kept, ourFee } from '@/lib/money';
import { exportUrl, store } from '@/lib/store';
import type { Channel, ChannelInput } from '@/lib/types';
import { GENERAL, GUIDES } from './guides';
import { Badge, keeps, type ViewProps } from './shared';

export function Channels({ home, mine, channels, settings, act, say }: ViewProps) {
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
    <form className="card" onSubmit={addChannel}><h3>Add a booking site</h3><div className="f" style={{ marginTop: 12 }}><label>Name<input name="name" maxLength={60} required placeholder="Booking.com" /></label></div><div className="acts" style={{ marginTop: 12 }}><button>Add</button></div></form>
  </>;
}

function ChannelCard({ c, example, keeps, act, say }: { c: Channel; example: { total: number; our_pct: number }; keeps: string } & Pick<ViewProps, 'act' | 'say'>) {
  const link = exportUrl(c), guide = GUIDES[c.name] ?? GENERAL, stay = { ...example, fee_pct: c.fee ?? 0 };
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), fee = String(d.get('fee'));
    const p: ChannelInput = { live: d.has('live'), fee: fee === '' ? null : +fee, listing_url: String(d.get('listing_url')) };
    if (c.kind === 'calendar') p.import_url = String(d.get('import_url')).trim().replace(/^webcal:/, 'https:');
    act(() => store.updateChannel(c.id, p), 'Saved');
  };
  const put = (live: boolean) => () => store.updateChannel(c.id, { live, fee: c.fee, listing_url: c.listing_url });
  const turn = (live: boolean) => act(put(live), c.kind === 'manual' ? 'Saved' : live ? c.import_url ? `${c.name} is on` : `${c.name} is on. Now connect its calendar below.` : `${c.name} is off. Its calendar will show every date as taken.`, put(c.live));
  const copy = async () => { try { await navigator.clipboard.writeText(link); say('Copied'); } catch { say('Copy was blocked. Select the text instead.', true); } };
  return <form className="card" onSubmit={save}>
    <div className="hd"><h3><Badge name={c.name} /></h3><label className="sw"><input type="checkbox" name="live" key={String(c.live)} defaultChecked={c.live} aria-label={c.kind === 'manual' ? `Using ${c.name}` : `${c.name}, open for booking`} onChange={e => turn(e.currentTarget.checked)} />{c.live ? 'On' : 'Off'}</label></div>
    {c.note && <p style={{ marginBottom: 12 }}>{c.note}</p>}
    <p>{c.fee == null ? `Add the fee to see what ${keeps === 'you keep' ? keeps : 'the ' + keeps}.` : `On a 5-night ${usd(stay.total)} stay, the platform takes ${usd(channelFee(stay))}${stay.our_pct ? `, our fee is ${usd(ourFee(stay))}` : ''} and ${keeps === 'you keep' ? keeps : 'the ' + keeps} ${usd(kept(stay))}.`}</p>
    {c.kind === 'calendar' && <p className="small">{c.import_url ? 'Calendar connected' : 'Calendar not connected yet'}{c.live ? '' : '. Turned off, so it shows every date as taken'}</p>}
    <details open={!!(c.import_url || c.last_error)}><summary>{c.kind === 'calendar' ? 'Connect the calendar, fee and links' : 'Fee and link'}</summary>
      {c.kind === 'calendar' && <ol className="how">
        <li>{guide.start ?? `Create an owner account on ${c.name} and list the home.`} The Home page here has text you can paste.{guide.join && <> <a href={guide.join} target="_blank" rel="noopener">Start on {c.name}</a></>}</li>
        <li>{guide.theirs} Paste it in “Calendar link from {c.name}” below, then press Save.</li>
        <li>Press “Copy our link” below. {guide.ours}</li>
        <li>Turn it on at the top of this card. Then press “Check for new bookings” at the top.</li>
        {guide.note && <li>{guide.note}</li>}
      </ol>}
      <div className="f"><label>Fee, %<input name="fee" type="number" min="0" max="100" step="0.01" defaultValue={c.fee ?? ''} placeholder="Add the fee" /></label><label>Listing link<input name="listing_url" type="url" defaultValue={c.listing_url} /></label></div>
      {c.kind === 'calendar' ? <>
        <div className="f" style={{ marginTop: 14 }}><label>Calendar link from {c.name}<input name="import_url" type="url" defaultValue={c.import_url} placeholder="https://" /></label><label>Our calendar link, to paste into {c.name}<input readOnly value={link} /></label></div>
        <p className={c.last_error ? 'err' : 'small'} style={{ marginTop: 10 }}>{c.last_error ? 'We could not read this calendar. ' + c.last_error : c.last_sync ? 'Last checked ' + new Date(c.last_sync).toLocaleString() : 'Not checked yet.'}</p>
      </> : <p className="small">No calendar link, so this switch is only your own record.</p>}
      <div className="acts" style={{ marginTop: 12 }}><button>Save</button>{c.kind === 'calendar' && <button type="button" className="ghost" onClick={copy}>Copy our link</button>}{c.listing_url.startsWith('https://') && <a className="btn ghost" href={c.listing_url} target="_blank" rel="noopener">Open listing</a>}</div>
    </details>
  </form>;
}
