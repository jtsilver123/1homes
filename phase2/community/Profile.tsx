import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { NEW, REACH, cardOf, reachOf, firstOf, titleOf, type Fact, type LinkKind, type Partner, type ProfileInput } from '@/phase2/lib/community';
import { errorText } from '@/lib/format';
import { today } from '@/lib/pricing';
import { firstNames, fullNames } from '@/phase2/lib/joining';
import { community } from '@/phase2/store/community';
import { joining } from '@/phase2/store/joining';
import { Sure } from '@/components/admin/shared';
import { Avatar, Icon, MemberCard, Properties, Seen, type ViewProps } from './parts';

const STEPS = ['Who you are', 'Who can see you', 'A little about you', 'Your home'];
const input = (c: ViewProps['club']): ProfileInput => {
  const units = c.homes.filter(h => h.own).map(h => ({ home: h.id, property: h.property, unit: h.unit }));
  if (!c.profile) return { ...NEW, units };
  const { id: _, held: __, partner: ___, ...p } = c.profile; // these three are not the person's to send
  return { ...p, units };
};
/** A partner's other home shows on the shared card too, though only they can change it. */
const shown = (p: ProfileInput, c: ViewProps['club']) => ({ ...p, units: [...p.units, ...c.homes.filter(h => !h.own).map(h => ({ home: h.id, property: h.property, unit: h.unit }))] });

/** As the database stores it, so a saved form does not look changed. */
const tidy = (p: ProfileInput): ProfileInput => ({ ...p, name: p.name.trim(), first: p.kind === 'couple' ? p.first.trim() : '', place: p.place.trim(), about: p.about.trim(), interests: p.interests.trim(), languages: p.languages.trim(), contact: p.contact.trim(), units: p.units.map(u => ({ ...u, unit: u.unit.trim() })) });

/** First visit: four short steps beside the card others will see. */
export function Setup({ club, act, say, team, skip, done }: Pick<ViewProps, 'club' | 'act' | 'say' | 'team'> & { skip(): void; /** Saved, so show them who is here. */ done(): void }) {
  const [own, setOwn] = useState(false), offer = own ? undefined : club.offers[0], [first, setFirst] = useState('');
  const [step, setStep] = useState(0), [p, setP] = useState<ProfileInput>(() => input(club)), [busy, setBusy] = useState(false), top = useRef<HTMLHeadingElement>(null);
  const move = (n: number) => { setStep(n); requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: 'nearest' }); }); };
  // What they told us when they applied, so nobody types it twice.
  useEffect(() => { joining.load().then(x => { const a = x?.application; if (a?.name) setP(p => p.name ? p : { ...p, kind: a.partner ? 'couple' : 'person', name: fullNames(a), first: a.partner ? firstNames({ name: a.name, partner: '' }) : '' }); }, () => {}); }, []);
  const save = async () => { setBusy(true); if (await act(() => community.saveProfile(p), p.open ? 'Welcome. Any owner here can see your profile.' : 'Welcome. Only friends can see your profile.')) { done(); scrollTo(0, 0); } else setBusy(false); };
  if (offer) return <div className="c-setup"><div className="c-setup-top"><h2>{offer.name} are already here</h2><p className="lead">You both own the same home, so you can share one profile. You each keep your own sign-in, and people see which of you is writing.</p></div>
    <form className="c-panel c-offer-in" onSubmit={async e => { e.preventDefault(); setBusy(true); if (!await act(() => community.join(offer.id, first), 'Welcome. This profile is yours too now.')) setBusy(false); }}>
      <label>Your first name<input required maxLength={40} pattern=".*\S.*" autoComplete="given-name" value={first} onChange={e => setFirst(e.target.value)} /></label>
      <p className="small">You will share one card, one list of friends, your dates in Cabo and your answers to events. Either of you can change them.</p>
      <TeamSees />
      <div className="acts"><button disabled={busy}>{busy ? 'Joining…' : 'Share this profile'}</button><button type="button" className="link" onClick={() => setOwn(true)}>Use my own profile</button></div>
    </form></div>;
  return <div className="c-setup">
    <div className="c-setup-top"><h2>A quiet place for owners</h2><p className="lead">Know your neighbors, and when friends are in town. Only people who own a home here can read any of it. Guests never can. Please keep your guests’ details out of it too.</p></div>
    <div className="c-two-up">
      <form className="c-panel" onSubmit={(e: FormEvent) => { e.preventDefault(); if (step < 3) move(step + 1); else save(); }}>
        <p className="small">Step {step + 1} of 4</p><div className="c-steps" aria-hidden="true">{STEPS.map((s, i) => <i key={s} className={i <= step ? 'on' : ''} />)}</div>
        <h3 ref={top} tabIndex={-1}>{STEPS[step]}</h3>
        <div className="c-fields" key={step}>{step === 0 ? <Names p={p} setP={setP} say={say} homes={club.homes} /> : step === 1 ? <Who p={p} setP={setP} /> : step === 2 ? <About p={p} setP={setP} /> : <Private p={p} setP={setP} homes={club.homes} />}</div>
        <div className="acts c-foot">
          <button disabled={busy}>{step < 3 ? 'Next' : busy ? 'Saving…' : 'Save my profile'}</button>
          {(step === 1 || step === 2) && <button type="button" className="ghost" disabled={busy} onClick={save}>Save, and add the rest later</button>}
          {step > 0 && <button type="button" className="link" onClick={() => move(step - 1)}>Back</button>}
          {step === 0 && <button type="button" className="link" onClick={skip}>Look around first</button>}
        </div>
      </form>
      <Preview card={cardOf(shown(p, club), club.homes, team, !p.open)} open={p.open} note="Nothing is shared until the last step." />
    </div>
  </div>;
}

