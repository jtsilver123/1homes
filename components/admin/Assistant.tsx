import { useState, type FormEvent } from 'react';
import { errorText } from '@/lib/format';
import { store } from '@/lib/store';
import type { ViewProps } from './shared';

const IDEAS = ['What needs my attention?', 'Which gaps could I fill in the next three months?', 'How much is kept from each channel?'];

/** Questions about the home. It reads the records and changes nothing. */
export function Assistant({ home }: Pick<ViewProps, 'home'>) {
  const [turns, setTurns] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]), [q, setQ] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const ask = async (content: string) => {
    if (!content.trim() || busy) return;
    const next = [...turns, { role: 'user' as const, content: content.trim() }];
    setTurns(next); setQ(''); setBusy(true); setError('');
    try { const text = await store.assist(home.id, { turns: next }); setTurns([...next, { role: 'assistant', content: text }]); }
    catch (e) { setTurns(turns); setQ(content); setError(errorText(e)); }
    setBusy(false);
  };
  return <>
    <h2>Ask about this home</h2>
    <p className="lead">A computer (AI) answers from your stays, rates and booking sites. It cannot change or send anything. To answer, we share guest names, messages and your private notes with Anthropic, the AI company. We do not share the email or phone boxes.</p>
    <div className="talk" aria-live="polite">{turns.map((t, i) => <p key={i} className={t.role}>{t.content}</p>)}{busy && <p className="assistant wait">Looking…</p>}</div>
    {!turns.length && <div className="acts" style={{ marginBottom: 14 }}>{IDEAS.map(i => <button key={i} className="ghost" onClick={() => ask(i)}>{i}</button>)}</div>}
    <form className="card" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(q); }}><label>Your question<textarea rows={2} maxLength={2000} value={q} onChange={e => setQ(e.target.value)} /></label>
      <p className="err" role="alert">{error}</p><div className="acts" style={{ marginTop: 12 }}><button disabled={busy || !q.trim()}>Ask</button>{turns.length > 0 && <button type="button" className="ghost" onClick={() => { setTurns([]); setError(''); }}>Start over</button>}</div></form>
  </>;
}
