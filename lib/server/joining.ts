import 'server-only';
import { GuestError, db, failed, reply, supabase } from './db.ts';
import { answered, askedToJoin, viaInvite } from './email.ts';
import { MAX_PROOF, proofType, type Answer, type Proof } from '../joining.ts';

/** The private bucket. Nothing else reads it, and it has no public address. */
export interface Vault {
  put(key: string, body: ArrayBuffer, o: { httpMetadata: { contentType: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream | null } | null>;
  delete(key: string): Promise<unknown>;
}
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, RETRY = 'That did not go through. Please try again.';
const signedOut = () => reply({ error: 'Please sign in first.' }, 401);
const known = (req: Request) => /^Bearer .+/.test(req.headers.get('authorization') ?? '');

/** Asks as the signed-in person, so the database decides what they may do. */
async function ask<T>(req: Request, fn: string, body: object = {}): Promise<T> {
  const r = await fetch(`${supabase().url}/rest/v1/rpc/${fn}`, { method: 'POST', cache: 'no-store', body: JSON.stringify(body), headers: { apikey: supabase().key, authorization: req.headers.get('authorization') ?? '', 'content-type': 'application/json' } });
  const t = await r.text(), d = t ? JSON.parse(t) : null;
  if (!r.ok) throw d?.code === 'P0001' ? new GuestError(d.message) : new Error(d?.message ?? 'Database error');
  return d as T;
}
const idOf = (req: Request) => { const id = new URL(req.url).searchParams.get('id') ?? ''; return UUID.test(id) ? id : undefined; };

/** Saves one document that shows a home is theirs. */
export async function addProof(req: Request, vault: Vault) {
  if (!known(req)) return signedOut();
  if (Number(req.headers.get('content-length')) > MAX_PROOF) return reply({ error: 'That file is too big. A photo of the page works too.' }, 413);
  try {
    const body = await req.arrayBuffer(), type = proofType(new Uint8Array(body, 0, Math.min(8, body.byteLength)));
    if (body.byteLength > MAX_PROOF) return reply({ error: 'That file is too big. A photo of the page works too.' }, 413);
    if (!type) return reply({ error: 'We cannot open that kind of file. Take a photo of the page with your phone, or use a PDF.' }, 400);
    let name = ''; try { name = decodeURIComponent(req.headers.get('x-name') ?? ''); } catch {}
    const id = await ask<string>(req, 'add_proof', { p_name: name.replace(/[\u0000-\u001f\u007f]/g, ''), p_type: type, p_size: body.byteLength });
    await vault.put(id, body, { httpMetadata: { contentType: type } });
    if (await db<boolean>('rpc/keep_proof', 'POST', { p_id: id })) return reply({ id });
    await vault.delete(id);
    return reply({ error: 'This application changed while the file was on its way. Refresh the page.' }, 409);
  } catch (e) { return failed(e, 'The file did not upload. Please try again.'); }
}

/** Hands a document to the person who added it, or to a Superadmin. Always a download, so nothing inside it can run on our site. */
export async function openProof(req: Request, vault: Vault) {
  if (!known(req)) return signedOut();
  try {
    const id = idOf(req), p = id && await ask<Pick<Proof, 'name' | 'type'> | null>(req, 'open_proof', { p_id: id }), file = p && await vault.get(id!);
    if (!file) return reply({ error: 'That file is not here.' }, 404);
    const plain = p.name.replace(/[^\w .-]/g, '_');
    return new Response(file.body, { headers: {
      'content-type': p.type, 'content-disposition': `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(p.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`,
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox",
    } });
  } catch (e) { return failed(e, 'The file did not open. Please try again.'); }
}

/** Takes back a document before it is sent. */
export async function dropProof(req: Request, vault: Vault) {
  if (!known(req)) return signedOut();
  try {
    const id = idOf(req);
    if (!id) return reply({ error: 'That file is not here.' }, 404);
    await ask(req, 'drop_proof', { p_id: id });
    await tidy(vault);
    return reply({ gone: true });
  } catch (e) { return failed(e, RETRY); }
}

/** They have finished: it is with us now. */
export async function send(req: Request) {
  if (!known(req)) return signedOut();
  try {
    const { invite } = await req.json().catch(() => ({})) as { invite?: string };
    const id = await ask<string>(req, 'send_application');
    await viaInvite(invite, { p_application: id });
    await askedToJoin(id);
    return reply({ sent: true });
  } catch (e) { return failed(e, RETRY); }
}

/** Our answer. The database checks that a Superadmin is asking, and does everything approval means in one step. */
export async function decide(req: Request, vault: Vault) {
  if (!known(req)) return signedOut();
  try {
    const a = await req.json() as Partial<Answer> & { id?: string };
    if (!UUID.test(a.id ?? '')) return reply({ error: 'That application is not here any more.' }, 404);
    const home = await ask<string | null>(req, 'decide', { p_id: a.id, p_what: a.what ?? '', p_note: a.note ?? '', p_name: a.name ?? '', p_slug: a.slug ?? '' });
    await tidy(vault);
    return reply({ home, told: await answered(a.id!) });
  } catch (e) { return failed(e, RETRY); }
}

/** Deletes every document we no longer need. Also runs on the schedule, so one that could not be deleted is tried again. */
export async function tidy(vault: Vault) {
  try {
    for (const id of await db<string[]>('rpc/proofs_due', 'POST', {}) ?? []) {
      await vault.delete(id);
      await db('rpc/proof_gone', 'POST', { p_id: id });
    }
  } catch (e) { console.error('Documents not deleted yet:', (e as Error).message); }
}
