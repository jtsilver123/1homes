import { env } from 'cloudflare:workers';
import { tidyChecks } from '@/lib/server/checks';
import { tidy } from '@/phase2/server/joining';
import { handler } from '@/lib/server/sync';

/** The schedule also deletes any owners' documents and home photos we have finished with. */
export async function POST(req: Request) {
  const r = await handler(req);
  if (r.ok && env.PROOFS && req.headers.has('x-sync-key')) { await tidy(env.PROOFS); await tidyChecks(env.PROOFS); }
  return r;
}
