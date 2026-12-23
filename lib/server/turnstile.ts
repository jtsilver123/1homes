import 'server-only';
import { env, reply } from './db.ts';

/** Returns a refusal unless Cloudflare says the visitor passed the check. With no secret set, everyone is refused. */
export async function refuseBots(req: Request): Promise<Response | null> {
  const secret = env('TURNSTILE_SECRET_KEY');
  if (!secret) {
    console.error('TURNSTILE_SECRET_KEY is not set');
    return reply({ error: 'Booking is temporarily offline. Please try again later.' }, 503);
  }
  const token = req.headers.get('x-turnstile-token') ?? '';
  if (!token || token.length > 2048) return reply({ error: 'Please complete the check that you are a person.' }, 403);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ secret, response: token, remoteip: req.headers.get('cf-connecting-ip') ?? undefined }),
    });
    if (((await r.json()) as { success?: boolean }).success === true) return null;
  } catch (e) { console.error(e); }
  return reply({ error: 'That check did not go through. Please try again.' }, 403);
}
