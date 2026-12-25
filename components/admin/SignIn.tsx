import { OPEN } from '@/lib/phase';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { errorText } from '@/lib/format';
import { BRAND } from '@/lib/site';
import { Logo } from '@/components/guest/Logo';
import { store } from '@/lib/store';

/** A sign-in that failed comes back as text in the address. Reads it, clears it, and says it plainly. */
export function signInProblem(): string {
  const p = [location.hash.slice(1), location.search.slice(1)].map(s => new URLSearchParams(s)).find(p => p.get('error_description') || p.get('error'));
  if (!p) return '';
  history.replaceState(null, '', location.pathname);
  const text = p.get('error_description') ?? '', code = `${p.get('error_code') ?? ''} ${text}`;
  if (/otp_expired|expired|invalid/i.test(code) && /link|otp/i.test(code)) return 'That sign-in link has expired or was already used. Ask for a new one below.';
  if (/denied|cancel/i.test(text)) return 'Sign-in was cancelled. Try again when you are ready.';
  return text ? `Sign-in did not work: ${text}` : 'Sign-in did not work. Please try again.';
}

export function SignIn({ problem, done }: { problem: string; /** The preview signs in at once. */ done(): void }) {
  return <main className="in1"><p className="small brand"><Logo />{BRAND}</p>
    <SignInForm problem={problem} title="Sign in to run your home" hint="No password needed. Use the email your home is listed under." google={async () => { await store.signInWithGoogle(); if (store.demo) done(); }} send={async e => { await store.emailLink(e); if (store.demo) done(); }} />
    {OPEN && <p className="small">Own a home here but not a member yet? <Link href="/join">Apply to join</Link></p>}
    <Link href="/">Back to the site</Link></main>;
}

/** Whether Google sign-in is turned on in Supabase, so its button never shows before it works. The preview always shows it. */
function useGoogle(): boolean {
  const [on, setOn] = useState(store.demo);
  useEffect(() => {
    if (store.demo) return;
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '' } })
      .then(r => r.json() as Promise<{ external?: { google?: boolean } }>).then(d => setOn(d.external?.google === true)).catch(() => {});
  }, []);
  return on;
}

/** Google, or a link by email. Also used at /join, which comes back there. */
export function SignInForm({ problem, title, hint, google, send }: { problem: string; title: string; hint: string; google(): Promise<void>; send(email: string): Promise<void> }) {
  const withGoogle = useGoogle(), [error, setError] = useState(problem), [busy, setBusy] = useState<'google' | 'email'>(), [sent, setSent] = useState(''), [email, setEmail] = useState('');
  const run = async (kind: 'google' | 'email', f: () => Promise<void>) => { setBusy(kind); setError(''); try { await f(); return true; } catch (e) { setError(errorText(e)); return false; } finally { setBusy(undefined); } };
  const link = async (e?: FormEvent) => { e?.preventDefault(); if (await run('email', () => send(email.trim().toLowerCase()))) setSent(email.trim()); };
  return <>
    <p className="err" role="alert">{error}</p>
    {sent ? <div className="stack" role="status"><h2>Check your email</h2>
      <p>We sent a sign-in link to <b>{sent}</b>. Open it on this device. If it is not there in a minute, look in spam.</p>
      <div className="acts"><button className="ghost" disabled={!!busy} onClick={() => link()}>{busy ? 'Sending…' : 'Send it again'}</button><button className="link" onClick={() => setSent('')}>Use another email</button></div></div>
      : <><h2>{title}</h2>
        {withGoogle && <><button className="ghost google" disabled={!!busy} onClick={() => run('google', google)}><Google />{busy === 'google' ? 'Opening Google…' : 'Continue with Google'}</button>
        <p className="or"><span>or</span></p></>}
        <form className="stack" onSubmit={link}><label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label><button disabled={!!busy}>{busy === 'email' ? 'Sending…' : 'Email me a sign-in link'}</button></form>
        <p className="small">{hint}</p></>}
  </>;
}

export function NoHome({ email, out }: { email: string; out(): void }) {
  return <main className="in1"><p className="small brand"><Logo />{BRAND}</p><h2>No home here yet</h2>
    <p>You are signed in as <b>{email}</b>, and this email isn’t on a home yet. {OPEN ? 'If you own one, apply to join or see where your application is. If your home is listed under another email, sign out and use that one.' : 'Sign out and use the email your home is listed under.'}</p>
    <div className="acts">{OPEN && <Link className="btn" href="/join">Go to your application</Link>}<button className={OPEN ? 'ghost' : ''} onClick={out}>Sign out</button></div><Link href="/">Back to the site</Link></main>;
}

const Google = () => <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6 0-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" /><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.3l-3-2.2a5.4 5.4 0 0 1-8-2.9H1v2.3A9 9 0 0 0 9 18z" /><path fill="#FBBC05" d="M4 10.7a5.4 5.4 0 0 1 0-3.4V5H1a9 9 0 0 0 0 8z" /><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3L15 2.3A9 9 0 0 0 1 5l3 2.3a5.4 5.4 0 0 1 5-3.7z" /></svg>;
