import type { SupabaseClient } from '@supabase/supabase-js';
import type { Link, AutoMail, StayTerms, Application, Board, Booking, Channel, Check, Cost, Official, Credit, Done, GuestStay, Guide, Helper, HomeRow, Invite, Letter, MyReview, OpenInvite, Owner, Partner, PartnerPage, Payout, Review, SiteData, StayResult, SyncResult, Task } from '../types.ts';
import type { RateRule } from '../advice.ts';
import type { Draft } from '../draft.ts';
import type { Connected, Made, Said } from '../assistants.ts';
import { shrink } from '../image.ts';
import { add, today, yearOf } from '../pricing.ts';
import { EMPTY_GUIDE, invited } from '../invite.ts';
import { RULE } from '../rules.ts';
import type { Store } from './index.ts';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
const RETRY = 'That did not go through. Please try again.';

// Only the admin needs the Supabase library, so guests never download it.
let client: Promise<SupabaseClient> | undefined;
export const sb = () => client ??= import('@supabase/supabase-js').then(m => m.createClient(url, key)).catch(() => { client = undefined; throw new Error('Could not connect. Check your connection and try again.'); });

type Answer = PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
async function run<T>(f: (c: SupabaseClient) => Answer): Promise<T> {
  const { data, error } = await f(await sb());
  if (error) throw new Error(error.code === '23P01' || /no_double_booking/.test(error.message) ? 'Some of those nights are already taken. Please choose other dates.' : error.code === '23505' ? 'That is already here.' : error.code === 'P0001' ? error.message : 'That did not save. Please try again, or write to us.');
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

/** `blank`: the function answers with nothing. */
async function ask<T>(fn: string, body: object, blank = false): Promise<T> {
  const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', cache: 'no-store', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw new Error(RETRY); });
  const d = await r.json().catch(() => null) as { code?: string; message?: string } | null;
  if (!r.ok || (d === null && !blank)) throw new Error(d?.code === 'P0001' && d.message ? d.message : RETRY);
  return d as T;
}
/** An address we are about to open for them. Never one that runs code here. */
const safe = (u: string) => { if (/^\s*(javascript|data|vbscript|blob):/i.test(u)) throw new Error('That address is not safe to open, so nothing was opened.'); return u; };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Opens a private link. A wrong one and one that no longer exists look the same. */
const open = <T>(fn: string, k: string) => UUID.test(k) ? ask<T | null>(fn, { p_key: k }, true) : Promise.resolve(null);

export const remoteStore: Store = {
  demo: false,
  getSites: () => ask<SiteData[]>('get_sites', {}),
  async getSite(slug) {
    const r = await fetch(`${url}/rest/v1/rpc/get_site`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ p_slug: slug }) }).catch(() => null);
    if (!r?.ok) throw new Error(RETRY);
    return await r.json() as SiteData | null;
  },
  async request(r, token) {
    const site = (await this.getSites()).find(s => s.id === r.home);
    return call<StayResult>(site?.settings.instantBook ? '/api/checkout' : '/api/request', { 'x-turnstile-token': token }, { ...r, invite: invited.get() });
  },
  communityOpen: () => run<boolean>(c => c.rpc('community_open')),
  apply: async (a, token) => { await call('/api/apply', { 'x-turnstile-token': token }, { ...a, invite: invited.get() }); },
  guestStay: k => open<GuestStay>('guest_stay', k),
  guestNote: (k, t) => ask<void>('guest_note', { p_key: k, p_trip: t }, true),
  guestWithdraw: k => ask<void>('guest_withdraw', { p_key: k }, true),
  pay: async k => (await call<{ url: string }>('/api/pay', {}, { key: k })).url,
  sign: (k, name, words) => ask<void>('sign_stay', { p_key: k, p_name: name, p_words: words }, true),
  addCard: async k => (await call<{ url: string }>('/api/card', {}, { key: k })).url,
  guestWrite: async (k, text, team = false) => { await call('/api/message', {}, { key: k, text, team }); },
  guestSaw: (k, id) => ask<void>('guest_saw', { p_key: k, p_letter: id }, true),
  guestReact: (k, id, m) => ask<void>('guest_react', { p_key: k, p_letter: id, p_mark: m }, true),
  passOn: (k, sender, name) => ask<string>('pass_on', { p_key: k, p_sender: sender, p_name: name }),
  openInvite: (k, look) => run<OpenInvite | null>(c => c.rpc('open_invite', { p_key: k, p_look: !!look })),
  invites: home => run<Invite[]>(c => c.from('invites').select('*').eq('home', home).order('created_at', { ascending: false }).limit(100)),
  async invite(i, hold) {
    const [{ key: k }] = await run<{ key: string }[]>(c => c.from('invites').insert(i).select('key'));
    if (hold) try { await run(c => c.rpc('hold_for', { p_key: k, p_days: hold })); } catch (e) { await this.withdraw(k); throw e; }
    return k;
  },
  hushed: async home => (await run<{ key: string }[]>(c => c.from('hushed').select('key').eq('home', home).gte('until', today()))).map(x => x.key),
  hush: (home, k, until) => one(c => c.from('hushed').upsert({ home, key: k, until }).select('key')),
  partners: home => run<Partner[]>(c => c.from('partners').select('*').eq('home', home).order('created_at', { ascending: false })),
  addPartner: async p => (await run<Partner[]>(c => c.from('partners').insert(p).select('*')))[0],
  changePartner: (k, p) => one(c => c.from('partners').update(p).eq('key', k).select('key')),
  openPartner: k => open('open_partner', k),
  partnerPage: k => UUID.test(k) ? ask<PartnerPage | null>('partner_page', { p_page: k }, true) : Promise.resolve(null),
  withdraw: k => one(c => c.from('invites').delete().eq('key', k).select('key')),
  guide: async home => (await run<Guide[]>(c => c.from('guides').select('address,entry,wifi,help,tips,pay').eq('home', home)))[0] ?? EMPTY_GUIDE,
  saveGuide: (home, g) => one(c => c.from('guides').upsert({ home, ...g }).select('home')),
  mails: home => run<AutoMail[]>(c => c.from('mails').select('kind,body,live').eq('home', home)),
  saveMail: (home, m) => one(c => c.from('mails').upsert({ home, ...m }).select('kind')),
  async stayTerms(id) {
    const [signed, mailed, deposit] = await Promise.all([run<NonNullable<StayTerms['signed']>[]>(c => c.from('signed').select('name,words,at').eq('booking', id)), run<StayTerms['mailed']>(c => c.from('mailed').select('kind,at').eq('booking', id)),
      run<NonNullable<StayTerms['deposit']>[]>(c => c.from('deposits').select('saved_at,dropped_at,asked,why,asked_at,taken,answer,answered_at').eq('booking', id))]);
    return { signed: signed[0] ?? null, mailed, deposit: deposit[0] ?? null };
  },
  async askDeposit(id, amount, why) { await run(c => c.rpc('ask_deposit', { p_booking: id, p_amount: amount, p_why: why })); return (await asOwner<{ sent: boolean }>('/api/deposit', { id }).catch(() => ({ sent: false }))).sent; },
  closeDeposit: async (id, amount, answer) => (await asOwner<{ sent: boolean }>('/api/deposit/close', { id, amount, answer })).sent,
  applications: () => run<Application[]>(c => c.from('applications').select('*').order('created_at')),
  clearApplication: id => one(c => c.from('applications').delete().eq('id', id).select('id')),
  async me() {
    const { data } = await (await sb()).auth.getSession();
    return data.session && { email: data.session.user.email ?? '', team: await run<boolean>(c => c.rpc('is_admin')) };
  },
  async signInWithGoogle(back = '/admin') { await run(c => c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + back } })); },
  async emailLink(email, back = '/admin') { await run(c => c.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + back } })); },
  async signOut() { await (await sb()).auth.signOut(); },
  homes: () => run<HomeRow[]>(c => c.from('homes').select('*').order('created_at')),
  saveHome: (id, p) => one(c => c.from('homes').update(p).eq('id', id).select('id')),
  addHome: (name, slug) => run<string>(c => c.rpc('add_home', { p_name: name, p_slug: slug })),
  owners: async () => {
    const [list, waiting] = await Promise.all([run<Owner[]>(c => c.from('owners').select('home,email,main').order('main', { ascending: false }).order('email')), run<Pick<Owner, 'home' | 'email'>[]>(c => c.rpc('waiting_owners')).catch(() => [])]);
    return list.map(o => ({ ...o, waiting: waiting.some(w => w.home === o.home && w.email === o.email) }));
  },
  addOwner: async o => (await asOwner<{ sent: boolean }>('/api/invite', o)).sent,
  askAgain: async ({ home, email }) => (await asOwner<{ sent: boolean }>('/api/invite', { home, email, again: true })).sent,
  makeMain: o => run<void>(c => c.rpc('make_main', { p_home: o.home, p_email: o.email })),
  removeOwner: o => one(c => c.from('owners').delete().eq('home', o.home).eq('email', o.email).select('email')),
  helpers: home => run<Helper[]>(c => c.from('helpers').select('home,email').eq('home', home).order('created_at')),
  addHelper: async h => (await asOwner<{ sent: boolean }>('/api/invite', { ...h, helper: true })).sent,
  removeHelper: h => one(c => c.from('helpers').delete().eq('home', h.home).eq('email', h.email).select('email')),
  board: () => run<Board>(c => c.rpc('helper_board')),
  helperTick: (booking, task, on) => run<void>(c => c.rpc('helper_tick', { p_booking: booking, p_task: task, p_on: on })),
  async sendCheck(home, { files, note, wrong }, step) {
    const id = await run<string>(c => c.rpc('start_check', { p_home: home }));
    for (const [i, f] of files.entries()) { await asOwner('/api/check', await shrink(f, 1600), { 'x-check': id }); step?.(i + 1); }
    await asOwner('/api/check', { id, note, wrong });
  },
  checks: home => run<Check[]>(c => c.rpc('home_checks', { p_home: home })),
  myChecks: () => run<Check[]>(c => c.rpc('my_checks')),
  async checkPhoto(id) {
    const { data } = await (await sb()).auth.getSession(), r = await fetch(`/api/check?id=${id}`, { headers: { authorization: `Bearer ${data.session?.access_token ?? ''}` } }).catch(() => null);
    if (!r?.ok) throw new Error('That photo did not open.');
    return URL.createObjectURL(await r.blob());
  },
  settleCheck: (id, on) => run<void>(c => c.rpc('settle_check', { p_id: id, p_on: on })),
  dropCheck: id => run<void>(c => c.rpc('drop_check', { p_id: id })),
  myReview: k => open<MyReview>('my_review', k),
  leaveReview: async (k, first, words) => { await call('/api/review', {}, { key: k, first, words }); },
  dropReview: k => ask<void>('drop_review', { p_key: k }, true),
  reviews: home => run<Review[]>(c => { const q = c.from('reviews').select('*').order('created_at', { ascending: false }).limit(200); return home ? q.eq('home', home) : q; }),
  replyReview: (id, reply) => run<void>(c => c.rpc('reply_review', { p_id: id, p_reply: reply })),
  reportReview: (id, why) => run<void>(c => c.rpc('report_review', { p_id: id, p_why: why })),
  judgeReview: (id, remove, why = '') => run<void>(c => c.rpc('judge_review', { p_id: id, p_remove: remove, p_why: why })),
  costs: async home => (await run<Cost[]>(c => c.from('costs').select('id,home,paid_on,kind,what,amount').eq('home', home).order('paid_on', { ascending: false }).order('created_at', { ascending: false }).limit(1000))).map(c => ({ ...c, amount: Number(c.amount) })),
  official: async home => (await run<Official[]>(c => c.from('official_rates').select('id,home,checkin,checkout,nightly,service,full_price,flex,flex_service,room,seen_on,auto').eq('home', home).order('created_at', { ascending: false }).limit(200))).map(o => ({ ...o, nightly: Number(o.nightly) })),
  addOfficial: x => one(c => c.from('official_rates').insert(x).select('id')),
  checkOfficial: async home => { const r = await asOwner<{ found: number; recent?: boolean }>('/api/official', { home }); return r.recent ? null : r.found; },
  rateRule: async home => { const r = (await run<RateRule[]>(c => c.from('rate_rules').select('under,keep,floor').eq('home', home)))[0]; return r ? { ...r, under: Number(r.under) } : null; },
  saveRateRule: (home, r) => one(c => c.from('rate_rules').upsert({ home, ...r }).select('home')),
  removeOfficial: id => one(c => c.from('official_rates').delete().eq('id', id).select('id')),
  addCost: x => one(c => c.from('costs').insert(x).select('id')),
  removeCost: id => one(c => c.from('costs').delete().eq('id', id).select('id')),
  // For all homes: this year's stays and anything still ahead, and every stay paid here, since one of those may still be owed to its owner. A page at a time, so none is missed.
  async list(home) {
    const all: Booking[] = [];
    for (let page: Booking[] = [], at = 0; at === 0 || page.length === 1000; at += 1000) {
      page = await run<Booking[]>(c => { const q = c.from('my_bookings').select('*').order('checkin', { ascending: false }).order('id').range(at, at + 999); return home ? q.eq('home', home) : q.or(`checkin.gte.${yearOf(today())},checkout.gte.${add(today(), -14)},card_paid.gt.0`); });
      all.push(...page);
    }
    return all;
  },
  update: async (id, p, was) => {
    if (!was) return one(c => c.from('bookings').update(p).eq('id', id).select('id'));
    if (!(await run<{ id: string }[]>(c => c.from('bookings').update(p).eq('id', id).match(typeof was === 'string' ? { status: was } : was).select('id'))).length) throw new Error(typeof was === 'string' ? 'This was already answered. Here is how it stands now.' : 'Someone else has just marked a payment here. Look at what is left, then try again.');
  },
  settleGuest: (id, ours) => one(c => c.from('bookings').update({ sent: !ours, claim_ok: new Date().toISOString() }).eq('id', id).select('id')),
  agreed: () => run<boolean>(c => c.rpc('agreed_rule')),
  agree: () => run<void>(c => c.rpc('agree_rule', { p_words: RULE })),
  scheduleLink: (home, fresh = false) => run<string>(c => c.rpc('my_schedule_link', { p_home: home, p_fresh: fresh })),
  insert: async b => (await run<{ id: string }[]>(c => c.from('bookings').insert(b).select('id')))[0].id,
  channels: home => run<Channel[]>(c => { const q = c.from('channels').select('*').order('sort').order('name'); return home ? q.eq('home', home) : q; }),
  updateChannel: (id, p) => one(c => c.from('channels').update(p).eq('id', id).select('id')),
  addChannel: (home, name) => one(c => c.from('channels').insert({ home, name, sort: 99 }).select('id')),
  tasks: home => run<Task[]>(c => { const q = c.from('tasks').select('*').order('sort'); return home ? q.eq('home', home) : q; }),
  done: async home => (await run<Done[]>(c => { const q = c.from('task_done').select('booking,task,tasks!inner(home)').order('done_at', { ascending: false }).limit(1000); return home ? q.eq('tasks.home', home) : q; })).map(({ booking, task }) => ({ booking, task })),
  addTask: t => one(c => c.from('tasks').insert(t).select('id')),
  taskFor: (id, helper) => one(c => c.from('tasks').update({ helper }).eq('id', id).select('id')),
  removeTask: id => one(c => c.from('tasks').delete().eq('id', id).select('id')),
  // Ticking twice, or unticking what is already clear, is fine: both leave it as asked.
  tick: async (booking, task, on) => { await run(c => on ? c.from('task_done').upsert({ booking, task }, { ignoreDuplicates: true }) : c.from('task_done').delete().eq('booking', booking).eq('task', task)); },
  link: async home => (await run<Link[]>(c => c.from('links').select('home,property,room,sites,live,last_sync,last_error').eq('home', home)))[0],
  setLink: l => run<void>(c => c.rpc('set_link', { p_home: l.home, p_property: l.property, p_room: l.room, p_sites: l.sites, p_live: l.live })),
  sync: home => asOwner<SyncResult[]>('/api/sync', { home }),
  notify: async id => (await asOwner<{ sent: boolean }>('/api/notify', { id })).sent,
  write: async (id, text, auto) => (await asOwner('/api/write', { id, text, auto }) as { kept?: boolean }).kept !== false,
  talk: home => run<Letter[]>(c => { const q = c.from('letters').select('id,booking,body,sent_at,seen_at,from_guest').eq('to_team', false).order('created_at', { ascending: false }).limit(500); return home ? q.eq('home', home) : q; }),
  saw: id => run<void>(c => c.rpc('saw_letters', { p_letter: id })),
  react: (id, m) => run<void>(c => c.rpc('react', { p_letter: id, p_mark: m })),
  heard: id => run<void>(c => c.rpc('heard', { p_letter: id })),
  letters: id => run<Letter[]>(c => c.from('letters').select('id,body,sent_at,from_guest,to_team,read_at,reaction').eq('booking', id).order('created_at', { ascending: false })),
  assistants: () => run<Connected[]>(c => c.from('assistants').select('client,name,changes,created_at,used_at').order('created_at')),
  assistantChanges: home => run<Made[]>(c => c.from('assistant_asks').select('code,name,says,done_at').eq('home', home).order('done_at', { ascending: false }).limit(10)),
  letChange: (client, changes) => one(c => c.from('assistants').update({ changes }).eq('client', client).select('client')),
  async disconnect(client) {
    const { error } = await (await sb()).auth.oauth.revokeGrant({ clientId: client });
    await one(c => c.from('assistants').delete().eq('client', client).select('client')); // from here on it sees nothing
    if (error) throw new Error('It is shut out and sees nothing. If you want to connect it again later and it does not work, please tell us.');
  },
  async knock(id) {
    const { data, error } = await (await sb()).auth.oauth.getAuthorizationDetails(id);
    if (error || !data) throw new Error('This request has run out. Go back to your assistant and start again.');
    return 'authorization_id' in data ? { client: data.client.id, name: (data.client.name || 'An assistant').slice(0, 80), back: data.redirect_uri } : safe(data.redirect_url);
  },
  async letIn(id, k, changes) {
    const [was] = await run<{ changes: boolean }[]>(c => c.from('assistants').select('changes').eq('client', k.client));
    await run(c => c.from('assistants').upsert({ client: k.client, name: k.name, changes }).select('client'));
    const { data, error } = await (await sb()).auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true });
    if (error || !data) { await run(c => was ? c.from('assistants').update(was).eq('client', k.client).select('client') : c.from('assistants').delete().eq('client', k.client).select('client')); throw new Error('That did not connect. Go back to your assistant and start again.'); }
    return safe(data.redirect_url);
  },
  async turnAway(id) {
    const { data, error } = await (await sb()).auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if (error || !data) throw new Error('This request has run out, so nothing was connected. You can close this page.');
    return safe(data.redirect_url);
  },
  draft: async (home, text) => (await asOwner<{ draft: Draft }>('/api/draft', { home, text })).draft,
  assist: (home, q) => asOwner<Said>('/api/assist', { home, ...q }),
  yes: async (home, code) => { const x = await asOwner<{ text: string; guest?: string }>('/api/assist', { home, code }); return ['Done.', x.guest].filter(Boolean).join(' '); },
  uploadPhoto: async (home, file) => (await asOwner<{ url: string }>('/api/photos', await shrink(file, 1800), { 'x-home': home })).url,
  creditTerms: async () => { const [t] = await run<{ amount: number | null }[]>(c => c.from('credit_terms').select('amount')); return t?.amount == null ? null : Number(t.amount); },
  setCreditTerms: amount => one(c => c.from('credit_terms').update({ amount }).eq('one', true).select('amount')),
  credits: home => run<Credit[]>(c => c.from('credits').select('*').eq('home', home).order('created_at', { ascending: false }).limit(500)),
  async payouts(home) {
    const all: Payout[] = [];
    for (let page: Payout[] = [], at = 0; at === 0 || page.length === 1000; at += 1000) {
      page = await run<Payout[]>(c => { const q = c.from('payouts').select('*').order('created_at', { ascending: false }).order('booking').range(at, at + 999); return home ? q.eq('home', home) : q; });
      all.push(...page);
    }
    return all;
  },
  payOwner: async booking => { await asOwner('/api/payout', { booking }); },
  bankSession: async (home, country) => (await asOwner<{ secret: string }>('/api/bank', { home, country })).secret,
  bankReady: async home => (await asOwner<{ ready: boolean }>('/api/bank', { home, check: true })).ready,
};
