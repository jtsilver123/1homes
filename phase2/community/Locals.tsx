import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { WORK, hrefOf, reachOf, type LocalHelp, type Work } from '@/phase2/lib/community';
import { errorText } from '@/lib/format';
import { community } from '@/phase2/store/community';
import { Sure } from '@/components/admin/shared';
import { Avatar, By, Icon, NeedsProfile, ReportForm, SeenAs, type ViewProps } from './parts';

const KINDS = Object.keys(WORK) as Work[];

/** People owners here use and recommend. We only keep the list. */
export function Locals(p: ViewProps) {
  const { club, go, active, act, say } = p, [list, setList] = useState<LocalHelp[]>(), [failed, setFailed] = useState(false), [kind, setKind] = useState<Work | ''>(''), [adding, setAdding] = useState(false), may = !!club.profile && !club.profile.held;
  const load = useCallback(async () => { setList(await community.locals() ?? []); setFailed(false); }, []);
  // Reads again whenever the community does, so it keeps up with other owners.
  useEffect(() => { if (active) load().catch(e => { setFailed(true); say(errorText(e), true); }); }, [active, club, load, say]);
  const change: ViewProps['act'] = (f, done) => act(async () => { await f(); await load(); }, done);
  if (!list) return failed ? <p className="c-wait">The list did not load. <button className="link" onClick={() => load().catch(e => say(errorText(e), true))}>Try again</button></p> : <p className="c-wait" role="status">Loading…</p>;
  const here = KINDS.filter(k => list.some(l => l.work === k)), filter = list.length > 5 && here.length > 1, on = filter && kind && here.includes(kind) ? kind : '', shown = KINDS.flatMap(k => on && k !== on ? [] : list.filter(l => l.work === k));
  return <>
    <div className="mh"><h2>Local help</h2>{may && !adding && list.length > 0 && <button className="ghost" onClick={() => setAdding(true)}>Add someone</button>}</div>
    <p className="small lead">People other owners use and recommend. We do not check, hire or pay them, so please ask your own questions first.</p>
    {!may && <NeedsProfile club={club} go={go} to="add someone you trust" />}
    {adding && <Edit act={change} club={club} close={() => setAdding(false)} />}
    {filter && <label className="c-kind">Show<select value={on} onChange={e => setKind(e.target.value as Work | '')}><option value="">Everyone</option>{here.map(k => <option key={k} value={k}>{WORK[k]}</option>)}</select></label>}
    {list.length ? <div className="c-locals">{shown.map(l => <Local key={l.id} l={l} may={may} {...p} act={change} />)}</div>
      : !adding && <div className="empty"><p>Nobody is on the list yet. Do you have a cleaner, a driver or a chef you trust?</p>{may && <div className="acts"><button onClick={() => setAdding(true)}>Add the first one</button></div>}</div>}
  </>;
}

