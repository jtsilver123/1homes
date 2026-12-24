// Owners joining: Supabase when connected, this browser when not. Same split as ./index.ts.
import { invited } from '../../lib/invite.ts';
import { MAX_PROOF, MAX_PROOFS, firstNames, proofType, type Answer, type Asked, type JoinInput, type Joined, type Joining, type Proof } from '../lib/joining.ts';
import { PROPERTIES } from '../../lib/properties.ts';
import type { OpenInvite } from '../../lib/types.ts';
import { store } from '../../lib/store/index.ts';
import { sb } from '../../lib/store/remote.ts';

export interface JoiningStore {
  demo: boolean;
  /** null when nobody is signed in. */
  load(): Promise<Joined | null>;
  google(): Promise<void>;
  emailLink(email: string): Promise<void>;
  out(): Promise<void>;
  save(a: JoinInput): Promise<void>;
  upload(file: File): Promise<void>;
  drop(id: string): Promise<void>;
  /** Whether they have agreed to the rule in lib/rules.ts. */
  agreed(): Promise<boolean>;
  agree(): Promise<void>;
  send(): Promise<void>;
  /** Takes the whole application back, with its documents. */
  withdraw(): Promise<void>;
  /** They have seen their welcome. */
  greet(): Promise<void>;
  // The rest is for Superadmins only. The database refuses anyone else.
  list(): Promise<Asked[]>;
  /** Downloads a document and notes who opened it. May return something to tell them. */
  open(p: Proof): Promise<string | void>;
  /** `told`: they were emailed. */
  decide(id: string, a: Answer): Promise<{ home: string | null; told: boolean }>;
}

const RETRY = 'That did not go through. Please try again.';
/** The invitation they followed. An emailed sign-in link opens a new tab, so it is kept in this browser until they send. */
const KEPT = 'join-invite';
const kept = { get: () => { try { return localStorage.getItem(KEPT) ?? undefined; } catch { return undefined; } }, set: (k: string) => { try { localStorage.setItem(KEPT, k); } catch {} }, clear: () => { try { localStorage.removeItem(KEPT); sessionStorage.removeItem('invite'); } catch {} } };
/** Who invited them, if anyone did. */
export async function invitation(): Promise<OpenInvite | null> {
  const now = invited.get(); if (now) kept.set(now);
  const key = now ?? kept.get(), i = key ? await store.openInvite(key).catch(() => null) : null;
  return i?.kind === 'owner' ? i : null;
}

async function rpc<T = void>(fn: string, args: object = {}): Promise<T> {
  const { data, error } = await (await sb()).rpc(fn, args);
  if (error) throw new Error(error.code === 'P0001' ? error.message : RETRY);
  return data as T;
}
async function server(path: string, method: 'GET' | 'POST' | 'DELETE', body?: BodyInit, headers = {}): Promise<Response> {
  const { data } = await (await sb()).auth.getSession();
  const r = await fetch(path, { method, body, cache: 'no-store', headers: { authorization: `Bearer ${data.session?.access_token ?? ''}`, ...headers } }).catch(() => { throw new Error(RETRY); });
  if (!r.ok) throw new Error((await r.json().catch(() => null) as { error?: string } | null)?.error ?? RETRY);
  return r;
}
/** The same checks our server makes, so a wrong file is refused before it travels. */
async function check(file: File) {
  if (file.size > MAX_PROOF) throw new Error('That file is too big. A photo of the page works too.');
  const type = proofType(new Uint8Array(await file.slice(0, 8).arrayBuffer()));
  if (!type) throw new Error('We cannot open that kind of file. Take a photo of the page with your phone, or use a PDF.');
  return type;
}