export function MyProfile({ club, act, say, team }: ViewProps) {
  const me = club.profile!, saved = input(club), [p, setP] = useState(saved), [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  const store = async (x: ProfileInput, done: string) => { const n = tidy(x); setBusy(true); const ok = await act(() => community.saveProfile(n), done); if (ok) setP(n); setBusy(false); return ok; };
  return <>
    <div className="c-two-up">
      <form className="c-panel" onSubmit={e => { e.preventDefault(); store(p, 'Saved'); }}>
        {me.held && <div className="c-who-sees"><Icon name="lock" /><span><b>Paused by our team</b><span className="small">Nobody sees your profile. Please contact us.</span></span></div>}
        <h3>{STEPS[0]}</h3><div className="c-fields"><Names p={p} setP={setP} say={say} partner={me.partner} homes={club.homes} /></div>
        <h3>{STEPS[1]}</h3><div className="c-fields"><Who p={p} setP={setP} /></div>
        <h3>{STEPS[2]}</h3><div className="c-fields"><About p={p} setP={setP} /></div>
        <h3>{STEPS[3]}</h3><div className="c-fields"><Private p={p} setP={setP} homes={club.homes} /></div>
        <div className={dirty ? 'savebar on' : 'savebar'}><button disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save'}</button>{dirty ? <button type="button" className="link" onClick={() => setP(saved)}>Undo changes</button> : <span className="small">All saved</span>}</div>
      </form>
      <Preview card={cardOf({ ...shown(p, club), id: me.id, partner: me.partner }, club.homes, team, !p.open)} open={p.open} visits={club.visits.filter(v => !p.open || v.to === 'owners')} note={p.open && p.unit_to === 'friends' ? 'Friends also see your unit number, and trips you share with them.' : 'Trips you share appear here too.'} />
    </div>
    <section className="c-panel c-quiet"><h3>Sign-ins and leaving</h3>
      {p.kind === 'couple' && !me.partner && <p>Your partner can share this profile with their own email. Once they are an owner of the same home, it is the first thing they are offered here.</p>}
      {me.partner && <div className="line"><span>{me.partner.first || 'Your partner'} shares this profile with you.</span><Sure label="Remove my partner" ask="They can make their own. What they posted stays here." yes="Remove" go={() => act(() => community.leave(true), 'Removed')} /></div>}
      <div className="line"><span>{me.partner ? 'Leaving keeps the profile, and what you both posted, for your partner.' : 'Deleting removes your profile, friends, dates, messages and events for everyone.'}</span><Sure label={me.partner ? 'Leave this profile' : 'Delete my profile'} ask={me.partner ? 'You can make your own afterwards.' : 'This cannot be undone.'} yes={me.partner ? 'Leave' : 'Delete it'} go={() => act(() => community.leave(), me.partner ? 'You have left the profile.' : 'Deleted.')} /></div>
    </section>
  </>;
}

const Preview = ({ card, note, visits, open }: { open: boolean; visits?: ViewProps['club']['visits']; card: Parameters<typeof MemberCard>[0]['card']; note: string }) => <aside className="c-preview" aria-label="Preview"><p className="c-eyebrow"><Icon name={open ? 'eye' : 'friends'} />What {open ? 'any owner' : 'a friend'} sees</p><MemberCard card={card} visits={visits} /><p className="small">{note}</p></aside>;

const TeamSees = () => <p className="c-open"><b>What our team sees</b><span>We can read and remove what is posted here. If we remove something, we keep a copy for 90 days. We always see your name, home and unit number. We do not see your friends, trips you have not shared with every owner, or anything marked “Only me”. We see a private profile only if we are your friends.</span></p>;

interface Part { p: ProfileInput; setP(f: (p: ProfileInput) => ProfileInput): void }

function Names({ p, setP, say, partner, homes }: Part & Pick<ViewProps, 'say'> & { partner?: Partner | null; homes: ViewProps['club']['homes'] }) {
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => { if (!f) return; setBusy(true); try { const photo = await community.uploadPhoto(f); setP(p => ({ ...p, photo })); } catch (e) { say(errorText(e), true); } setBusy(false); };
  return <>
    {!partner && <fieldset className="c-choice"><legend>This profile is for</legend>{(['person', 'couple'] as const).map(k => <label key={k} className={p.kind === k ? 'on' : ''}><input type="radio" name="kind" checked={p.kind === k} onChange={() => setP(p => ({ ...p, kind: k }))} />{k === 'person' ? 'One person' : 'A couple'}</label>)}</fieldset>}
    {p.kind === 'couple' && <label>Your own first name<input required maxLength={40} pattern=".*\S.*" title="Add your first name" autoComplete="given-name" placeholder="Sam" value={p.first} onChange={e => setP(p => ({ ...p, first: e.target.value }))} /><span className="hint">Shown beside what you write, so people know which of you it is.</span></label>}
    {partner ? <p className="small">Your card says {titleOf({ ...p, partner })}.</p> : <label>{p.kind === 'couple' ? 'Both your names, for the card' : 'Your name'}<input required maxLength={60} pattern=".*\S.*" title="Add your name" autoComplete="off" placeholder={p.kind === 'couple' ? 'Sam and Alex' : 'Sam'} value={p.name} onChange={e => setP(p => ({ ...p, name: e.target.value }))} /></label>}
    {homes.map(h => { const u = p.units.find(u => u.home === h.id); return u && <Properties long key={h.id} name={`property-${h.id}`} legend={p.units.length > 1 ? `Where ${h.name} is` : 'Your property'} hint="Shown under your name wherever your card is." value={u.property} set={property => setP(p => ({ ...p, units: p.units.map(u => u.home === h.id ? { ...u, property } : u) }))} />; })}
    <Row fact="photo" what="your photo" p={p} setP={setP}><div className="c-photo"><Avatar who={{ id: 'me', ...p, name: p.name || '?' }} size={72} /><div className="acts"><span className={busy ? 'btn file ghost off' : 'btn file ghost'}>{busy ? 'Adding…' : p.photo ? 'Change photo' : 'Add a photo'}<input type="file" accept="image/*" aria-label="Your photo" disabled={busy} onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} /></span>{p.photo && <button type="button" className="link" onClick={() => setP(p => ({ ...p, photo: '' }))}>Remove</button>}</div></div></Row>
    <p className="small">A photo’s link is public but impossible to guess. Anyone it is passed to can open it.</p>
  </>;
}
const About = ({ p, setP }: Part) => <>
  <p className="small">All optional. Choose who sees each one.</p>
  <Row fact="place" what="where you live" p={p} setP={setP}><Text k="place" label="Where you live" hint="Portland, Oregon" max={80} p={p} setP={setP} /></Row>
  <Row fact="about" what="your note" p={p} setP={setP}><label>A short note<textarea rows={3} maxLength={400} value={p.about} onChange={e => setP(p => ({ ...p, about: e.target.value }))} /></label></Row>
  <Row fact="interests" what="your interests" p={p} setP={setP}><Text k="interests" label="Interests, with commas between" hint="Sailing, Cooking" max={160} p={p} setP={setP} /></Row>
  <Row fact="languages" what="your languages" p={p} setP={setP}><Text k="languages" label="Languages" hint="English, Spanish" max={100} p={p} setP={setP} /></Row>
  <Row fact="since" what="how long you have owned here" p={p} setP={setP}><label>Owner here since<input type="number" inputMode="numeric" min={1950} max={+today().slice(0, 4)} placeholder="2019" value={p.since ?? ''} onChange={e => setP(p => ({ ...p, since: e.target.value ? +e.target.value : null }))} /></label></Row>
