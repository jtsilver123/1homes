import type { SupabaseClient } from '@supabase/supabase-js';
import type { Booking, Channel, Done, SiteData, StayResult, SyncResult, Task } from '../types.ts';
import { shrink } from '../image.ts';
import type { Store } from './index.ts';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
const RETRY = 'That did not go through. Please try again.';

// Only the admin needs the Supabase library, so guests never download it.
let client: Promise<SupabaseClient> | undefined;
const sb = () => client ??= import('@supabase/supabase-js').then(m => m.createClient(url, key)).catch(() => { client = undefined; throw new Error('Could not connect. Check your connection and try again.'); });

type Answer = PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
async function run<T>(f: (c: SupabaseClient) => Answer): Promise<T> {
  const { data, error } = await f(await sb());
  if (error) throw new Error(error.code === '23P01' || /no_double_booking/.test(error.message) ? 'Those dates overlap another stay.' : error.message);
  return data as T;
}
/** A write that touches no row was refused by the access rules. */
async function one(f: (c: SupabaseClient) => Answer) {
  if (!(await run<unknown[]>(f)).length) throw new Error('Nothing was saved. Sign in again.');
}
async function call<T>(path: string, headers: Record<string, string>, body: unknown): Promise<T> {
  const photo = body instanceof Blob;
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': photo ? 'image/jpeg' : 'application/json', ...headers }, body: photo ? body : JSON.stringify(body) }).catch(() => { throw new Error(RETRY); });
  const d = await r.json().catch(() => null) as { error?: string } | null;
  if (!r.ok || d === null) throw new Error(d?.error ?? RETRY);
  return d as T;
}

/** A call to our server as the signed-in owner. */
async function asOwner<T>(path: string, body: unknown, headers = {}): Promise<T> {
  const { data } = await (await sb()).auth.getSession();
  return call<T>(path, { authorization: `Bearer ${data.session?.access_token ?? ''}`, ...headers }, body);
}

export const remoteStore: Store = {
  demo: false,
  getSite: () => call<SiteData>(`${url}/rest/v1/rpc/get_site`, { apikey: key }, {}),
  async request(r, token) {
    const { settings } = await this.getSite();
    return call<StayResult>(settings.instantBook ? '/api/checkout' : '/api/request', { 'x-turnstile-token': token }, r);
  },
  async session() { const { data } = await (await sb()).auth.getSession(); return !!data.session && run<boolean>(c => c.rpc('is_admin')); },
  async signIn(email, password) {
    await run(c => c.auth.signInWithPassword({ email, password }));
    if (!await this.session()) { await this.signOut(); throw new Error('This account is not an owner of the home.'); }
  },
  async signOut() { await (await sb()).auth.signOut(); },
  list: () => run<Booking[]>(c => c.from('bookings').select('*').order('checkin', { ascending: false }).limit(1000)),
  update: (id, p) => one(c => c.from('bookings').update(p).eq('id', id).select('id')),
  insert: b => one(c => c.from('bookings').insert(b).select('id')),
  saveSettings: data => one(c => c.from('settings').update({ data }).eq('id', 1).select('id')),
  channels: () => run<Channel[]>(c => c.from('channels').select('*').order('sort').order('name')),
  updateChannel: (id, p) => one(c => c.from('channels').update(p).eq('id', id).select('id')),
  addChannel: name => one(c => c.from('channels').insert({ name, sort: 99 }).select('id')),
  tasks: () => run<Task[]>(c => c.from('tasks').select('*').order('sort')),
  done: () => run<Done[]>(c => c.from('task_done').select('booking,task').order('done_at', { ascending: false }).limit(1000)),
  addTask: t => one(c => c.from('tasks').insert(t).select('id')),
  removeTask: id => one(c => c.from('tasks').delete().eq('id', id).select('id')),
  // Ticking twice, or unticking what is already clear, is fine: both leave it as asked.
  tick: async (booking, task, on) => { await run(c => on ? c.from('task_done').upsert({ booking, task }, { ignoreDuplicates: true }) : c.from('task_done').delete().eq('booking', booking).eq('task', task)); },
  sync: () => asOwner<SyncResult[]>('/api/sync', {}),
  notify: async id => (await asOwner<{ sent: boolean }>('/api/notify', { id })).sent,
  assist: async q => (await asOwner<{ text: string }>('/api/assist', q)).text,
  uploadPhoto: async (room, file) => (await asOwner<{ url: string }>('/api/photos', await shrink(file, 2400), { 'x-room': room })).url,
};
