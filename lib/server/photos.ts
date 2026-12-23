import 'server-only';
import { refused, reply, runs } from './db.ts';

interface Bucket { put(key: string, body: ArrayBuffer, o: { httpMetadata: { contentType: string } }): Promise<unknown> }
const MAX = 8_000_000;

/** Saves one photo an owner uploaded. The browser has already resized it and dropped its location data. */
export async function handler(req: Request, bucket: Bucket) {
  const home = req.headers.get('x-home');
  if (!(await runs(req, home))) return refused();
  if (Number(req.headers.get('content-length')) > MAX) return reply({ error: 'That photo is too large.' }, 413);
  const body = await req.arrayBuffer(), head = new Uint8Array(body, 0, Math.min(3, body.byteLength));
  if (body.byteLength > MAX) return reply({ error: 'That photo is too large.' }, 413);
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return reply({ error: 'That file is not a photo we can use.' }, 400);
  const key = `${home}/${crypto.randomUUID()}.jpg`;
  try { await bucket.put(key, body, { httpMetadata: { contentType: 'image/jpeg' } }); }
  catch (e) { console.error(e); return reply({ error: 'The photo did not upload. Please try again.' }, 502); }
  return reply({ url: `/photos/${key}` });
}