</>;
const Who = ({ p, setP }: Part) => <>
  <fieldset className="c-choice c-tall"><legend>Your profile is</legend>{([[false, 'Private', 'Only friends see your card.'], [true, 'Public', 'Any owner here sees your card. Guests never do.']] as const).map(([v, k, l]) => <label key={k} className={p.open === v ? 'on' : ''}><input type="radio" name="open" checked={p.open === v} onChange={() => setP(p => ({ ...p, open: v }))} /><span><b>{k}</b><span className="small">{l}</span></span></label>)}</fieldset>
  <p className="small">{p.open ? 'Your name also shows beside what you post.' : `Chat and events are open to every owner. If you write there, those who are not your friends see only “${firstOf(p) || 'your first name'}”.`} Friends are people you accept, and you can end it at any time.</p>
  <TeamSees />
</>;
function Private({ p, setP, homes }: Part & { homes: ViewProps['club']['homes'] }) {
  return <>
    {homes.map(h => <div className="c-home" key={h.id}>
      <OnCard p={p} what={`the name ${h.name}`} on={p.homes.includes(h.id)} set={on => setP(p => ({ ...p, homes: on ? [...p.homes, h.id] : p.homes.filter(x => x !== h.id) }))}><p><b>{h.name}</b><span className="small">The name of this home</span></p></OnCard>
      {p.units.filter(u => u.home === h.id).map(u => <label className="c-short" key={u.home}>Unit number<input maxLength={20} autoComplete="off" value={u.unit} onChange={e => { const unit = e.target.value; setP(p => ({ ...p, units: p.units.map(x => x.home === h.id ? { ...x, unit } : x) })); }} /></label>)}</div>)}
    {!!homes.length && <>
      <div className="c-fact"><p><b>Who sees your unit number</b><span className="small">Neighbors often know each other by it. Guests never see it.</span></p><Seen what="your unit number" to={!p.open && p.unit_to === 'owners' ? 'friends' : p.unit_to} options={p.open ? ['nobody', 'friends', 'owners'] : ['nobody', 'friends']} set={unit_to => setP(p => ({ ...p, unit_to }))} /></div>
      <label className="sw"><input type="checkbox" checked={p.findable} onChange={e => setP(p => ({ ...p, findable: e.target.checked }))} /><span><b>Owners who know my unit can find me</b><span className="small">If they give your property and exact unit, they see your name and can ask to be friends. Nothing else.</span></span></label></>}
    <Row fact="rents" what="that you rent your home out" p={p} setP={setP}><p><b>That you rent it out</b><span className="small">Leave on “Only me” if you do not, or would rather not say.</span></p></Row>
    <Reaches p={p} setP={setP} />
    {p.contact && <Row fact="contact" what="how to reach you" p={p} setP={setP}><Text k="contact" label="How to reach you" hint="A phone number or email" max={160} p={p} setP={setP} /></Row>}
    <p className="small">Your sign-in email is never shown to other owners. Trips are added later, and each one is private unless you share it.</p>
  </>;
}
/** Phone, email and socials. Each is typed or pasted, tidied when they leave the field, and private until they choose otherwise. */
function Reaches({ p, setP }: Part) {
  const [more, setMore] = useState(false), kinds = Object.keys(REACH) as LinkKind[], first: LinkKind[] = ['phone', 'email', 'linkedin', 'instagram', 'facebook'], show = kinds.filter(k => more || first.includes(k) || p.links.some(l => l.kind === k));
  return <section className="c-reaches"><h4>Ways to reach you</h4><p className="small">All optional, and only yours until you choose who sees each one.</p>
    {show.map(k => <Reach key={k} k={k} p={p} setP={setP} />)}
    {show.length < kinds.length && <button type="button" className="link" onClick={() => setMore(true)}>Add {kinds.filter(k => !show.includes(k)).map(k => REACH[k].name).join(', ').replace(/, ([^,]*)$/, ' or $1')}</button>}</section>;
}
function Reach({ k, p, setP }: Part & { k: LinkKind }) {
  const l = p.links.find(l => l.kind === k), [text, setText] = useState(l?.value ?? ''), bad = !!text.trim() && !reachOf(k, text), { name, hint } = REACH[k];
  const put = (typed: string) => { setText(typed); const value = reachOf(k, typed); setP(p => ({ ...p, links: value ? p.links.some(x => x.kind === k) ? p.links.map(x => x.kind === k ? { ...x, value } : x) : [...p.links, { kind: k, value, to: 'me' }] : p.links.filter(x => x.kind !== k) })); };
  const to = l?.to ?? 'me';
  return <div className="c-fact"><label>{name}<input ref={e => { e?.setCustomValidity(bad ? `That does not look like ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name} ${k === 'phone' || k === 'whatsapp' ? 'number' : 'address'}` : ''); }} inputMode={k === 'phone' || k === 'whatsapp' ? 'tel' : k === 'email' ? 'email' : 'url'} autoComplete="off" autoCapitalize="none" maxLength={160} placeholder={hint} aria-invalid={bad} value={text} onChange={e => put(e.target.value)} onBlur={() => { if (!bad && l) setText(l.value); }} /></label>
    {l && <Seen what={`your ${name}`} to={to === 'owners' && !p.open ? 'friends' : to} options={p.open ? ['me', 'friends', 'owners'] : ['me', 'friends']} set={to => setP(p => ({ ...p, links: p.links.map(x => x.kind === k ? { ...x, to } : x) }))} />}</div>;
}
/** A fact is on the card or not, and the profile's own setting says who that means. */
function OnCard({ p, what, on, set, empty, children }: { /** Nothing to show yet, so nothing to choose. */ empty?: boolean; p: ProfileInput; what: string; on: boolean; set(on: boolean): void; children: ReactNode }) {
  const who = p.open ? 'owners' : 'friends';
  return <div className="c-fact">{children}{!empty && <Seen what={what} to={on ? who : 'me'} options={['me', who]} set={to => set(to !== 'me')} />}</div>;
}
function Row({ fact, what, p, setP, children }: Part & { fact: Fact; what: string; children: ReactNode }) {
  return <OnCard p={p} what={what} empty={fact !== 'rents' && !p[fact]} on={p.share.includes(fact)} set={on => setP(p => ({ ...p, share: on ? [...p.share, fact] : p.share.filter(f => f !== fact) }))}>{children}</OnCard>;
}
const Text = ({ k, label, hint, max, p, setP }: Part & { k: 'place' | 'interests' | 'languages' | 'contact'; label: string; hint: string; max: number }) => <label>{label}<input maxLength={max} placeholder={hint} autoComplete="off" value={p[k]} onChange={e => setP(p => ({ ...p, [k]: e.target.value }))} /></label>;
