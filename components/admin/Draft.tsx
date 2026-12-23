import { useRef, useState } from 'react';
import { COUNTS, MOST, PIECES, QUESTIONS, type Count, type Draft as Words, type Piece } from '@/lib/draft';
import { errorText } from '@/lib/format';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import { saveData, type ViewProps } from './shared';

type Key = Piece | Count;
const FIRST = 3; // what guests read first; the rest waits in a closed row

/** Writes the home's page from the owner's own words. Nothing is saved until they have read it and pressed Save. */
export function Draft({ home, act, unsaved, done }: Pick<ViewProps, 'home' | 'act'> & { /** Changes typed in the form below, not saved yet. */ unsaved: boolean; /** The page's words changed. `later`: they are saved but not loaded again yet. */ done(later?: boolean): void }) {
  const h = homeOf(home.data), [way, setWay] = useState<'paste' | 'ask'>('paste'), [pasted, setPasted] = useState(''), [said, setSaid] = useState(QUESTIONS.map(() => ''));
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [found, setFound] = useState<Partial<Record<Key, string>>>(), [tips, setTips] = useState(''), top = useRef<HTMLHeadingElement>(null);
  const now = (k: Key) => String((k === 'tips' ? tips : h[k]) || '');
  const text = way === 'paste' ? pasted : QUESTIONS.flatMap((q, i) => said[i].trim() ? [`${q}\n${said[i].trim()}`] : []).join('\n\n');
  const write = async () => {
    setBusy(true); setError('');
    try {
      const [x, g] = await Promise.all([store.draft(home.id, text), store.guide(home.id)]), old = (k: Key) => String((k === 'tips' ? g.tips : h[k]) || '');
      setTips(g.tips); setFound(Object.fromEntries([...PIECES, ...COUNTS].flatMap(([k]) => x[k] && String(x[k]) !== old(k) ? [[k, String(x[k])]] : [])));
      requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: 'start' }); });
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  const save = async () => {
    const { tips: tip, ...page } = found!, had = homeOf(home.data), put = (o: Partial<Record<Key, string>>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, COUNTS.some(([c]) => c === k) ? +v! || 0 : v!.trim()])), was = tips;
    const go = async (words: Partial<Record<Key, string>>, note?: string) => { await saveData(home.id, s => ({ ...s, home: { ...s.home, ...put(words) } })); if (note !== undefined) await store.saveGuide(home.id, { tips: note }); };
    setBusy(true);
    if (await act(() => go(page, tip?.trim()), home.status === 'live' ? 'Saved. The site shows it now.' : 'Saved. Your photos come next.', () => go(Object.fromEntries(Object.keys(page).map(k => [k, String(had[k as Exclude<Key, 'tips'>] || '')])), tip === undefined ? undefined : was).then(() => done(true)))) { setFound(undefined); setPasted(''); setSaid(QUESTIONS.map(() => '')); done(); }
    setBusy(false);
  };
  if (found) {
    const drop = (k: Key) => setFound(f => { const { [k]: _, ...rest } = f!; return rest; }), set = (k: Key, v: string) => setFound(f => ({ ...f, [k]: v }));
    const list = PIECES.filter(([k]) => found[k] !== undefined), counts = COUNTS.filter(([k]) => found[k] !== undefined), head = list.filter(([k]) => PIECES.findIndex(p => p[0] === k) < FIRST), rest = list.filter(x => !head.includes(x));
    const one = ([k, label, max]: typeof PIECES[number]) => <div className="wrote" key={k}><label>{label}<textarea rows={max > 300 ? 5 : 2} maxLength={max} value={found[k]} onChange={e => set(k, e.target.value)} /></label>{now(k) && <p className="small">Now it says: {now(k)}</p>}<button type="button" className="link" aria-label={`Leave out ${label}`} onClick={() => drop(k)}>{now(k) ? 'Keep what I have' : 'Leave this out'}</button></div>;
    return <section className="card stack"><h3 tabIndex={-1} ref={top}>{list.length || counts.length ? 'Read this before you save it' : 'Nothing new to add'}</h3>
      <p>{list.length || counts.length ? 'AI wrote this from your words, and it can make mistakes. Change anything that is not right.' : 'Your page already says all of this.'}</p>
      {head.map(one)}
      {counts.length > 0 && <div className="f four">{counts.map(([k, label]) => <label key={k}>{label}<input type="number" inputMode="decimal" min="0" step={k === 'bathrooms' ? 0.5 : 1} value={found[k]} onChange={e => set(k, e.target.value)} />{now(k) && <span className="small">Now {now(k)}</span>}</label>)}</div>}
      {rest.length > 0 && <details className="fold"><summary>{rest.length} more to check</summary><div className="stack">{rest.map(one)}</div></details>}
      {unsaved && <p className="err" role="alert">You also have changes in the form below. Save those first.</p>}
      <div className="acts">{(list.length > 0 || counts.length > 0) && <button disabled={busy || unsaved} onClick={save}>{busy ? 'Saving…' : 'Save these words'}</button>}<button type="button" className="ghost" disabled={busy} onClick={() => setFound(undefined)}>Go back</button></div></section>;
  }
  return <div className="stack">
    <p>Give us your own words and AI turns them into your page. You read it before anything is saved.</p>
    <fieldset className="opts in-card"><legend className="vh">How would you like to start?</legend>{([['paste', 'I have a listing', 'Paste the words from Airbnb, Vrbo or anywhere else'], ['ask', 'Ask me a few questions', 'Short answers are fine. Skip any you like']] as const).map(([k, l, why]) => <label key={k} className={way === k ? 'on' : ''}><input type="radio" name="draft-way" checked={way === k} onChange={() => setWay(k)} /><span><b>{l}</b><span className="small">{why}</span></span></label>)}</fieldset>
    {way === 'paste' ? <label>Paste your listing here<span className="hint">The words, not the link</span><textarea rows={8} maxLength={MOST} value={pasted} onChange={e => setPasted(e.target.value)} /></label>
      : QUESTIONS.map((q, i) => <label key={q}>{q}<textarea rows={2} maxLength={1200} value={said[i]} onChange={e => setSaid(l => l.map((x, j) => j === i ? e.target.value : x))} /></label>)}
    <p className="small">Please leave out door codes and passwords.</p>
    {error && <p className="err" role="alert">{error}</p>}
    <div className="acts"><button type="button" disabled={busy || !text.trim()} onClick={write}>{busy ? 'Writing. This can take a minute…' : 'Write my page'}</button></div>
  </div>;
}
