'use client';
import { useEffect, useRef } from 'react';

interface Api { render(el: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void }
declare global { interface Window { turnstile?: Api } }

let script: Promise<Api> | undefined;
const load = () => script ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onload = () => ok(window.turnstile!); s.onerror = () => { script = undefined; no(new Error('Turnstile did not load')); };
  document.head.appendChild(s);
});

/** Cloudflare's check that a visitor is a person. Each token works once, so remount it (new key) after every try. */
export function Turnstile({ onToken, onFail, onSlow }: { onToken(token: string): void; onFail(): void; /** Still nothing after a while. */ onSlow?(): void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false, id: string | undefined; const slow = setTimeout(() => onSlow?.(), 15000);
    load().then(t => {
      if (gone) return;
      id = t.render(box.current!, { sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, theme: 'light', size: 'flexible', callback: (t: string) => { clearTimeout(slow); onToken(t); }, 'expired-callback': () => onToken(''), 'error-callback': onFail });
    }, () => { if (!gone) onFail(); });
    return () => { gone = true; clearTimeout(slow); if (id) window.turnstile?.remove(id); };
  }, [onToken, onFail, onSlow]);
  return <div ref={box} />;
}
