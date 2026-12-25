import { usd } from './format.ts';

/** The ways a guest can pay an owner directly. The owner fills in a few lines and this writes the words the guest sees. No money passes through us. */
export interface Way { id: 'bank' | 'zelle' | 'venmo' | 'interac' | 'card'; name: string; about: string; /** The first line the guest reads. */ says: string; fields: { label: string; hint?: string; need?: boolean; link?: boolean }[] }
export const WAYS: Way[] = [
  { id: 'bank', name: 'Bank transfer or wire', about: 'Best for large amounts, from any country. Your guest’s bank may charge them for a wire.', says: 'Bank transfer or wire',
    fields: [{ label: 'Name on the account', need: true }, { label: 'Bank', need: true }, { label: 'Account number', need: true }, { label: 'Routing or transit number', hint: '9 digits in the US. In Canada, the transit and institution numbers', need: true }, { label: 'SWIFT code', hint: 'Only for a wire from another country' }] },
  { id: 'zelle', name: 'Zelle', about: 'For guests with a US bank. Free and fast, but banks limit how much can be sent in a day.', says: 'Zelle, from a US bank', fields: [{ label: 'Send to', hint: 'The email or phone you use for Zelle', need: true }, { label: 'Name it shows', need: true }] },
  { id: 'venmo', name: 'Venmo', about: 'For guests in the US. Venmo wants a business profile for rentals and keeps a small fee. A personal account can have the payment reversed.', says: 'Venmo, in the US', fields: [{ label: 'Send to', hint: 'Your Venmo name. It starts with @', need: true }, { label: 'Name it shows', need: true }] },
  { id: 'interac', name: 'Interac e-Transfer', about: 'For guests with a Canadian bank. It sends Canadian dollars, and banks limit how much can be sent in a day.', says: 'Interac e-Transfer, from a Canadian bank', fields: [{ label: 'Send to', hint: 'The email you use for Interac', need: true }, { label: 'Name it shows', need: true }, { label: 'Amount in Canadian dollars', hint: 'Or say how you work it out' }] },
  { id: 'card', name: 'Your own card payment link', about: 'From Stripe, Square or PayPal. They keep about 3%, and you handle refunds and disputes.', says: 'By card', fields: [{ label: 'Pay here', hint: 'Paste the link. It starts with https://', need: true, link: true }] },
];
export type Filled = Partial<Record<Way['id'], Record<string, string>>>;
export const MAX = 1200;
/** What a guest's tap on “I have sent it” writes to the owners. */
export const sentWords = (due: number) => `I have sent ${usd(due)}.`;
/** The amount in those words, or nothing. A part payment changes what is due, so the button comes back by itself. */
export const sentAmount = (t: string) => /^I have sent (\$[\d,.]*\d)\.$/.exec(t)?.[1];

const one = (t = '') => t.replace(/\s+/g, ' ').trim();
/** What the guest reads. */
export const written = (f: Filled) => WAYS.filter(w => f[w.id]).map(w => [w.says, ...w.fields.filter(x => one(f[w.id]![x.label])).map(x => `${x.label}: ${one(f[w.id]![x.label])}`)].join('\n')).join('\n\n');
/** The same words turned back into boxes. Undefined when the owner wrote their own. */
export function read(text: string): Filled | undefined {
  const out: Filled = {};
  for (const part of text.trim().split(/\n\n+/)) {
    const [first, ...lines] = part.split('\n'), w = WAYS.find(w => w.says === first);
    if (!w) return;
    out[w.id] = Object.fromEntries(lines.map(l => { const i = l.indexOf(': '); return [l.slice(0, i), l.slice(i + 2)]; }));
  }
  return written(out) === text.trim() ? out : undefined;
}
/** What stops these from being saved, in words for the owner. */
export function problem(f: Filled): string | undefined {
  for (const w of WAYS) if (f[w.id]) for (const x of w.fields) {
    const v = one(f[w.id]![x.label]);
    if (x.need && !v) return `${w.name}: please fill in “${x.label}”.`;
    if (x.link && !/^https:\/\/[^\s/]+\.[^\s/]+/.test(v)) return `${w.name}: paste the whole link. It starts with https://`;
  }
  if (written(f).length > MAX) return 'That is a little too long. Please shorten it.';
}

/** The day of a moment, where the reader is. */
export const dayOf = (at: string) => new Date(at).toLocaleDateString('en-CA');
