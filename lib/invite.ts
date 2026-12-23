import type { Advisor, Guide } from './types.ts';

/** The invitation someone followed here, remembered for this visit so their request is linked to it. */
type Kept = { home: string; in: string; out: string; from: string; until?: string | null; rate?: number | null };
export const invited = { get: () => { try { return sessionStorage.getItem('invite') ?? undefined; } catch { return undefined; } }, set: (key: string) => { try { sessionStorage.setItem('invite', key); } catch {} },
  /** The dates an owner chose for this guest. With `until` they are kept for them alone, and look taken to everyone else. */
  keep: (k: Kept | null) => { try { if (k) sessionStorage.setItem('invite-dates', JSON.stringify(k)); else sessionStorage.removeItem('invite-dates'); } catch {} },
  kept: (home: string): Kept | null => { try { const k = JSON.parse(sessionStorage.getItem('invite-dates') ?? 'null') as Kept | null; return k?.home === home ? k : null; } catch { return null; } } };
/** The owner's general link to their home ends in this. Remembered for that home only, so a stay there costs the owner no fee. */
export const OWN_LINK = '?from=owner';
export const ownLink = { note: (slug: string) => { try { if (new URLSearchParams(location.search).get('from') === 'owner') sessionStorage.setItem('own-link', slug); } catch {} }, from: (slug: string) => { try { return sessionStorage.getItem('own-link') === slug; } catch { return false; } } };
/** A travel advisor booking for a client, remembered for this visit. */
export const advising = { get: (): Advisor | undefined => { try { return JSON.parse(sessionStorage.getItem('advisor') ?? 'null') ?? undefined; } catch { return undefined; } }, set: (a?: Advisor) => { try { if (a) sessionStorage.setItem('advisor', JSON.stringify(a)); else sessionStorage.removeItem('advisor'); } catch {} } };
export const EMPTY_GUIDE: Guide = { address: '', entry: '', wifi: '', help: '', tips: '', pay: '' };