function Local({ l, may, team, act, club }: ViewProps & { l: LocalHelp; may: boolean }) {
  const [mode, setMode] = useState<'' | 'edit' | 'report'>(''), [busy, setBusy] = useState(false), call = hrefOf({ kind: 'phone', value: l.phone }), site = hrefOf({ kind: 'website', value: l.site }), others = l.uses - +l.used;
  if (mode === 'edit') return <Edit l={l} act={act} club={club} close={() => setMode('')} />;
  const use = async () => { setBusy(true); await act(() => community.useLocal(l.id, !l.used), l.used ? undefined : 'Thank you. That helps other owners choose.'); setBusy(false); };
  return <article className="c-mc c-local">
    <header><div><p className="c-at">{WORK[l.work]}</p><h3>{l.name}</h3></div></header>
    {l.words && <p className="c-words">{l.words}</p>}
    <div className="c-host"><Avatar who={l.who} size={32} /><span>{l.mine ? 'You recommend them' : <>Recommended by <By who={l.who ?? { name: 'an owner', kind: 'person' }} by={l.by} /></>}{others > 0 && <span className="small c-also">{others === 1 ? '1 other owner uses them too' : `${others} other owners use them too`}</span>}</span></div>
    {(call || site) && <ul className="c-reach" aria-label={`Ways to reach ${l.name}`}>{call && <li><a href={call} aria-label={`Call ${l.name}, ${l.phone}`}>Call {l.phone}</a></li>}{site && <li><a href={site} title={l.site} target="_blank" rel="noopener noreferrer nofollow">Website</a></li>}</ul>}
    {mode === 'report' ? <ReportForm what={{ local: l.id }} act={act} close={() => setMode('')} /> : <div className="acts c-minor c-mc-foot">
      {!l.mine && may && (l.used ? <><span className="c-done"><Icon name="tick" />You use them too</span><button className="link" disabled={busy} aria-label={`I no longer use ${l.name}`} onClick={use}>Undo</button></> : <button className="ghost" disabled={busy} aria-label={`I use ${l.name} too`} onClick={use}>I use them too</button>)}
      {l.mine && may && <button className="link" aria-label={`Change ${l.name}`} onClick={() => setMode('edit')}>Change</button>}
      {(l.mine || team) && <Sure label="Remove" say={`Remove ${l.name}`} ask="Take them off the list for everyone?" yes="Remove" go={() => act(() => community.removeLocal(l.id), `${l.name} is off the list`)} />}
      {!l.mine && <button className="link" aria-label={`Report ${l.name}`} onClick={() => setMode('report')}>Report</button>}
    </div>}
  </article>;
}

function Edit({ l, act, club, close }: { l?: LocalHelp; close(): void } & Pick<ViewProps, 'act' | 'club'>) {
  const [busy, setBusy] = useState(false), [wrong, setWrong] = useState('');
  const save = async (x: FormEvent<HTMLFormElement>) => {
    x.preventDefault(); const d = new FormData(x.currentTarget), g = (k: string) => String(d.get(k) ?? '').trim(), phone = g('phone'), site = g('site');
    const bad = !phone && !site ? 'Please add a phone number or a website, so others can reach them.' : phone && !reachOf('phone', phone) ? 'That phone number does not look right. Add the country code, such as +52.' : site && !reachOf('website', site) ? 'That website does not look right. It should look like name.com.' : '';
    setWrong(bad); if (bad) return;
    setBusy(true); if (await act(() => community.saveLocal(l?.id ?? null, { work: g('work') as Work, name: g('name'), phone: reachOf('phone', phone), site: reachOf('website', site), words: g('words') }), l ? 'Saved' : 'Added. Any owner here can see them now.')) close(); else setBusy(false);
  };
  return <form className="c-panel c-ev-edit" onSubmit={save}><h3>{l ? `Change ${l.name}` : 'Add someone you trust'}</h3>
    <div className="c-pair"><label>Their name or company<input name="name" required maxLength={80} pattern=".*\S.*" defaultValue={l?.name} autoFocus /></label>
      <label>What they do<select name="work" required defaultValue={l?.work ?? ''}><option value="" disabled>Choose one</option>{KINDS.map(k => <option key={k} value={k}>{WORK[k]}</option>)}</select></label></div>
    <div className="c-pair"><label>Phone<input name="phone" type="tel" maxLength={30} defaultValue={l?.phone} /></label><label>Website, if they have one<input name="site" inputMode="url" autoCapitalize="none" maxLength={200} defaultValue={l?.site} /></label></div>
    <label>Why you like them<textarea name="words" rows={3} maxLength={300} defaultValue={l?.words} /></label>
    {wrong && <p className="err" role="alert">{wrong}</p>}
    <p className="small"><Icon name="eye" /><SeenAs club={club} />Any owner here can see this. Guests do not. Please check they are happy for you to share their number.</p>
    <div className="acts"><button disabled={busy}>{busy ? 'Saving…' : l ? 'Save' : 'Add to the list'}</button><button type="button" className="ghost" onClick={close}>Close</button></div>
  </form>;
}
