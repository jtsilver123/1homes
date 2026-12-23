import { env } from 'cloudflare:workers';
import { tidy } from '@/lib/server/joining';
import { handler } from '@/lib/server/sync';

/** The schedule also deletes any owners' documents we have finished with. */
export async function POST(req: Request) {
  const r = await handler(req);
  if (r.ok && req.headers.has('x-sync-key')) await tidy(env.PROOFS);
  return r;
}
