import type { Guide } from './types.ts';

/** The invitation someone followed here, remembered for this visit so their request is linked to it. */
export const invited = { get: () => { try { return sessionStorage.getItem('invite') ?? undefined; } catch { return undefined; } }, set: (key: string) => { try { sessionStorage.setItem('invite', key); } catch {} } };
export const EMPTY_GUIDE: Guide = { address: '', entry: '', wifi: '', help: '', tips: '' };
