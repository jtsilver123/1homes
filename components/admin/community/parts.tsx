import { useEffect, useRef, useState, type ReactNode } from 'react';
import { REACH, beside, firstOf, hrefOf, initials, words, type Card, type Club, type Visit, type Who } from '@/lib/community';
import { fmt } from '@/lib/format';
import { PROPERTIES, propertyOf } from '@/lib/properties';
import { community } from '@/lib/store/community';

export interface ViewProps {
  club: Club; team: boolean; active: boolean;
  /** Runs a change, reloads, and reports the result. */
  act(f: () => Promise<unknown>, done?: string): Promise<boolean>;
  say(message: string, bad?: boolean): void;
  go(view: View, target?: Target): void;
  target?: Target;
}
/** A post opened from Monitor. */
export interface Target { id: string; room: string | null }
export const VIEWS = ['Who’s here', 'Friends', 'Chat', 'Events', 'My profile', 'Monitor'] as const;
export type View = typeof VIEWS[number];

const TONES = ['var(--sea)', 'var(--clay)', 'var(--mute)', 'color-mix(in srgb, var(--sea) 55%, var(--clay))', 'color-mix(in srgb, var(--sea) 65%, var(--ink))', 'color-mix(in srgb, var(--clay) 65%, var(--ink))'];
const tone = (id: string) => TONES[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];
/** A photo, or one initial per person. The name is always written beside it, so it stays silent for screen readers. */
export function Avatar({ who, size = 44 }: { who: Pick<Who, 'id' | 'name' | 'kind' | 'photo'> | null; size?: number }) {
  const s = { '--av': size + 'px', '--tone': who ? tone(who.id ?? who.name) : 'var(--mute)' } as React.CSSProperties;
  if (who?.photo) return <span className="c-av" style={s} aria-hidden="true"><img src={who.photo} alt="" /></span>;
  const l = who ? initials(who) : ['·'];
  return <span className={l.length > 1 ? 'c-av c-duo' : 'c-av'} style={s} aria-hidden="true">{l.map((x, i) => <i key={i}>{x}</i>)}</span>;
}

/** "Alex", with a quiet "of Ana & Alex" beside it. One person is only their name. */
export const By = ({ who, by, me }: { who: Pick<Who, 'name' | 'kind'> | null; by: string; me?: boolean }) => <><b>{me ? 'You' : by || who?.name || 'A member'}</b>{!me && by && who && by !== who.name && <span className="c-of"> {beside(who)}</span>}</>;

const PATHS = { friends: 'M6 8a2.4 2.4 0 1 0 0-4.8A2.4 2.4 0 0 0 6 8zM1.5 13.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4M10.6 3.4a2.4 2.4 0 0 1 0 4.4M12 9.9c1.6.5 2.5 1.8 2.5 3.6', lock: 'M5 9V6.5a3 3 0 0 1 6 0V9M4 9h8v5.5H4z', eye: 'M1.5 8.5S4 4 8 4s6.5 4.5 6.5 4.5S12 13 8 13 1.5 8.5 1.5 8.5zM8 10.4a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8z', tick: 'M3.5 8.5l3 3 6-7' };
export const Icon = ({ name }: { name: keyof typeof PATHS }) => <svg className="c-ic" viewBox="0 0 16 16" aria-hidden="true"><path d={PATHS[name]} /></svg>;

const AUDIENCE = { me: ['lock', 'Only me'], nobody: ['lock', 'Nobody'], friends: ['friends', 'Friends'], owners: ['eye', 'Any owner'] } as const;
/** Who sees one thing: plain choices, with the answer always in words. */
export function Seen<T extends keyof typeof AUDIENCE>({ to, options, set, what }: { to: T; options: readonly T[]; set(to: T): void; what: string }) {
  return <span className="c-seen" role="group" aria-label={`Who sees ${what}`}>{options.map(o => <button key={o} type="button" className={o === 'me' || o === 'nobody' ? '' : 'c-out'} aria-pressed={o === to} onClick={() => o === to || set(o)}><Icon name={AUDIENCE[o][0]} />{AUDIENCE[o][1]}</button>)}</span>;
}
/** One property, always answered. */
export const Properties = ({ name, value, set, legend = 'Property', hint, long }: { long?: boolean; name: string; value: string; set(id: string): void; legend?: string; hint?: string }) => <fieldset className="c-choice"><legend>{legend}</legend>{PROPERTIES.map(p => <label key={p.id} className={p.id === value ? 'on' : ''}><input type="radio" name={name} required checked={p.id === value} onChange={() => set(p.id)} />{long ? p.full : p.name}</label>)}{hint && <span className="small">{hint}</span>}</fieldset>;

