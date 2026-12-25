import { useRef, useState, type FormEvent } from 'react';
import type { Said } from '@/lib/assistants';
import { errorText } from '@/lib/format';
import { store } from '@/lib/store';
import { Own } from './OwnAssistant';
import type { ViewProps } from './shared';

const IDEAS = ['What needs my attention?', 'How do our prices compare?', 'Keep three nights for us next month'];
type Turn = Said & { role: 'user' | 'assistant'; /** What became of each change it suggested. */ done?: Record<string, string> };

/** The helper: it answers questions about the home, and suggests changes the owner makes with one tap. */
export function Assistant(p: ViewProps) {
  const { home, act } = p;
  const [turns, setTurns] = useState<Turn[]>([]), [q, setQ] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const ask = async (content: string) => {
    if (!content.trim() || busy) return;
    const next: Turn[] = [...turns, { role: 'user', text: content.trim() }];
    setTurns(next); setQ(''); setBusy(true); setError('');
    try { const said = await store.assist(home.id, { turns: next.map(t => ({ role: t.role, content: [t.text, ...(t.changes ?? []).map(c => `(You suggested: ${c.says} ${t.done?.[c.code] ? `The owner ${t.done[c.code] === 'no' ? 'said no' : 'said yes, and it was done'}.` : 'The owner has not answered.'})`)].join('\n') })) }); setTurns([...next, { role: 'assistant', ...said }]); }
    catch (e) { setTurns(turns); setQ(content); setError(errorText(e)); }
    setBusy(false);
  };
  const last = useRef(''), mark = (code: string, what: string) => { last.current = code; setTurns(l => l.map(t => t.changes?.some(c => c.code === code) ? { ...t, done: { ...t.done, [code]: what } } : t)); };
  const yes = async (code: string) => { setBusy(true); let what = ''; if (await act(async () => { what = await store.yes(home.id, code); }, 'Done')) mark(code, what); setBusy(false); };
  return <>
    <h2>Ask, or get something done</h2>
    <p className="lead">Ask about your stays and prices. It can also answer a request, write to a guest, change a price, keep dates for you or add a stay. Nothing changes until you tap yes.</p>
    <div className="talk" aria-live="polite">{turns.map((t, i) => <div key={i} className={t.role}><p>{t.text}</p>
      {t.changes?.map(c => <div className="card" key={c.code}><p>{c.says}</p>{t.done?.[c.code] ? <p className="small" role="status" tabIndex={-1} ref={last.current === c.code ? e => { if (e) { last.current = ''; e.focus(); } } : undefined}>{t.done[c.code] === 'no' ? 'Not done.' : t.done[c.code]}</p>
        : <div className="acts"><button disabled={busy} onClick={() => yes(c.code)}>Yes, do it</button><button className="ghost" disabled={busy} onClick={() => mark(c.code, 'no')}>No</button></div>}</div>)}</div>)}{busy && <p className="assistant wait">One moment…</p>}</div>
    {!turns.length && <div className="acts" style={{ marginBottom: 14 }}>{IDEAS.map(i => <button key={i} className="ghost" onClick={() => ask(i)}>{i}</button>)}</div>}
    <form className="card" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(q); }}><label>Your message<textarea rows={2} maxLength={2000} value={q} onChange={e => setQ(e.target.value)} /></label>
      <p className="err" role="alert">{error}</p><div className="acts" style={{ marginTop: 12 }}><button disabled={busy || !q.trim()}>Send</button>{turns.length > 0 && <button type="button" className="ghost" onClick={() => { setTurns([]); setError(''); }}>Start over</button>}</div>
      <p className="small" style={{ marginTop: 14 }}>This is a computer (AI) and can be wrong. To answer, we share guest names, messages and your private notes with Anthropic, the AI company, but not the email or phone boxes.</p></form>
    <Own {...p} />
  </>;
}
