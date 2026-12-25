import 'server-only';
import { env, reply } from './db.ts';

const host = (url: string) => { try { return new URL(url).hostname; } catch { return ''; } };
const local = (h: string) => ['localhost', '127.0.0.1', '[::1]'].includes(h);
/** Cloudflare's published test secrets: always passes, always fails, already used. */
const TEST = /^[123]x0+AA$/i;

/** Returns a refusal unless Cloudflare says the visitor passed the check. With no secret set, everyone is refused. Test keys work only on this computer, and a real check must have been done on our own address. */
export async function refuseBots(req: Request): Promise<Response | null> {
  const secret = env('TURNSTILE_SECRET_KEY');
  const site = host(env('SITE_URL')), test = TEST.test(secret.trim());
  if (!secret || !site || (test && !(local(host(req.url)) && local(site)))) {
    console.error(!secret ? 'TURNSTILE_SECRET_KEY is not set' : !site ? 'SITE_URL is not a web address' : 'TURNSTILE_SECRET_KEY is a test key, which works only on localhost');
    return reply({ error: 'You cannot book online right now. Nothing was sent. Please try again later.' }, 503);
  }
  const token = req.headers.get('x-turnstile-token') ?? '';
  if (!token || token.length > 2048) return reply({ error: 'Please wait for the security check to finish, then try again.' }, 403);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ secret, response: token, remoteip: req.headers.get('cf-connecting-ip') ?? undefined }),
    });
    const x = (await r.json()) as { success?: boolean; hostname?: string };
    if (x.success === true && (test || x.hostname === site)) return null;
    if (x.success === true) console.error('Turnstile was passed on another address than SITE_URL');
  } catch (e) { console.error(e); }
  return reply({ error: 'The security check did not work. Please try again.' }, 403);
}
