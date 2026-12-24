import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { caboDay, caboTime, dayName, type Message } from '@/phase2/lib/community';
import { errorText } from '@/lib/format';
import { today } from '@/lib/pricing';
import { community } from '@/phase2/store/community';
import { Sure } from '@/components/admin/shared';
import { Avatar, By, NeedsProfile, ReportForm, SeenAs, type ViewProps } from './parts';

const SEEN = 'community-seen', PAGE = 60;
const recall = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '{}'); } catch { return {}; } };
/** Kept outside the component, so it runs once when the choices open and not on every refresh. */
const reveal = (el: HTMLElement | null) => { el?.scrollIntoView({ block: 'nearest' }); };

export function Chat({ club, team, active, act, say, go, target }: ViewProps) {
  const [room, setRoom] = useState(club.rooms[0]?.id ?? ''), [list, setList] = useState<Message[]>(), [more, setMore] = useState(false), [below, setBelow] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [open, setOpen] = useState(''), [report, setReport] = useState(''), [seen, setSeen] = useState<Record<string, string>>({});
  const box = useRef<HTMLDivElement>(null), stick = useRef(true), kept = useRef(0), at = useRef(room), text = useRef<HTMLTextAreaElement>(null);
  const here = club.rooms.find(r => r.id === room), draft = drafts[room] ?? '', may = !!club.profile && !club.profile.held;
  useEffect(() => { setSeen(recall()); }, []);

  const mark = useCallback((id: string, last?: string) => { if (last) setSeen(s => { const n = { ...s, [id]: last }; try { localStorage.setItem(SEEN, JSON.stringify(n)); } catch {} return n; }); }, []);
  const load = useCallback(async (quiet = false) => {
    const id = at.current; if (!id) return;
    try {
      const l = await community.messages(id);
      if (at.current !== id || !l) return;
      const b = box.current; stick.current = !b || b.scrollHeight - b.scrollTop - b.clientHeight < 80;
      setList(old => {
        if (!old && l.length === PAGE) setMore(true);
        const next = l.length < PAGE ? l : [...(old ?? []).filter(m => m.at < l[0].at), ...l]; // keep earlier pages already open
        if (old && !stick.current && next.at(-1)?.id !== old.at(-1)?.id) setBelow(true);
        return next;
      });
      mark(id, l.at(-1)?.at);
    } catch (e) { if (!quiet) say(errorText(e), true); }
  }, [mark, say]);

  useEffect(() => {
    if (!active) return;
    load(); const t = setInterval(() => { if (!document.hidden) load(true); }, 15000);
    return () => clearInterval(t);
  }, [active, room, load]);
  useLayoutEffect(() => {
    const b = box.current; if (!b || !active) return;
    if (kept.current) { b.scrollTop += b.scrollHeight - kept.current; kept.current = 0; } else if (stick.current) b.scrollTop = b.scrollHeight;
  }, [list, active]);

  // Opened from Monitor: goes to the room and back through its pages until that message is in view.
  const [hit, setHit] = useState('');
  useEffect(() => {
    if (!target?.room) return; const id = target.room; at.current = id; setRoom(id); setOpen(''); setReport(''); setBelow(false); setList(undefined);
    (async () => {
      let l = await community.messages(id) ?? [], full = l.length === PAGE;
      for (let i = 0; full && i < 50 && !l.some(m => m.id === target.id); i++) { const older = await community.messages(id, l[0].at) ?? []; full = older.length === PAGE; l = [...older, ...l]; }
      if (at.current !== id) return;
      stick.current = false; setMore(full); setList(l); setHit(target.id);
      requestAnimationFrame(() => requestAnimationFrame(() => box.current?.querySelector('.c-hit')?.scrollIntoView({ block: 'center' })));
    })().catch(e => say(errorText(e), true));
  }, [target, say]);
  const pick = (id: string) => { if (id === room) return; at.current = id; stick.current = true; setRoom(id); setList(undefined); setMore(false); setBelow(false); setOpen(''); setReport(''); };
  const earlier = async () => {
    if (!list?.length) return; setBusy(true);
    try { const l = await community.messages(room, list[0].at) ?? []; if (at.current === room) { kept.current = box.current?.scrollHeight ?? 0; stick.current = false; setMore(l.length === PAGE); setList([...l, ...list]); } } catch (e) { say(errorText(e), true); }
    setBusy(false);
  };
  const send = async (e?: FormEvent) => {
    e?.preventDefault(); if (!draft.trim() || busy) return; setBusy(true); const id = room;
    try { await community.post(id, draft); setDrafts(d => ({ ...d, [id]: '' })); stick.current = true; const b = box.current; if (b) b.scrollTop = b.scrollHeight; await load(); } catch (x) { say(errorText(x), true); }
    setBusy(false); text.current?.focus();
  };
  const remove = async (m: Message) => { if (await act(() => community.removeMessage(m.id), 'Deleted')) { setList(l => l?.filter(x => x.id !== m.id)); setOpen(''); } };

  const now = today();
  return <div className="c-chat">
    <nav className="c-rooms" aria-label="Rooms">{club.rooms.map(r => { const fresh = r.id !== room && !!r.last && r.last > (seen[r.id] ?? ''); return <button key={r.id} aria-current={r.id === room} onClick={() => pick(r.id)}>{r.name}{fresh && <i className="c-fresh" role="img" aria-label="new messages" />}</button>; })}{team && <Rooms club={club} act={act} />}</nav>
    <section className="c-talkbox" aria-label={here?.name}>
      <header><h3>{here?.name ?? 'No rooms yet'}</h3><p className="small">{here?.about}</p></header>
      <div className="c-msgs" ref={box} tabIndex={0} aria-label="Messages" onScroll={e => { const b = e.currentTarget; if (below && b.scrollHeight - b.scrollTop - b.clientHeight < 40) setBelow(false); }}>
        {more && <button className="link early" disabled={busy} onClick={earlier}>Show earlier messages</button>}
        {!list ? <p className="c-wait" role="status">Loading…</p> : !list.length ? <p className="c-wait">Nothing here yet. A hello is a good start.</p> : list.map((m, i) => {
          const day = caboDay(m.at), prev = list[i - 1], fresh = !prev || caboDay(prev.at) !== day, run = !fresh && prev.who?.id === m.who?.id && prev.by === m.by && prev.me === m.me && (!!m.who?.id || m.me) && Date.parse(m.at) - Date.parse(prev.at) < 6e5;
          return <div key={m.id}>
            {fresh && <p className="c-day"><span>{dayName(day, now)}</span></p>}
            <div className={`c-msg ${m.mine ? 'c-mine' : ''} ${run ? 'c-run' : ''} ${hit === m.id ? 'c-hit' : ''}`}>
              {run ? <span className="gap" /> : <Avatar who={m.who} size={40} />}
              <div className="c-say">{!run && <p className="c-by"><By who={m.who} by={m.by} me={m.me} /><time dateTime={m.at}>{caboTime(m.at)}</time></p>}<p className="c-words">{m.body}</p>
                {open === m.id && (report === m.id ? <ReportForm what={{ message: m.id }} act={act} close={() => { setReport(''); setOpen(''); }} /> : <div className="acts c-pop" ref={reveal}>{(m.mine || team) && <Sure label="Delete" ask="Delete it for everyone?" yes="Delete" go={() => remove(m)} />}{!m.mine && <button className="link" onClick={() => setReport(m.id)}>Report to our team</button>}</div>)}
              </div>
              <button className="c-dots" aria-label={`Options for this message from ${m.me ? 'you' : m.by || m.who?.name || 'a member'}`} aria-expanded={open === m.id} onClick={() => { setReport(''); setOpen(open === m.id ? '' : m.id); }}><span aria-hidden="true">⋯</span></button>
            </div>
          </div>;
        })}
      </div>
      {below && <button className="c-newer" onClick={() => { const b = box.current; b?.scrollTo({ top: b.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); setBelow(false); }}>New messages</button>}
      {may ? <form className="c-write" onSubmit={send}><label><span className="vh">Message</span><textarea ref={text} rows={1} maxLength={2000} placeholder={`Write to ${here?.name ?? 'members'}`} value={draft} onChange={e => setDrafts(d => ({ ...d, [room]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }} /></label><button disabled={busy || !draft.trim() || !here}>Send</button>{draft.length > 1800 && <span className="small">{2000 - draft.length} characters left</span>}</form>
        : <NeedsProfile club={club} go={go} to="write here" />}
      <p className="small c-watched"><SeenAs club={club} />Our team can see what is posted here and may remove it.</p>
    </section>
  </div>;
}

function Rooms({ club, act }: Pick<ViewProps, 'club' | 'act'>) {
  return <details className="c-manage"><summary>Manage rooms</summary>
    {club.rooms.map(r => <div className="line" key={r.id}><span>{r.name}</span><Sure label="Remove" say={`Remove ${r.name}`} ask="Its messages go too." yes="Remove" go={() => act(() => community.removeRoom(r.id), 'Room removed')} /></div>)}
    <form onSubmit={async e => { e.preventDefault(); const f = e.currentTarget, d = new FormData(f); if (await act(() => community.addRoom(String(d.get('name')), String(d.get('about'))), 'Room added')) f.reset(); }}><label>New room<input name="name" required maxLength={40} pattern=".*\S.*" /></label><label>What it is for<input name="about" maxLength={160} /></label><button className="ghost">Add room</button></form>
  </details>;
}
