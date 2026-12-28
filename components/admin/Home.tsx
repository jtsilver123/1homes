import { OPEN } from '@/lib/phase';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { errorText } from '@/lib/format';
import { PROPERTIES, amenitiesOf } from '@/lib/properties';
import { factsOf, homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Home as HomeInfo, Settings, Shot } from '@/lib/types';
import { Draft } from './Draft';
import { Empty, More, saveData, type ViewProps } from './shared';

/** Text to paste when creating a listing on another site. Blanks are left out. */
export function listing(s: Settings) {
  const h = homeOf(s), join = (l: string[], by: string) => l.filter(Boolean).join(by), line = (k: string, v: string) => v.trim() && `${k}: ${v.trim()}`;
  return join([
    join([h.name, h.headline || h.tagline], ': '),
    join([factsOf(s).map(([n, w]) => `${n} ${w}`).join(', '), h.headline ? h.tagline : ''], '\n'),
    h.intro.trim(),
    join([line('Beds', h.beds), line('In the home', h.inside)], '\n'),
    join([line('The building', h.building), line('Shared with the building', amenitiesOf(h))], '\n'),
    join([line('Location', h.area), h.placeText.trim(), line('Nearby', h.nearby), line('Getting here', h.gettingHere)], '\n'),
    join([h.arrival.trim(), h.rules.trim()], '\n'),
  ], '\n\n');
}

const NUMBERS = ['bedrooms', 'bedCount', 'bathrooms', 'sqft'] as const;
const WORDS = ['name', 'area', 'headline', 'tagline', 'intro', 'beds', 'inside', 'building', 'amenities', 'placeTitle', 'placeText', 'nearby', 'gettingHere', 'arrival', 'rules', 'property', 'hosts', 'hostsTitle', 'loved'] as const;

export function Home({ home, settings: S, act, say, go }: ViewProps) {
  const h = homeOf(S), text = listing(S), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [fresh, setFresh] = useState(0), start = useRef(!h.intro).current, stale = useRef(false);
  const helper = <Draft key={home.id} {...{ home, act }} unsaved={dirty} done={later => { stale.current = !!later; if (!later) setFresh(n => n + 1); }} />;
  useEffect(() => { if (stale.current) { stale.current = false; setFresh(n => n + 1); } }, [S]); // an undone draft shows in the form once it has loaded
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget);
    const p = { ...Object.fromEntries(WORDS.map(k => [k, String(d.get(k)).trim()])), ...Object.fromEntries(NUMBERS.map(k => [k, +String(d.get(k)) || 0])) } as Partial<HomeInfo>;
    setBusy(true); setDirty(false);
    if (!await act(() => saveData(home.id, s => ({ ...s, home: { ...s.home, ...p } })), home.status === 'live' ? 'Saved. The site shows it now.' : 'Saved')) setDirty(true);
    setBusy(false);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(text); say('Copied'); } catch { say('Copy was blocked. Select the text instead.', true); } };
  const field = (k: typeof WORDS[number], label: string, hint?: string, rows = 0, max = 300) => <label>{label}{hint && <span className="hint">{hint}</span>}{rows ? <textarea name={k} rows={rows} maxLength={max} defaultValue={h[k]} /> : <input name={k} maxLength={max} required={k === 'name'} defaultValue={h[k]} />}</label>;
  const num = (k: typeof NUMBERS[number], label: string, step = 1) => <label>{label}<input name={k} type="number" inputMode="decimal" min="0" step={step} defaultValue={h[k] || ''} /></label>;
  return <>
    {start && <><h2>Let us write it for you</h2>{helper}</>}
    <Photos {...{ home, act, say }} photos={h.photos} />
    <h2>About the home</h2>
    <p className="lead">Guests read this on the site. Leave a field blank and it is left off the page.{home.status === 'live' && <> <Link href={`/homes/${home.slug}`}>See the page</Link></>}</p>
    {!start && <More title="Let us write it for you" hint="Paste a listing, or answer a few questions">{helper}</More>}
    <form key={fresh} onSubmit={save} onChange={() => setDirty(true)}>
      <Group title="The basics">
        {!OPEN ? <input type="hidden" name="property" defaultValue={h.property ?? PROPERTIES[0].id} /> : <label>Which property is it in?<span className="hint">Sets the look of your side of the site</span><select name="property" defaultValue={h.property ?? ''}><option value="">Not one of these</option>{PROPERTIES.map(p => <option key={p.id} value={p.id}>{p.full}</option>)}</select></label>}
        <div className="f">{field('name', 'Name guests see', undefined, 0, 60)}{field('area', 'Area', undefined, 0, 80)}</div>
        <div className="f four">{num('bedrooms', 'Bedrooms')}{num('bedCount', 'Beds')}{num('bathrooms', 'Bathrooms', 0.5)}{num('sqft', 'Square feet')}</div>
        <p className="small">Up to {S.maxGuests} guests. <button type="button" className="link" onClick={() => go('Rules')}>Change it under Booking rules</button></p>
      </Group>
      <Group title="First impression">{field('headline', 'Headline', 'The big line at the top of the page', 0, 120)}{field('tagline', 'One line under it', undefined, 0, 160)}{field('intro', 'Introduction', undefined, 4, 900)}</Group>
      <h3>When you have time</h3>
      <Group fold title="Meet your hosts" note="Guests like to know who they are booking with. First names are enough. Leave it blank to hide it.">{field('hostsTitle', 'Heading', 'Leave it blank for “Meet your hosts”', 0, 40)}{field('hosts', 'About you and your family', undefined, 5, 900)}<HostPhoto {...{ home, act, say }} src={h.hostPhoto} /></Group>
      <Group fold title="Places you love" note="Your own favorite restaurants, beaches and spots in Cabo. Guests see them on your home’s page.">{field('loved', 'One place on each line', 'The name, a colon, then why: “Sample Café: breakfast by the water”', 5, 900)}</Group>
      <Group fold title="Inside the home" note="Only for your guests. Nobody else uses these.">{field('beds', 'Beds in each room', undefined, 2)}{field('inside', 'What is in the home', 'Kitchen, laundry, WiFi, a private pool', 3, 600)}</Group>
      <Group fold title="Shared, in the building" note="Used by other residents and guests too. Leave blank for a stand-alone home.">{field('building', 'About the building', undefined, 2)}{field('amenities', 'Anything else guests can use there', 'The property’s pools, beach, spa and gym are added for you. List only what guests who book here may use.', 3, 600)}</Group>
      <Group fold title="The area">{field('placeTitle', 'Title', undefined, 0, 80)}{field('placeText', 'What it is like', undefined, 4, 900)}<div className="f">{field('nearby', 'Nearby', undefined, 2)}{field('gettingHere', 'Getting here', undefined, 2)}</div></Group>
      <Group fold title="Good to know"><div className="f">{field('arrival', 'Arrival and departure times', undefined, 2)}{field('rules', 'House rules', undefined, 2, 600)}</div></Group>
      <div className={`savebar ${dirty ? 'on' : ''}`}><button disabled={busy}>{busy ? 'Saving…' : 'Save details'}</button><span className="small" role="status">{dirty ? 'You have changes to save' : ''}</span></div>
    </form>
    <More title="Text for your listings" hint="To paste on Airbnb, Vrbo or anywhere else"><p style={{ marginBottom: 12 }}>Paste this when you list the home on Airbnb, Vrbo or anywhere else. It is built from the saved details above.</p>
      <textarea readOnly rows={14} aria-label="Listing text" value={text} /><div className="acts" style={{ marginTop: 12 }}><button onClick={copy}>Copy text</button></div></More>
  </>;
}

