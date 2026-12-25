import { OPEN } from '@/lib/phase';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errorText } from '@/lib/format';
import { store } from '@/lib/store';
import type { Helper } from '@/lib/types';
import { Empty, More, Pill, Sure, type ViewProps } from './shared';

/** Who can run this home: a main owner, and up to five more, such as a partner or family. */
export function Access({ home, homes, owners, me, main, act, say }: ViewProps) {
  const list = owners.filter(o => o.home === home.id), solo = homes.length === 1, [busy, setBusy] = useState(false), room = (me.team || main) && list.length < 6, [ask, setAsk] = useState(''), [swap, setSwap] = useState(false);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, email = String(new FormData(f).get('email')).trim().toLowerCase();
    if (ask !== email) { setAsk(email); return; }
    let sent = false; setBusy(true);
    if (await act(async () => { sent = await store.addOwner({ home: home.id, email }); if (swap && list.length) await store.makeMain({ home: home.id, email, main: false }); })) { f.reset(); setAsk(''); setSwap(false); say(sent ? `Added. We emailed ${email} how to sign in.` : `Added, but the email was not sent. Tell ${email} to sign in at ${location.host}/admin.`, !sent); }
    setBusy(false);
  };
  const again = async (email: string) => {
    setBusy(true); let sent = false;
    if (await act(async () => { sent = await store.askAgain({ home: home.id, email }); })) say(sent ? `Sent. ${email} has a new email from us.` : `The email was not sent. Tell ${email} to sign in at ${location.host}/admin.`, !sent);
    setBusy(false);
  };
  return <><h2>Who can sign in</h2><p className="lead">Each person signs in with their own email and runs this home. The main owner also looks after the bank and who is on this list.</p>
    <div className="card">
      {list.length ? list.map(o => <div className="line" key={o.email}><span>{o.email}{o.email === me.email.toLowerCase() && ' (you)'} <Pill kind={o.main ? 'good' : ''}>{o.main ? 'Main owner' : 'Owner'}</Pill>{o.waiting && <> <Pill kind="warm">Invited, not signed in yet</Pill></>}</span>
        {!o.main && main && <span className="acts">{o.waiting && <button type="button" className="link" disabled={busy} aria-label={`Send the email to ${o.email} again`} onClick={() => again(o.email)}>Send the email again</button>}<Sure label="Make main owner" say={`Make ${o.email} the main owner`} ask={`They will look after this list, and need to ${home.data.ours ? '' : 'connect their own bank and '}say how their guests pay.`} yes="Make main owner" go={() => act(() => store.makeMain(o), 'Changed')} /><Sure label="Remove" say={`Remove ${o.email}`} ask="They lose access to this home." yes="Remove" go={() => act(() => store.removeOwner(o), 'Removed')} /></span>}</div>)
        : <Empty>{!OPEN ? 'Add your own email first, then family who help run it.' : solo ? 'You run this home as a Superadmin. Add an owner’s email if someone should run it without seeing everything.' : 'No owner yet. The first person you add is the main owner.'}</Empty>}
      {room && <form className="f end" onSubmit={add} onInput={() => setAsk('')}><label>{!list.length ? 'Main owner’s email' : swap ? 'New main owner’s email' : 'Add another owner’s email'}<input name="email" type="email" required maxLength={200} /></label>{list.length > 0 && <label className="sw tick"><input type="checkbox" checked={swap} onChange={e => setSwap(e.target.checked)} /><span>Make them the main owner</span></label>}<button disabled={busy}>{busy ? 'Adding…' : ask ? 'Yes, add them' : 'Add'}</button>{ask && <p role="status" style={{ gridColumn: '1 / -1' }}>{ask} will see everything about this home: guests, prices and stays.{swap && ` They become the main owner, and need to ${home.data.ours ? '' : 'connect their own bank and '}say how their guests pay. The main owner now stays on as an owner.`} We will email them how to sign in. Is the email right?</p>}</form>}
      {(me.team || main) && list.length >= 6 && <p className="small">A home can have up to 6 owners. Remove one to add someone else.</p>}
      {list.length > 0 && <p className="small" style={{ marginTop: 12 }}>{list.length === 1 ? 'To change the main owner, add their email and tick “Make them the main owner”. You can then remove the old one.' : 'To change the main owner, tap “Make main owner” beside their name.'}{OPEN && ' Couples can share one profile in the community.'}</p>}
    </div>
    <Helpers {...{ home, main, say }} /></>;
}

/** The cleaner or local manager this owner hires. Optional, so it stays closed until asked for. */
function Helpers({ home, main, say }: Pick<ViewProps, 'home' | 'main' | 'say'>) {
  const [list, setList] = useState<Helper[]>([]), [busy, setBusy] = useState(false), load = useCallback(() => store.helpers(home.id).then(setList), [home.id]);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); await load(); return true; } catch (e) { say(errorText(e), true); return false; } finally { setBusy(false); } };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, email = String(new FormData(f).get('helper')).trim().toLowerCase(); let sent = false;
    if (await run(async () => { sent = await store.addHelper({ home: home.id, email }); })) { f.reset(); say(sent ? `Added. We emailed ${email} how to sign in.` : `Added, but no email was sent. Tell ${email} to sign in at ${location.host}/jobs.`, !sent); }
  };
  return <More title="Your cleaner or local manager" hint={list.length ? `${list.length} ${list.length === 1 ? 'person' : 'people'} can see your dates and jobs` : 'Give them their own page, if you have someone'}>
    <p className="lead">They see when people arrive and leave, how many are coming, and the jobs to do. They never see names, prices, messages or door codes.</p>
    {list.map(h => <div className="line" key={h.email}><span>{h.email}</span>{main && <Sure label="Remove" say={`Remove ${h.email}`} ask="They stop seeing your dates." yes="Remove" go={async () => { if (await run(() => store.removeHelper(h))) say('Removed'); }} />}</div>)}
    {main ? <form className="f end" onSubmit={add}><label>Their email<input name="helper" type="email" required maxLength={200} /></label><button disabled={busy}>{busy ? 'Adding…' : 'Add'}</button></form> : <p className="small">The main owner can add or remove people.</p>}
    <p className="small">Choose which jobs are theirs under Stays, then Checklist, then Change the list.</p>
  </More>;
}
