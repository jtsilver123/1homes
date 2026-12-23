import { useState, type FormEvent } from 'react';
import { store } from '@/lib/store';
import { Empty, Pill, Sure, type ViewProps } from './shared';

/** Who can run this home: a main owner, and usually one more person, often their partner. */
export function Access({ home, homes, owners, me, main, act, say }: ViewProps) {
  const list = owners.filter(o => o.home === home.id), solo = homes.length === 1, [busy, setBusy] = useState(false), room = (me.team || main) && list.length < 2, [ask, setAsk] = useState('');
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, email = String(new FormData(f).get('email')).trim().toLowerCase();
    if (ask !== email) { setAsk(email); return; }
    let sent = false; setBusy(true);
    if (await act(async () => { sent = await store.addOwner({ home: home.id, email }); })) { f.reset(); setAsk(''); say(sent ? `Added. We emailed ${email} how to sign in.` : `Added, but the email was not sent. Tell ${email} to sign in at ${location.host}/admin.`, !sent); }
    setBusy(false);
  };
  return <><h2>Who can sign in</h2><p className="lead">Each person signs in with their own email and runs this home. The main owner also looks after the bank and who is on this list.</p>
    <div className="card">
      {list.length ? list.map(o => <div className="line" key={o.email}><span>{o.email}{o.email === me.email.toLowerCase() && ' (you)'} <Pill kind={o.main ? 'good' : ''}>{o.main ? 'Main owner' : 'Second owner'}</Pill></span>
        {!o.main && main && <span className="acts"><Sure label="Make main owner" say={`Make ${o.email} the main owner`} ask="They will look after this list, and need to connect their own bank to be paid." yes="Make main owner" go={() => act(() => store.makeMain(o), 'Changed')} /><Sure label="Remove" say={`Remove ${o.email}`} ask="They lose access to this home." yes="Remove" go={() => act(() => store.removeOwner(o), 'Removed')} /></span>}</div>)
        : <Empty>{solo ? 'You run this home as a Superadmin. Add an owner’s email if someone should run it without seeing everything.' : 'No owner yet. The first person you add is the main owner.'}</Empty>}
      {room && <form className="f end" onSubmit={add} onInput={() => setAsk('')}><label>{list.length ? 'Second owner’s email' : 'Main owner’s email'}<input name="email" type="email" required maxLength={200} /></label><button disabled={busy}>{busy ? 'Adding…' : ask ? 'Yes, add them' : 'Add'}</button>{ask && <p role="status" style={{ flexBasis: '100%' }}>{ask} will see everything about this home: guests, prices and stays. Is the email right?</p>}</form>}
      {list.length > 0 && <p className="small" style={{ marginTop: 12 }}>{list.length === 1 ? 'Wrong email? Add the right one, make them the main owner, then remove the old one.' : 'To replace the main owner, make someone else the main owner first.'} Couples can share one profile in the community.</p>}
    </div></>;
}
