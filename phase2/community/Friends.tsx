import { useState, type FormEvent, type ReactNode } from 'react';
import { hereNow, type Found, type FriendState } from '@/phase2/lib/community';
import { errorText } from '@/lib/format';
import { PROPERTIES, propertyOf } from '@/lib/properties';
import { today } from '@/lib/pricing';
import { community } from '@/phase2/store/community';
import { Sure } from '@/components/admin/shared';
import { Avatar, Icon, MemberCard, NeedsProfile, Properties, type ViewProps } from './parts';

/** Requests, friends, and the two ways to find people: public profiles, or a property and exact unit. */
export function Friends(p: ViewProps) {
  const { club, act, go } = p, { circle } = club, me = club.profile?.id, may = !!club.profile && !club.profile.held, now = today(), [q, setQ] = useState(''), [at, setAt] = useState('');
  const here = (id: string) => club.visits.some(v => v.profile === id && v.shared && hereNow(v, now)) && <p className="c-here-tag"><i />In Cabo now</p>;
  const mine = club.people.filter(c => circle.friends.includes(c.id)), others = club.people.filter(c => c.id !== me && !circle.friends.includes(c.id)), words = q.trim().toLowerCase();
  const fits = (c: (typeof others)[number]) => (!at || c.units.some(u => u.property === at)) && (!words || [c.name, ...c.homes, ...c.units.map(u => propertyOf(u.property)?.name ?? '')].some(s => s.toLowerCase().includes(words)));
  const friends = mine.filter(fits), open = others.filter(fits), looking = !!at || !!words;
  const block = (id: string, name: string) => <Sure label="Block" say={`Block ${name}`} ask="Neither of you will see, find or ask the other. They are not told." yes="Block" go={() => act(() => community.block(id), 'Blocked')} />;
  const state = (id: string): FriendState => circle.waiting.some(x => x.id === id) ? 'waiting' : circle.asked.some(x => x.id === id) ? 'asked' : 'none';
  return <>
    {!may && <div className="c-top"><NeedsProfile club={club} go={go} to="make friends here" /></div>}
    {may && !!circle.waiting.length && <><h2>Asking to be friends</h2><ul className="c-feed c-asks">{circle.waiting.map(x => <li key={x.id}><Avatar who={{ ...x, kind: 'person', photo: '' }} /><b>{x.name}</b><div className="acts"><button aria-label={`Accept ${x.name}`} onClick={() => act(() => community.answer(x.id, true), `You and ${x.name} are friends now.`)}>Accept</button><button className="ghost" aria-label={`Decline ${x.name}`} onClick={() => act(() => community.answer(x.id, false), 'Declined. They are not told.')}>Decline</button>{block(x.id, x.name)}</div></li>)}</ul></>}
    {mine.length + others.length > 3 && <div className="c-filters c-look"><label>Property<select value={at} onChange={e => setAt(e.target.value)}><option value="">All</option>{PROPERTIES.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Name<input type="search" value={q} onChange={e => setQ(e.target.value)} /></label></div>}
    {may && <>
      <h2>Your friends</h2>
      {club.profile!.partner && <p className="small c-under">You and {club.profile!.partner.first || 'your partner'} share one list.</p>}
      {friends.length ? <div className="c-members">{friends.map(c => <MemberCard key={c.id} card={c} visits={club.visits} badge={here(c.id)} foot={<><Sure label="Remove friend" say={`Remove ${c.name} as a friend`} ask="You will no longer see each other’s private details or trips." yes="Remove" go={() => act(() => community.unfriend(c.id), 'Removed. They are not told.')} />{block(c.id, c.name)}</>} />)}</div>
        : <p className="empty">{looking && mine.length ? 'No friends match.' : 'No friends here yet. Find a neighbor by their unit below.'}</p>}
      <Find {...p} />
      {!!circle.asked.length && <><h2>You asked</h2><ul className="c-feed c-asks">{circle.asked.map(x => <li key={x.id}><Avatar who={{ ...x, kind: 'person', photo: '' }} /><b>{x.name}</b><div className="acts"><span className="small">Waiting for an answer</span><button className="link" aria-label={`Take back your request to ${x.name}`} onClick={() => act(() => community.withdraw(x.id), 'Taken back')}>Take it back</button></div></li>)}</ul></>}
    </>}
    <h2>Public profiles</h2>
    <p className="small c-under">These owners let any owner here see their card. Private owners are not listed.</p>
    {open.length ? <div className="c-members">{open.map(c => <MemberCard key={c.id} card={c} visits={club.visits} badge={here(c.id)} foot={may && <><Ask id={c.id} name={c.name} state={state(c.id)} act={act} />{block(c.id, c.name)}</>} />)}</div> : <p className="empty">{looking && others.length ? 'No public profiles match.' : 'Nobody has a public profile yet.'}</p>}
    {!!circle.blocked.length && <><h2>Blocked</h2><ul className="c-feed c-asks">{circle.blocked.map(x => <li key={x.id}><b>{x.name}</b><div className="acts"><button className="link" aria-label={`Unblock ${x.name}`} onClick={() => act(() => community.unblock(x.id), 'Unblocked')}>Unblock</button></div></li>)}</ul></>}
  </>;
}

function Ask({ id, name, state, act, done }: { id: string; name: string; state: FriendState; done?(): void } & Pick<ViewProps, 'act'>): ReactNode {
  const [busy, setBusy] = useState(false);
  if (state === 'friends' || state === 'asked') return <span className="c-done"><Icon name="tick" />{state === 'asked' ? 'Asked' : 'Friends'}</span>;
  return <button className="ghost" disabled={busy} onClick={async () => { setBusy(true); if (await act(() => community.ask(id), state === 'waiting' ? `You and ${name} are friends now.` : 'Asked. They will see your name.')) done?.(); setBusy(false); }}>{state === 'waiting' ? 'Accept' : 'Ask to be friends'}</button>;
}

function Find({ act, say, club }: ViewProps) {
  const [property, setProperty] = useState(club.homes[0]?.property ?? ''), [unit, setUnit] = useState(''), [busy, setBusy] = useState(false), [found, setFound] = useState<Found[]>();
  const look = async (e: FormEvent) => { e.preventDefault(); setBusy(true); try { setFound(await community.find(property, unit)); } catch (x) { say(errorText(x), true); } setBusy(false); };
  return <section className="c-panel c-find" aria-labelledby="find"><h3 id="find">Find a neighbor</h3>
    <p className="small">Choose the property and type the exact unit. You will see only their name, and only if they allow it. You have a few tries a day.{community.demo && ` In this demo, try unit 1204 at ${PROPERTIES.at(-1)!.name}.`}</p>
    <form onSubmit={look}><Properties name="find-property" value={property} set={v => { setProperty(v); setFound(undefined); }} /><label>Unit<input required maxLength={20} autoComplete="off" value={unit} onChange={e => { setUnit(e.target.value); setFound(undefined); }} /></label><button disabled={busy}>{busy ? 'Looking…' : 'Find'}</button></form>
    <div aria-live="polite">{found && (found.length ? found.map(x => <div className="line" key={x.id}><b>{x.name}</b><Ask {...x} act={act} done={() => setFound(l => l?.map(y => y.id === x.id ? { ...y, state: x.state === 'waiting' ? 'friends' : 'asked' } : y))} /></div>) : <p>Nobody found there. They may not be here yet, or may prefer not to be found.</p>)}</div>
  </section>;
}
