import { useCallback, useEffect, useRef, useState } from 'react';
import './community.css';
import { firstOf, hereNow, type Club, type Who } from '@/phase2/lib/community';
import { errorText } from '@/lib/format';
import { today } from '@/lib/pricing';
import { community } from '@/phase2/store/community';
import type { HomeRow, Me } from '@/lib/types';
import { Chat } from './Chat';
import { Events } from './Events';
import { Friends } from './Friends';
import { Locals } from './Locals';
import { People } from './People';
import { MyProfile, Setup } from './Profile';
import { Monitor } from './Monitor';
import { Avatar, Icon, type Target, type View, type ViewProps } from './parts';

/** The owners' private circle. See phase2/community/plan.md. The database decides what each person receives. */
export function Community({ homes, me, say, view, show }: { view: View; show(v: View): void; homes: HomeRow[]; me: Me; say(message: string, bad?: boolean): void }) {
  const [club, setClub] = useState<Club | null>(), [problem, setProblem] = useState(''), [skip, setSkip] = useState<boolean>(), [seen, setSeen] = useState<View[]>([]), [target, setTarget] = useState<Target>(), turn = useRef(0);
  const load = useCallback(async () => { const mine = ++turn.current, c = await community.load(); if (mine === turn.current) setClub(c); }, []);
  const start = useCallback(() => { setProblem(''); load().catch(e => setProblem(errorText(e))); }, [load]);
  useEffect(() => {
    start(); const again = () => { if (!document.hidden) load().catch(() => {}); }, t = setInterval(again, 60000);
    document.addEventListener('visibilitychange', again);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', again); };
  }, [start, load]);
  const act = useCallback<ViewProps['act']>(async (f, done) => { try { await f(); await load(); if (done) say(done); return true; } catch (e) { say(errorText(e), true); return false; } }, [load, say]);
  const go = useCallback((v: View, t?: Target) => { setTarget(t); show(v); }, [show]);
  useEffect(() => { setSeen(l => l.includes(view) ? l : [...l, view]); }, [view]);
  const opened = [...seen, view];

  if (problem) return <div className="cm"><p className="err" role="alert">{problem}</p><button onClick={start}>Try again</button></div>;
  if (club === undefined) return <div className="cm"><div className="skel" role="status"><span className="vh">Loading</span><i /><i /><i /></div></div>;
  if (club === null) return <div className="cm"><h2>For owners here</h2><p className="lead">This part is only for people who own a home here. If you think that is a mistake, please contact our team.</p></div>;

  const sample = community.demo && <p className="c-sample">A demo. Everyone here is made up.</p>;
  // A co-owner whose partner is here already is offered that profile first. Everyone else goes straight in, and is asked for a profile when they need one.
  if (!club.profile && (!(skip ?? !club.offers.length) || view === 'My profile')) return <div className="cm"><Setup club={club} act={act} say={say} team={me.team} skip={() => { setSkip(true); go('Who’s here'); }} done={() => go('Who’s here')} />{sample}</div>;

  const views: View[] = ['Who’s here', 'Friends', 'Chat', 'Events', 'Local help', 'My profile', ...me.team ? ['Monitor' as const] : []], props = { club, act, say, go, target, team: me.team }, now = today();
  const here = club.visits.flatMap(v => v.who && v.shared && hereNow(v, now) && !(club.profile && v.profile === club.profile.id) ? [v.who] : []).filter((w, i, l) => !w.id || l.findIndex(x => x.id === w.id) === i), waiting = club.circle.waiting.length;
  return <div className={view === 'Who’s here' ? 'cm' : 'cm c-inner'}>
    <Hello name={club.profile ? firstOf(club.profile) : undefined} here={here} />
    <nav className="c-views" aria-label="Community">{views.map(v => <button key={v} aria-current={v === view} onClick={() => go(v)}>{v}{v === 'Friends' && !!waiting && <span className="count" aria-label={`${waiting} asking to be friends`}>{waiting}</span>}{v === 'Monitor' && !!club.reports && <span className="count" aria-label={`${club.reports} reported`}>{club.reports}</span>}</button>)}</nav>
    {/* Opened views stay in place while hidden, so half-written text is kept. */}
    {views.filter(v => opened.includes(v)).map(v => <section key={v} className="c-cv" hidden={v !== view} aria-label={v}>
      {v === 'Who’s here' ? <People {...props} active={v === view} homes={homes} /> : v === 'Friends' ? <Friends {...props} active={v === view} /> : v === 'Chat' ? <Chat {...props} active={v === view} /> : v === 'Events' ? <Events {...props} active={v === view} /> : v === 'Local help' ? <Locals {...props} active={v === view} /> : v === 'Monitor' ? <Monitor {...props} active={v === view} /> : club.profile && <MyProfile key={club.profile.id} {...props} active={v === view} />}
    </section>)}
    {sample}
  </div>;
}

/** The hour in Cabo, shown as a sun over the water from 6 to 7, and a moon after. */
function Hello({ name, here }: { name?: string; here: Who[] }) {
  const [hour, setHour] = useState(() => cabo());
  useEffect(() => { const t = setInterval(() => setHour(cabo()), 60000); return () => clearInterval(t); }, []);
  const sun = hour >= 6 && hour < 19, k = sun ? (hour - 6) / 13 : ((hour + 5) % 24) / 11, a = Math.PI * (1 - k), names = here.map(p => p.name);
  return <header className="c-hello">
    <div><h2>{hour < 5 || hour >= 18 ? 'Good evening' : hour < 12 ? 'Good morning' : 'Good afternoon'}{name && `, ${name}`}</h2>
      <p className="lead">{names.length ? `${names.slice(0, 2).join(names.length === 2 ? ', and ' : ', ')}${names.length > 2 ? ` and ${names.length - 2 === 1 ? 'one other' : `${names.length - 2} others`}` : ''} ${names.length === 1 && here[0].kind === 'person' ? 'is' : 'are'} in Cabo now.` : 'It is quiet in Cabo just now.'}</p>
      {!!here.length && <span className="c-faces">{here.slice(0, 5).map((p, i) => <Avatar key={p.id ?? i} who={p} size={40} />)}</span>}
      <p className="small c-priv"><Icon name="lock" />Private to owners here. Guests never see it.</p></div>
    <svg className="c-sky" viewBox="0 0 240 120" aria-hidden="true"><path className="c-arc" d="M20 100a100 88 0 0 1 200 0" /><circle className={sun ? 'c-sun' : 'c-moon'} cx={120 + 100 * Math.cos(a)} cy={100 - 88 * Math.sin(a)} r="11" /><path className="c-sea" d="M0 100h240M30 108h70M130 108h84M66 115h96" /></svg>
  </header>;
}
const cabo = () => { const d = new Date(Date.now() - 7 * 36e5); return d.getUTCHours() + d.getUTCMinutes() / 60; };