/** `visits`: this person's own list. Only shared dates are shown. */
export function MemberCard({ card: c, visits = [], badge, foot }: { card: Card; visits?: Visit[]; badge?: ReactNode; foot?: ReactNode }) {
  const lines: [string, string][] = [['In Cabo', visits.filter(v => v.shared && v.profile === c.id).map(v => `${fmt(v.arrive)} to ${fmt(v.leave)}`).join('\n')], ['Home', c.homes.join(', ')], ['Speaks', c.languages], ['Owner since', c.since ? String(c.since) : ''], ['Contact', c.contact]];
  return <article className="c-mc">
    <header><Avatar who={c} size={64} /><div><h3>{c.name || 'Your name'}</h3>{c.units.map((u, i) => <p key={i} className="c-at">{propertyOf(u.property)?.name}{u.unit && `, unit ${u.unit}`}</p>)}<p className="small">{[c.team && 'Superadmin', c.place].filter(Boolean).join(', ') || (c.kind === 'couple' ? 'Owners' : 'Owner')}</p></div></header>
    {badge}
    {c.about && <p className="c-ab-t">{c.about}</p>}
    {c.interests && <ul className="c-chips">{words(c.interests).map((w, i) => <li key={i}>{w}</li>)}</ul>}
    {(lines.some(l => l[1]) || c.rents) && <dl>{lines.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}{c.rents && <div><dt>Rents</dt><dd>Yes, when they are away</dd></div>}</dl>}
    {c.links.length > 0 && <ul className="c-reach" aria-label="Ways to reach them">{c.links.map(l => { const to = hrefOf(l); return to && <li key={l.kind}><a href={to} title={l.value} {...to.startsWith('https') && { target: '_blank', rel: 'noopener noreferrer nofollow' }}>{REACH[l.kind].name}</a></li>; })}</ul>}
    {foot && <div className="acts c-minor c-mc-foot">{foot}</div>}
  </article>;
}

/** Tells Superadmins about a post. */
export function ReportForm({ what, close, act }: { what: { message: string } | { event: string }; close(): void } & Pick<ViewProps, 'act'>) {
  const [why, setWhy] = useState(''), [busy, setBusy] = useState(false), form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.scrollIntoView({ block: 'nearest' }); }, []);
  return <form ref={form} className="c-report" onSubmit={async e => { e.preventDefault(); setBusy(true); if (await act(() => community.report(what, why), 'Sent. Only Superadmins can see it.')) close(); else setBusy(false); }}>
    <label>What is wrong? You can leave this blank.<textarea rows={2} maxLength={300} value={why} onChange={e => setWhy(e.target.value)} autoFocus /></label>
    <div className="acts"><button disabled={busy}>{busy ? 'Sending…' : 'Send to Superadmins'}</button><button type="button" className="ghost" onClick={close}>Cancel</button></div>
  </form>;
}

/** Shown where a profile is needed. */
export function NeedsProfile({ club, go, to }: Pick<ViewProps, 'club' | 'go'> & { to: string }) {
  if (club.profile?.held) return <p className="c-nudge">A Superadmin has paused your profile. Please contact them.</p>;
  if (club.profile) return null;
  return <p className="c-nudge"><span>Add your profile to {to}, so people know who you are. It can be private.</span><button className="ghost" onClick={() => go('My profile')}>Add my profile</button></p>;
}
/** Said before anyone private writes, hosts or answers. */
export const SeenAs = ({ club }: Pick<ViewProps, 'club'>) => club.profile && !club.profile.open && <>Your profile is private, so owners who are not your friends see only “{firstOf(club.profile)}”. </>;
