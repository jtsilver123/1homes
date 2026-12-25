import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ADDRESS, type Connected, type Made } from '@/lib/assistants';
import { errorText } from '@/lib/format';
import { store } from '@/lib/store';
import { More, Pill, Sure, day, type ViewProps } from './shared';

/** Connects the assistant an owner already uses, so they can run the home by sending it a message. */
export function Own({ home, say }: ViewProps) {
  const [list, setList] = useState<Connected[]>(), [made, setMade] = useState<Made[]>([]), [error, setError] = useState('');
  const load = useCallback(async () => { try { const [a, b] = await Promise.all([store.assistants(), store.assistantChanges(home.id)]); setList(a); setMade(b); setError(''); } catch (e) { setError(errorText(e)); } }, [home.id]);
  useEffect(() => { load(); }, [load]);
  const link = (store.demo ? 'https://your-site.com' : location.origin) + ADDRESS;
  const copy = async () => { try { await navigator.clipboard.writeText(link); say('Copied'); } catch { say('Copy was blocked. Select the text instead.', true); } };
  const run = async (f: () => Promise<void>, done: string) => { try { await f(); say(done); } catch (e) { say(errorText(e), true); } await load(); };
  return <More title="Already use ChatGPT, Claude or Muse?" hint={list?.length ? `${list.map(a => a.name).join(', ')} can see this home` : 'You can message it about your home'}>
    <p className="lead">Connect it once, then just message it: “Who is coming next?” or “Close the first week of May for us.”</p>
    {error && <p className="err" role="alert">{error}</p>}
    {!!list?.length && <div className="card">{list.map(a => <div className="line" key={a.client}><span><b>{a.name}</b> <Pill kind={a.changes ? 'good' : ''}>{a.changes ? 'Can make changes' : 'Can only look'}</Pill><br /><span className="small">{a.used_at ? `Last used ${day(a.used_at)}` : `Connected ${day(a.created_at)}`}</span></span>
      <span className="acts">{a.changes ? <button className="link" onClick={() => run(() => store.letChange(a.client, false), `${a.name} can now only look.`)}>Only let it look</button>
        : <Sure label="Let it make changes" say={`Let ${a.name} make changes`} ask="It can answer requests, write to guests, change prices, add stays, close nights and mark money as arrived. It never sees your bank or door codes, and you get an email after each change." yes="Yes, let it" no="Not now" go={() => run(() => store.letChange(a.client, true), `${a.name} can now make changes when you say yes.`)} />}
        <Sure label="Disconnect" say={`Disconnect ${a.name}`} ask="It will no longer see your home." yes="Disconnect" go={() => run(() => store.disconnect(a.client), `${a.name} is disconnected.`)} /></span></div>)}</div>}
    {made.length > 0 && <div className="card"><b>What it did for you</b>{made.map(m => <div className="line" key={m.code}><span>{m.says}</span><span className="small">{m.name}, {day(m.done_at)}</span></div>)}</div>}
    <details className="card" open={list?.length === 0}><summary><b>{list?.length ? 'Connect another' : 'How to connect it'}</b></summary>
      <ol className="steps"><li>In your assistant’s settings, find Connectors and choose to add your own. Not every assistant or plan has this.</li>
        <li>Paste this address. <label>Address<input readOnly value={link} onFocus={e => e.target.select()} /></label><button type="button" className="ghost" onClick={copy}>Copy the address</button></li>
        <li>It opens a page here. Sign in, and choose whether it can only look, or make changes too.</li></ol>
      <p className="small">Your assistant’s company will see what it reads: guest names, messages, dates and amounts. It never sees guests’ contact details, door codes or your bank, and it cannot change prices.</p>
      {store.demo && <p><Link href="/connect">See what connecting looks like</Link></p>}</details>
  </More>;
}
