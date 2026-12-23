import type { Advisor, Guide } from './types.ts';

/** The invitation someone followed here, remembered for this visit so their request is linked to it. */
type Kept = { home: string; in: string; out: string; until: string };
export const invited = { get: () => { try { return sessionStorage.getItem('invite') ?? undefined; } catch { return undefined; } }, set: (key: string) => { try { sessionStorage.setItem('invite', key); } catch {} },
  /** Dates kept for this guest alone, which look taken to everyone else. */
  keep: (k: Kept | null) => { try { if (k) sessionStorage.setItem('invite-dates', JSON.stringify(k)); else sessionStorage.removeItem('invite-dates'); } catch {} },
  kept: (home: string): Kept | null => { try { const k = JSON.parse(sessionStorage.getItem('invite-dates') ?? 'null') as Kept | null; return k?.home === home ? k : null; } catch { return null; } } };
/** A travel advisor booking for a client, remembered for this visit. */
export const advising = { get: (): Advisor | undefined => { try { return JSON.parse(sessionStorage.getItem('advisor') ?? 'null') ?? undefined; } catch { return undefined; } }, set: (a?: Advisor) => { try { if (a) sessionStorage.setItem('advisor', JSON.stringify(a)); else sessionStorage.removeItem('advisor'); } catch {} } };
export const EMPTY_GUIDE: Guide = { address: '', entry: '', wifi: '', help: '', tips: '' };