const Group = ({ title, note, fold, children }: { title: string; note?: string; /** Can wait, so it starts closed. */ fold?: boolean; children: ReactNode }) => fold ? <details className="card fold"><summary>{title}</summary><div className="stack">{note && <p className="small">{note}</p>}{children}</div></details> : <fieldset className="card stack"><legend>{title}</legend>{note && <p className="small">{note}</p>}{children}</fieldset>;

/** One photo of the owners, saved at once like the home's other photos. */
function HostPhoto({ home, src, act, say }: { src?: string } & Pick<ViewProps, 'home' | 'act' | 'say'>) {
  const [busy, setBusy] = useState(false), save = (hostPhoto: string, done: string) => act(() => saveData(home.id, s => ({ ...s, home: { ...s.home, hostPhoto } })), done);
  const add = async (file?: File) => { if (!file) return; setBusy(true); try { await save(await store.uploadPhoto(home.id, file), 'Photo saved'); } catch (e) { say(errorText(e), true); } setBusy(false); };
  return <div className="acts">{src && <img src={src} alt="You, as guests see you" width={96} height={96} style={{ objectFit: 'cover', borderRadius: 'var(--r-s)' }} />}<label className={`btn file ghost ${busy ? 'off' : ''}`}>{busy ? 'Adding…' : src ? 'Change the photo' : 'Add a photo of you'}<input type="file" accept="image/*" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; add(f); }} /></label>{src && <button type="button" className="link" onClick={() => save('', 'Photo removed')}>Remove photo</button>}</div>;
}

