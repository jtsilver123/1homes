import { useEffect, useState, type FormEvent } from 'react';
import { errorText } from '@/lib/format';
import { store } from '@/lib/store';
import type { Guide } from '@/lib/types';
import { Mails } from './Mails';
import type { ViewProps } from './shared';

const FIELDS: [Exclude<keyof Guide, 'pay'>, string, string, number, number][] = [
  ['address', 'Address', 'The building, the tower and the unit', 2, 300], ['entry', 'Getting in', 'Door codes, where the key is, whom to ask for. Guests who booked here see this once they have paid.', 4, 1000],
  ['wifi', 'WiFi', 'Network and password', 0, 200], ['help', 'Whom to call', 'A name and number that answers, day or night', 0, 300], ['tips', 'From you to them', 'How the coffee machine works, your favorite table, the best hour on the terrace', 5, 2000]];

/** Written once, then shown to each guest on their own page. */
export function Welcome({ home, say }: ViewProps) {
  const [g, setG] = useState<Guide>(), [problem, setProblem] = useState(''), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { store.guide(home.id).then(setG, e => setProblem(errorText(e))); }, [home.id]);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget); setBusy(true);
    try { await store.saveGuide(home.id, Object.fromEntries(FIELDS.map(([k]) => [k, String(d.get(k)).trim()])) as Partial<Guide>); setDirty(false); say('Saved. Guests see it on their page.'); } catch (x) { say(errorText(x), true); }
    setBusy(false);
  };
  return <><h2>Door code and emails</h2><p className="lead">Write it once: how to get in, the WiFi, whom to call. It shows on each guest’s own page from a week before they arrive until they leave. It is never public. For an Airbnb or Vrbo guest, open their stay, tap “Copy their page link” and send it to them.</p>
    {problem ? <p className="err" role="alert">{problem}</p> : !g ? <p className="small" role="status">Loading</p> : <form className="card stack" onSubmit={save} onChange={() => setDirty(true)}>
      {FIELDS.map(([k, l, hint, rows, max]) => <label key={k}>{l}<span className="hint">{hint}</span>{rows ? <textarea name={k} rows={rows} maxLength={max} defaultValue={g[k]} /> : <input name={k} maxLength={max} defaultValue={g[k]} />}</label>)}
      <div className="acts"><button disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save'}</button></div></form>}
    <Mails home={home} say={say} />
  </>;
}
