// One data interface for the site and admin: Supabase when connected, this browser when not.
{
  const P = PRICING, demo = !SITE.supabaseUrl, KEY = 'casa-demo-3', D = n => P.add(P.today(), n);
  const uid = () => crypto.randomUUID?.() ?? 'x' + Math.random().toString(36).slice(2) + Date.now();
  const fail = e => { throw new Error(e.code === '23P01' || /no_double_booking/.test(e.message) ? 'Those dates overlap another stay.' : e.message); };
  let mem;
  const seed = () => {
    const S = structuredClone(SITE.demo);
    const ch = [
      ['Airbnb', 'calendar', 16, true, 'Widest reach. The 16% is the Mexico host fee.'],
      ['Vrbo', 'calendar', 12, true, 'Families and groups. Guests also pay Vrbo a service fee.'],
      ['Booking.com', 'calendar', 15, false, 'International guests. Around 15%; your agreement sets the exact rate.'],
      ['Plum Guide', 'calendar', 16.5, false, 'Vetted, design-led homes. Also a one-time $400 onboarding fee.'],
      ['Houfy', 'calendar', 0, false, 'No commission and a small audience. You take the payment.'],
      ['Furnished Finder', 'calendar', 0, false, 'Stays of 30 days or more. $199 a year instead of a commission.'],
      ['Google', 'manual', 0, false, 'Free listings in Search and Maps, only through an approved booking partner.'],
      ['Marriott Homes & Villas', 'manual', 15, false, 'Premium guests. Only through an approved management company.'],
      ['Craigslist', 'manual', 0, false, 'Free, with a high scam risk. Send people to this site to book.'],
      ['1 Homes', 'calendar', null, true, 'Add the fee from your rental agreement.']]
      .map(([name, kind, fee, live, note], i) => ({ id: 'c' + i, name, kind, fee, live, note, listing_url: '', import_url: '', export_key: 'sample-key-' + i, last_sync: null, last_error: '', sort: i }));
    const b = (status, a, n, name, channel, paid, message = '') => {
      const total = status === 'blocked' ? 0 : P.quote({ ...S, minNights: 1, seasons: S.seasons.map(s => ({ ...s, minNights: 1 })) }, D(a), D(a + n), 4).total;
      return { id: uid(), status, checkin: D(a), checkout: D(a + n), guests: 4, name, email: status === 'blocked' ? '' : name.split(' ')[0].toLowerCase() + '@example.com', phone: '', message, notes: '', total, paid: paid ? total : 0, channel, fee_pct: ch.find(c => c.id === channel)?.fee ?? 0, created_at: new Date().toISOString() };
    };
    return { settings: S, channels: ch, bookings: [
      b('confirmed', 9, 6, 'Dana Whitlock', null, true), b('confirmed', 19, 7, 'Airbnb guest', 'c0', true), b('blocked', 31, 5, 'Owner stay', null),
      b('confirmed', 44, 8, 'Vrbo guest', 'c1', true), b('request', 58, 7, 'Priya Raman', null, false, 'Two couples and a toddler. Is there a crib?'), b('request', 62, 6, 'Tom Okafor', null, false) ] };
  };
  const load = () => { if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY)); } catch {} mem ??= seed(); } return mem; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };
  const taken = s => ['hold', 'confirmed', 'blocked'].includes(s);
  const clash = b => { if (taken(b.status) && P.overlaps(b.checkin, b.checkout, load().bookings.filter(x => x.id !== b.id && taken(x.status)).map(x => ({ start: x.checkin, end: x.checkout })))) throw new Error('Those dates overlap another stay.'); };

  const local = {
    demo,
    async getSite() { const d = load(); return { settings: d.settings, blocks: d.bookings.filter(b => taken(b.status)).map(b => ({ start: b.checkin, end: b.checkout })) }; },
    async request(r) {
      const d = load(), q = P.quote(d.settings, r.checkin, r.checkout, r.guests);
      if (q.error) throw new Error(q.error);
      d.bookings.push({ id: uid(), status: 'request', notes: '', paid: 0, channel: null, fee_pct: 0, total: q.total, created_at: new Date().toISOString(), ...r }); save();
      return { total: q.total };
    },
    async session() { return true; }, async signIn() {}, async signOut() {},
    async list() { return structuredClone(load().bookings); },
    async update(id, p) { const d = load(), i = d.bookings.findIndex(b => b.id === id), n = { ...d.bookings[i], ...p }; clash(n); d.bookings[i] = n; save(); },
    async insert(b) { const n = { id: uid(), message: '', created_at: new Date().toISOString(), channel: null, ...b }; clash(n); load().bookings.push(n); save(); },
    async saveSettings(s) { load().settings = s; save(); },
    async channels() { return structuredClone(load().channels); },
    async updateChannel(id, p) { Object.assign(load().channels.find(c => c.id === id), p); save(); },
    async addChannel(name) { const d = load(); if (d.channels.some(c => c.name.toLowerCase() === name.toLowerCase())) throw new Error('That channel is already here.'); d.channels.push({ id: uid(), name, kind: 'calendar', note: '', fee: null, live: false, listing_url: '', import_url: '', export_key: uid(), last_sync: null, last_error: '', sort: d.channels.length }); save(); },
    async sync() { throw new Error('Calendar sync starts once Supabase is connected.'); },
    exportUrl: c => `https://your-project.supabase.co/functions/v1/calendar?key=${c.export_key}`,
  };

  let client;
  const sb = () => client ??= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js';
    s.onload = () => ok(supabase.createClient(SITE.supabaseUrl, SITE.supabaseKey)); s.onerror = () => { client = null; no(new Error('Could not connect. Check your connection and try again.')); };
    document.head.append(s);
  });
  const run = async f => { const { data, error } = await f(await sb()); if (error) fail(error); return data; };
  const one = async f => { if (!(await run(c => f(c).select('id'))).length) throw new Error('Nothing was saved. Sign in again.'); };
  // functions.invoke hides the body of an error answer; read it so the guest sees the reason.
  const call = async (name, body) => { const { data, error } = await (await sb()).functions.invoke(name, { body }); if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? 'That did not go through. Please try again.'); return data; };
  const remote = {
    demo,
    getSite: () => run(c => c.rpc('get_site')),
    async request(r) {
      if ((await this.getSite()).settings.instantBook) return call('checkout', r);
      return run(c => c.rpc('request_stay', { p_in: r.checkin, p_out: r.checkout, p_guests: r.guests, p_name: r.name, p_email: r.email, p_phone: r.phone, p_message: r.message }));
    },
    async session() { const { data } = await (await sb()).auth.getSession(); return !!data.session && await run(c => c.rpc('is_admin')); },
    async signIn(email, password) { await run(c => c.auth.signInWithPassword({ email, password })); if (!await this.session()) { await this.signOut(); throw new Error('This account is not an owner of the home.'); } },
    signOut: async () => (await sb()).auth.signOut(),
    list: () => run(c => c.from('bookings').select('*').order('checkin').limit(1000)),
    update: (id, p) => one(c => c.from('bookings').update(p).eq('id', id)),
    insert: b => one(c => c.from('bookings').insert(b)),
    saveSettings: data => one(c => c.from('settings').update({ data }).eq('id', 1)),
    channels: () => run(c => c.from('channels').select('*').order('sort').order('name')),
    updateChannel: (id, p) => one(c => c.from('channels').update(p).eq('id', id)),
    addChannel: name => one(c => c.from('channels').insert({ name, sort: 99 })),
    sync: () => call('sync', {}),
    exportUrl: c => `${SITE.supabaseUrl}/functions/v1/calendar?key=${c.export_key}`,
  };
  globalThis.STORE = demo ? local : remote;
  globalThis.esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
  globalThis.usd = n => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  globalThis.fmt = (s, o = { month: 'short', day: 'numeric' }) => new Date(s + 'T00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
}
