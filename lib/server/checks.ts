import 'server-only';
import { GuestError, UUID, db, failed, reply } from './db.ts';
import { checked } from './email.ts';
import { ask, idOf, known, signedOut, type Vault } from './joining.ts';

const MAX = 8_000_000;
/** These share the private bucket with owners' documents, under their own prefix. */
const key = (id: string) => `check/${id}`;

/** One photo at a time, then the note that sends them. The database decides who may do either. */
export async function handler(req: Request, vault: Vault) {
  if (!known(req)) return signedOut();
  return req.headers.get('content-type')?.startsWith('image/') ? addPhoto(req, vault) : send(req);
}

async function addPhoto(req: Request, vault: Vault) {
  const check = req.headers.get('x-check') ?? '', big = () => reply({ error: 'That photo is too large.' }, 413);
  if (!UUID.test(check)) return reply({ error: 'Please start again.' }, 400);
  if (Number(req.headers.get('content-length')) > MAX) return big();
  try {
    const body = await req.arrayBuffer(), head = new Uint8Array(body, 0, Math.min(3, body.byteLength));
    if (body.byteLength > MAX) return big();
    if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return reply({ error: 'That file is not a photo we can use.' }, 400);
    const id = await ask<string>(req, 'add_check_photo', { p_check: check, p_size: body.byteLength });
    await vault.put(key(id), body, { httpMetadata: { contentType: 'image/jpeg' } });
    if (await db<boolean>('rpc/keep_check_photo', 'POST', { p_id: id })) return reply({ id });
    await vault.delete(key(id));
    return reply({ error: 'These photos were already sent. Refresh the page.' }, 409);
  } catch (e) { return failed(e, 'A photo did not upload. Please try again.'); }
}

async function send(req: Request) {
  try {
    const { id, note, wrong } = await req.json().catch(() => ({})) as { id?: string; note?: string; wrong?: boolean };
    if (!UUID.test(id ?? '')) throw new GuestError('Please start again.');
    await ask(req, 'send_check', { p_id: id, p_note: String(note ?? '').slice(0, 1000), p_wrong: wrong === true });
    await checked(id!);
    return reply({ sent: true });
  } catch (e) { return failed(e, 'That did not send. Please try again.'); }
}

/** Shows a photo to the home's owners, to us, or to the helper who sent it. */
export async function openPhoto(req: Request, vault: Vault) {
  if (!known(req)) return signedOut();
  try {
    const id = idOf(req), file = id && await ask<boolean>(req, 'open_check_photo', { p_id: id }) ? await vault.get(key(id)) : null;
    if (!file) return reply({ error: 'That photo is not here.' }, 404);
    return new Response(file.body, { headers: { 'content-type': 'image/jpeg', 'content-disposition': 'inline', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
  } catch (e) { return failed(e, 'That photo did not open. Please try again.'); }
}

/** Deletes photos taken back, never sent or 90 days old. The row goes only after its file, so one that fails is tried again. */
export async function tidyChecks(vault: Vault) {
  try {
    for (const id of await db<string[]>('rpc/checks_due', 'POST', {}) ?? []) {
      await vault.delete(key(id));
      await db('rpc/check_photo_gone', 'POST', { p_id: id });
    }
  } catch (e) { console.error('Home photos not deleted yet:', (e as Error).message); }
}