const remote: JoiningStore = {
  demo: false,
  async load() {
    const { data } = await (await sb()).auth.getSession();
    return data.session && { email: data.session.user.email ?? '', ...await rpc<Omit<Joined, 'email'>>('my_application') };
  },
  google: () => store.signInWithGoogle('/join'),
  emailLink: email => store.emailLink(email, '/join'),
  out: () => store.signOut(),
  save: a => rpc('save_application', { p: a }),
  async upload(file) { await check(file); await server('/api/join/proof', 'POST', file, { 'x-name': encodeURIComponent(file.name.slice(0, 120)), 'content-type': 'application/octet-stream' }); },
  async drop(id) { await server(`/api/join/proof?id=${id}`, 'DELETE'); },
  agreed: () => store.agreed(), agree: () => store.agree(),
  async send() { await server('/api/join', 'POST', JSON.stringify({ invite: kept.get() })); kept.clear(); },
  withdraw: () => rpc('withdraw_application'),
  greet: () => rpc('greet'),
  async list() {
    const { data, error } = await (await sb()).from('applications').select('*,proofs(id,name,type,size)').neq('status', 'note').order('sent_at');
    if (error) throw new Error(RETRY);
    return data as Asked[];
  },
  async open(p) {
    const url = URL.createObjectURL(await (await server(`/api/join/proof?id=${p.id}`, 'GET')).blob()), a = document.createElement('a');
    a.href = url; a.download = p.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  decide: async (id, a) => await (await server('/api/join/decide', 'POST', JSON.stringify({ id, ...a }), { 'content-type': 'application/json' })).json() as { home: string | null; told: boolean },
};

/** The preview: one made-up applicant at /join, and another already waiting for an answer. Files are never kept, only their names. */
interface Sample { signed: boolean; list: Asked[]; greeted: string[]; agreed?: boolean }
const KEY = 'homes-demo-joining', ME = 'applicant@example.com';
let mem: Sample | undefined;
const now = () => new Date().toISOString();
const start = (id: string, email: string): Asked => ({ id, email, name: '', partner: '', property: '', unit: '', wants: '', note: '', status: 'draft', reply: '', invited_by: '', sent_at: null, seen_by: null, seen_at: null, decided_by: null, decided_at: null, proofs: [] });
const load = (): Sample => {
  if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch {} }
  return mem ??= { signed: false, greeted: [], list: [{ ...start('sample', 'mara@example.com'), name: 'Mara Sample', partner: 'Jon Sample', property: PROPERTIES.at(-1)!.id, unit: 'Sample 2', wants: 'both', note: 'We are here most of the winter and would like it to be enjoyed when we are not.', status: 'sent', sent_at: now(),
    proofs: [{ id: 'sample-file', name: 'sample-property-tax.pdf', type: 'application/pdf', size: 184000 }] }] };
};
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };
const mine = () => load().list.find(a => a.email === ME);
const changing = () => { const a = mine(); if (!a) throw new Error('Please start with your name.'); if (a.status !== 'draft' && a.status !== 'more') throw new Error('Your application is with us now, so it cannot be changed.'); return a; };

const demo: JoiningStore = {
  demo: true,
  async load() {
    const d = load(), a = mine(); if (!d.signed) return null;
    const home = a?.status === 'approved' ? (await store.owners()).find(o => o.email === ME)?.home ?? null : null;
    return structuredClone({ email: ME, owner: !!home, application: a ? { ...a, home, greeted: d.greeted.includes(a.id), seen: !!a.seen_at } satisfies Joining : null });
  },
  async google() { load().signed = true; keep(); }, async emailLink() { load().signed = true; keep(); }, async out() { load().signed = false; keep(); },
  async save(a) { const d = load(); if (!mine()) d.list.push(start('mine-' + Date.now(), ME)); Object.assign(changing(), a); keep(); },
  async upload(file) {
    const a = changing(), type = await check(file);
    if (a.proofs.length >= MAX_PROOFS) throw new Error('That is four files already. Remove one first.');
    a.proofs.push({ id: String(Date.now()), name: file.name.slice(0, 120), type, size: file.size }); a.seen_at = a.seen_by = null; keep();
  },
  async drop(id) { const a = changing(); a.proofs = a.proofs.filter(p => p.id !== id); keep(); },
  async agreed() { return !!load().agreed; }, async agree() { load().agreed = true; keep(); },
  async send() { const i = await invitation(), a = changing(); Object.assign(a, { status: 'sent', sent_at: now(), invited_by: a.invited_by || (i?.sender ?? '') }); keep(); kept.clear(); },
  async withdraw() { const d = load(); d.list = d.list.filter(a => a.email !== ME); d.agreed = false; keep(); },
  async greet() { load().greeted.push(mine()!.id); keep(); },
  async list() { return structuredClone(load().list.filter(a => a.status !== 'draft')); },
  async open(p) { const a = load().list.find(a => a.proofs.some(x => x.id === p.id)); if (a) { a.seen_by = 'you@example.com'; a.seen_at = now(); keep(); } return 'In this preview files are not kept, so there is nothing to open. It is noted as seen.'; },
  async decide(id, { what, note, name, slug }) {
    const a = load().list.find(a => a.id === id)!;
    if (what === 'more') { Object.assign(a, { status: 'more', reply: note }); keep(); return { home: null, told: false }; }
    let home: string | null = null;
    if (what === 'approve') {
      if (!a.seen_at) throw new Error('Open their document first.');
      home = await store.addHome(name, slug);
      const h = (await store.homes()).find(h => h.id === home)!;
      await store.saveHome(home, { data: { ...h.data, ...(a.wants === 'community' ? { stayOnly: true } : {}), home: { ...h.data.home, property: a.property as typeof PROPERTIES[number]['id'] } } });
      await store.addOwner({ home, email: a.email });
    }
    Object.assign(a, { status: what === 'approve' ? 'approved' : 'declined', reply: note, decided_by: 'you@example.com', decided_at: now(), proofs: [] }); keep();
    return { home, told: false };
  },
};

export const joining: JoiningStore = process.env.NEXT_PUBLIC_SUPABASE_URL ? remote : demo;
/** A first name for their home, which a Superadmin or the owner changes later. Never the unit. */
export const homeName = (a: JoinInput) => `${firstNames(a)}’s home`.slice(0, 60);
