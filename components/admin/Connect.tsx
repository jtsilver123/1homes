'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Knock } from '@/lib/assistants';
import { errorText } from '@/lib/format';
import { BRAND } from '@/lib/site';
import { store } from '@/lib/store';
import { NoHome, SignInForm } from './SignIn';

/** Where it goes back to, in words an owner can check. */
const where = (u: string) => { try { const x = new URL(u); return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname) ? 'an app on this computer' : /^https?:$/.test(x.protocol) ? x.hostname : 'an app on this device'; } catch { return 'an address we do not know'; } };

/** An assistant asked to connect. The owner signs in, sees who is asking, and says what it may do. */
export function Connect() {
  const [id, setId] = useState(''), [state, setState] = useState<'wait' | 'out' | 'none' | 'ask' | 'done' | 'no'>('wait'), [who, setWho] = useState<Knock>(), [email, setEmail] = useState(''), [changes, setChanges] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const start = useCallback(async () => {
    const q = new URLSearchParams(location.search).get('authorization_id') ?? ''; setId(q); setError('');
    try {
      if (!q && !store.demo) throw new Error('Start from your assistant. It opens this page for you.');
      const me = await store.me();
      if (!me) { setState('out'); return; }
      setEmail(me.email);
      if (!(await store.homes()).length) { setState('none'); return; }
      const k = await store.knock(q);
      if (typeof k === 'string') { location.assign(k); return; }
      setWho(k); setState('ask');
    } catch (e) { setError(errorText(e)); }
  }, []);
  useEffect(() => { start(); }, [start]);
  const go = async (yes: boolean) => {
    setBusy(true); setError('');
    try { const next = yes ? await store.letIn(id, who!, changes) : await store.turnAway(id); if (next) { location.assign(next); return; } setState(yes ? 'done' : 'no'); }
    catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  const back = `/connect${id ? `?authorization_id=${encodeURIComponent(id)}` : ''}`;
  if (state === 'none') return <NoHome email={email} out={async () => { await store.signOut().catch(() => {}); start(); }} />;
  return <main className="in1"><p className="small brand">{BRAND}</p>
    {state === 'out' ? <SignInForm problem="" title="Sign in to connect your assistant" hint="Use the email your home is listed under." google={async () => { await store.signInWithGoogle(back); if (store.demo) start(); }} send={async e => { await store.emailLink(e, back); if (store.demo) start(); }} />
      : state === 'done' ? <><h2>Connected</h2><p>Go back to your assistant and try: “Who is coming next?”</p><Link className="btn" href="/admin">Back to your home</Link></>
      : state === 'no' ? <><h2>Not connected</h2><p>It cannot see anything here.</p><Link className="btn" href="/admin">Back to your home</Link></>
      : state === 'ask' && who ? <><h2>Connect {who.name}?</h2>
        <p>It will return to <b>{where(who.back)}</b>. Only say yes if you started this yourself, just now.</p>
        <p>It will see your home’s stays, guest names and messages, rates and jobs. It will not see guests’ contact details, door codes or your bank.</p>
        <fieldset className="opts" style={{ gridTemplateColumns: '1fr', border: 0, padding: 0, margin: 0 }}><legend className="vh">What it may do</legend>
          <label><input type="radio" name="may" checked={!changes} onChange={() => setChanges(false)} /><span><b>Only look</b><span className="small">It answers questions about your home.</span></span></label>
          <label><input type="radio" name="may" checked={changes} onChange={() => setChanges(true)} /><span><b>Look and make changes</b><span className="small">It can answer requests, write to guests, change prices, add stays, close nights and mark money as arrived. It is told to ask you first, and we email you after each change.</span></span></label></fieldset>
        <p className="err" role="alert">{error}</p>
        <div className="acts"><button disabled={busy} onClick={() => go(true)}>{busy ? 'One moment…' : 'Connect'}</button><button className="ghost" disabled={busy} onClick={() => go(false)}>No, thank you</button></div>
        <p className="small">Signed in as {email}. You can disconnect it at any time under Ask.</p></>
      : error ? <><h2>That did not open</h2><p role="alert">{error}</p><Link className="btn" href="/admin">Go to your home</Link></> : <p role="status">One moment…</p>}
  </main>;
}
