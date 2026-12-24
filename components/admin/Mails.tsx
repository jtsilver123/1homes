import { useEffect, useState } from 'react';
import { errorText } from '@/lib/format';
import { AUTO, auto, autoSubject } from '@/lib/messages';
import { add, today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { AutoMail } from '@/lib/types';
import { More, type ViewProps } from './shared';

const KINDS: [AutoMail['kind'], string, string][] = [['arrival', 'Before they arrive', 'Goes a week before, when their page opens'], ['leaving', 'Before they leave', 'Goes the day before']];

/** Two emails that go by themselves, in the owner's words. */
export function Mails({ home, say }: Pick<ViewProps, 'home' | 'say'>) {
  const [saved, setSaved] = useState<AutoMail[]>(), [problem, setProblem] = useState('');
  const load = () => store.mails(home.id).then(setSaved, e => setProblem(errorText(e)));
  useEffect(() => { load(); }, [home.id]);
  const on = saved?.filter(m => m.live).length ?? 0;
  return <More id="mails" title="Emails that send themselves" hint={!saved ? '' : on === 2 ? 'Both are on' : on ? 'One is on' : 'Off. Turn them on once you like the words'}>
    <p>Read each one and change what you like. Then we send it for you, to guests who booked direct. Airbnb and Vrbo guests hear from those sites.</p>
    {problem ? <p className="err" role="alert">{problem}</p> : saved && KINDS.map(([kind, title, when]) => <One key={kind + home.id} {...{ kind, title, when, home, say, load }} was={saved.find(m => m.kind === kind)} />)}
  </More>;
}

function One({ kind, title, when, was, home, say, load }: { kind: AutoMail['kind']; title: string; when: string; was?: AutoMail; load(): Promise<void> } & Pick<ViewProps, 'home' | 'say'>) {
  const [body, setBody] = useState(was?.body ?? AUTO[kind]), [busy, setBusy] = useState(false), live = !!was?.live, h = homeOf(home.data), t = today();
  const save = async (on: boolean) => {
    setBusy(true);
    try { await store.saveMail(home.id, { kind, body: body.trim(), live: on }); await load(); say(on ? live ? 'Saved' : 'On. We send it for you from now on.' : 'Off. Nothing is sent.'); } catch (e) { say(errorText(e), true); }
    setBusy(false);
  };
  return <section className="mail"><h3>{title}</h3><p className="small">{when}. {live ? <b>It is on.</b> : 'It is off.'}</p>
    <label>Your words<span className="hint">Never put a door code here. It stays on their private page.</span><textarea rows={6} maxLength={3000} value={body} onChange={e => setBody(e.target.value)} /></label>
    <details><summary>See the whole email</summary><p className="small"><b>{autoSubject(kind, h.name)}</b></p><p className="small" style={{ whiteSpace: 'pre-wrap' }}>{auto(kind, { name: 'Sam', checkin: add(t, 7), checkout: kind === 'leaving' ? add(t, 1) : add(t, 14) }, h.name, body, '(the link to their private page)', h.arrival)}</p></details>
    <div className="acts">{live ? <><button disabled={busy || body.trim() === was!.body || !body.trim()} onClick={() => save(true)}>{busy ? 'Saving…' : 'Save'}</button><button className="ghost" disabled={busy} onClick={() => save(false)}>Turn it off</button></> : <button disabled={busy || !body.trim()} onClick={() => save(true)}>{busy ? 'Saving…' : 'I like it. Turn it on'}</button>}</div>
  </section>;
}