type Change = (l: Shot[]) => Shot[];
function Photos({ home, photos, act, say }: { photos: Shot[] } & Pick<ViewProps, 'home' | 'act' | 'say'>) {
  // Shows a change at once, while it is still being saved.
  const [early, setEarly] = useState<Shot[]>(), waiting = useRef(0), shown = early ?? photos, [busy, setBusy] = useState(''), [all, setAll] = useState(false), list = useRef<HTMLOListElement>(null);
  const change = async (f: Change, done?: string, undo?: Change) => {
    const write = (g: Change) => () => saveData(home.id, s => ({ ...s, home: { ...s.home, photos: g(s.home?.photos ?? []) } }));
    waiting.current++; setEarly(l => f(l ?? photos));
    const good = await act(write(f), done, undo && write(undo));
    if (!--waiting.current) setEarly(undefined);
    return good;
  };
  const cover = (x: Shot, i: number) => { change(l => [x, ...l.filter(y => y.id !== x.id)], 'Now the first photo guests see', l => { const r = l.filter(y => y.id !== x.id); return [...r.slice(0, i), x, ...r.slice(i)]; }); list.current?.scrollIntoView({ block: 'start' }); };
  const edit = (id: string, p: Partial<Shot>, done: string) => change(l => l.map(x => x.id === id ? { ...x, ...p } : x), done);
  const add = async (files: File[]) => {
    let good = 0, problem = '';
    for (const [i, file] of files.entries()) {
      setBusy(files.length > 1 ? `Adding ${i + 1} of ${files.length}…` : 'Adding…');
      try { const src = await store.uploadPhoto(home.id, file); if (await change(l => [...l, { id: crypto.randomUUID(), name: '', text: '', src }])) { good++; setAll(true); } else problem = 'It could not be saved.'; } catch (e) { problem = errorText(e); }
    }
    setBusy('');
    say(problem ? `${good ? `${good} added. ` : ''}${files.length - good} could not be added. ${problem}` : good > 1 ? `${good} photos added` : 'Photo added', !!problem);
  };
  const replace = async (id: string, file?: File) => {
    if (!file) return;
    setBusy('Replacing…');
    try { await edit(id, { src: await store.uploadPhoto(home.id, file) }, 'Photo replaced'); } catch (e) { say(errorText(e), true); }
    setBusy('');
  };
  const move = async (id: string, by: number, focus: string) => {
    const at = shown.findIndex(x => x.id === id), to = at + by;
    const f: Change = l => { const i = l.findIndex(x => x.id === id), j = i + by; if (i < 0 || j < 0 || j >= l.length) return l; const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n; };
    change(f, to === 0 ? 'Now the cover photo' : `Moved to ${to + 1} of ${shown.length}`);
    requestAnimationFrame(() => { // moving the card drops focus, so put it back
      const box = list.current?.querySelector(`[data-id="${CSS.escape(id)}"]`), b = box?.querySelector<HTMLButtonElement>(`[data-move=${focus}]:not(:disabled)`) ?? box?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)');
      b?.focus();
    });
  };
  const remove = (x: Shot, i: number) => change(l => l.filter(y => y.id !== x.id), 'Photo removed', l => l.some(y => y.id === x.id) ? l : [...l.slice(0, i), x, ...l.slice(i)]);
  const pick = (label: string, go: (l: File[]) => void, many = false, say?: string, kind = 'ghost') => <label className={`btn file ${kind} ${busy ? 'off' : ''}`}>{label}<input type="file" accept="image/*" multiple={many} aria-label={say} disabled={!!busy} onChange={e => { const l = [...e.target.files ?? []]; e.target.value = ''; if (l.length) go(l); }} /></label>;
  return <>
    <div className="mh"><h2>Photos</h2><span className="small" role="status">{busy}</span>{pick('Add photos', add, true, undefined, '')}</div>
    <p className="lead">Guests see the first photo first. Tap a photo’s name to change it or make it the cover.</p>
    {shown.length ? <ol className="shots" ref={list}>{shown.slice(0, all ? undefined : 4).map((x, i) => { const n = x.name || `photo ${i + 1}`; return <li className="card" key={x.id} data-id={x.id}>
      <div className="cover"><img src={x.src} alt={x.name || `Photo ${i + 1}, not named yet`} loading="lazy" />{i === 0 && <span className="pill live">Cover</span>}</div>
      <details className="fold"><summary>{x.name || 'Name it, move it or replace it'}</summary><div className="stack">
      <label>Name<span className="hint">For a place you share with others, start with “Shared”, such as “Shared pool”</span><input maxLength={60} placeholder="Terrace" defaultValue={x.name} onBlur={e => { const v = e.target.value.trim(); if (v !== x.name) edit(x.id, { name: v }, 'Name saved'); }} /></label>
      <label>Description<textarea rows={2} maxLength={240} defaultValue={x.text} onBlur={e => { const v = e.target.value.trim(); if (v !== x.text) edit(x.id, { text: v }, 'Description saved'); }} /></label>
      {i > 0 && <button type="button" className="ghost" onClick={() => cover(x, i)}>Make this the cover</button>}
      <div className="tools">
        <button type="button" className="ghost sq" data-move="up" disabled={!i} aria-label={`Move ${n} earlier`} onClick={() => move(x.id, -1, 'up')}>←</button><button type="button" className="ghost sq" data-move="down" disabled={i === shown.length - 1} aria-label={`Move ${n} later`} onClick={() => move(x.id, 1, 'down')}>→</button>
        {pick('Replace', l => replace(x.id, l[0]), false, `Replace ${n}`)}<button type="button" className="link" aria-label={`Remove ${n}`} onClick={() => remove(x, i)}>Remove</button>
      </div></div></details></li>; })}</ol> : <Empty>No photos yet. Choose several at once; you can put them in order after.</Empty>}
    {shown.length > 4 && !all && <button type="button" className="ghost" onClick={() => setAll(true)}>See all {shown.length} photos</button>}
  </>;
}
