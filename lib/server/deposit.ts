import 'server-only';
import { GuestError, UUID, db, failed, isTeam, reply, row, runs } from './db.ts';
import { askedDeposit, closedDeposit, stayUrl } from './email.ts';
import { stripe } from './stripe.ts';
import { homeOf } from '../site.ts';
import { usd } from '../format.ts';
import type { Booking, GuestStay, HomeRow } from '../types.ts';

const words = (n: number) => `Your card is also kept for damage, up to ${usd(n)}. Nothing is charged for that unless something is damaged, and you are told why first.`;
/** Added to a payment, so one visit to the card page both pays and keeps the card. */
export const cardKept = (n: number): Record<string, string> => n > 0 ? { customer_creation: 'always', 'payment_intent_data[setup_future_usage]': 'off_session', 'custom_text[submit][message]': words(n), 'metadata[deposit]': '1' } : {};

interface Kept { client_reference_id: string; customer: string; payment_intent: string | null; setup_intent: string | null }
/** Remembers which card, by Stripe's own name for it. */
export async function keep(s: Kept) {
  const { payment_method: method } = await stripe<{ payment_method: string | null }>(s.setup_intent ? `setup_intents/${s.setup_intent}` : `payment_intents/${s.payment_intent}`);
  if (method) await db('rpc/save_card', 'POST', { p_booking: s.client_reference_id, p_customer: s.customer, p_method: method });
}

/** A guest who paid another way adds a card for the deposit. Nothing is charged. */
export async function card(req: Request) {
  try {
    const { key } = await req.json() as { key?: string }, s = UUID.test(String(key)) ? await db<GuestStay | null>('rpc/guest_stay', 'POST', { p_key: key }) : null;
    if (s?.deposit?.card !== 'needed') throw new GuestError('No card is needed here. Refresh the page to see where things stand.');
    const b = (await db<Booking[]>(`bookings?guest_key=eq.${key}&select=*`, 'GET'))[0];
    const customer = (await stripe<{ id: string }>('customers', { ...(b.email && { email: b.email }), 'metadata[booking]': b.id }, `deposit-guest-${b.id}-${b.email}`)).id;
    const r = await stripe<{ url: string }>('checkout/sessions', { mode: 'setup', customer, currency: 'usd', client_reference_id: b.id, 'payment_method_types[0]': 'card', 'metadata[deposit]': '1', 'custom_text[submit][message]': words(Number(b.deposit)),
      success_url: `${stayUrl(b.guest_key)}?card=1`, cancel_url: stayUrl(b.guest_key) });
    return reply({ url: r.url });
  } catch (e) { return failed(e, 'The card page did not open. Please try again. Nothing has been charged.'); }
}

/** An owner asked. The database has already checked and saved it; this tells the guest and us. */
export async function told(req: Request) {
  const { id } = await req.json().catch(() => ({})) as { id?: string }, b = await row<Booking>('bookings', id);
  if (!b || !(await runs(req, b.home))) return reply({ error: 'Sign in as an owner of this home first.' }, 403);
  return reply({ sent: await askedDeposit(b.id) });
}

interface Row { booking: string; customer: string; method: string; asked: number | null; answered_at: string | null }
interface Intent { id: string; status: string; amount: number; metadata: { deposit?: string } }
/** Ours alone: charge the kept card, or say no with an amount of 0. */
export async function close(req: Request) {
  if (!(await isTeam(req))) return reply({ error: 'Only our team can decide this.' }, 403);
  const { id, amount, answer } = await req.json().catch(() => ({})) as { id?: string; amount?: number; answer?: string };
  try {
    const b = await row<Booking>('bookings', id), d = b && (await db<Row[]>(`deposits?booking=eq.${b.id}&select=*`, 'GET'))[0], n = Math.round(Number(amount) * 100), say = String(answer ?? '').trim();
    if (!b || !d?.asked || d.answered_at) throw new GuestError('There is nothing left to answer here.');
    if (!(n >= 0) || n > Math.round(Number(d.asked) * 100) || (n > 0 && n < 100)) throw new GuestError(`Charge up to ${usd(Number(d.asked))}, or say no.`);
    if (say.length < 3) throw new GuestError('Please say why. The guest and the owner read this.');
    let paid: Intent | undefined;
    if (n) {
      const home = await row<HomeRow>('homes', b.home);
      // Charged before but not recorded, such as a dropped connection? Record that one; never charge twice.
      paid = (await stripe<{ data: Intent[] }>(`payment_intents?customer=${d.customer}&limit=20`)).data.find(p => p.metadata.deposit === b.id && p.status === 'succeeded');
      try {
        paid ??= await stripe<Intent>('payment_intents', { amount: String(n), currency: 'usd', customer: d.customer, payment_method: d.method, off_session: 'true', confirm: 'true', description: `Damage at ${homeOf(home!.data).name}`, 'metadata[deposit]': b.id }, `deposit-${b.id}-${n}-${new Date().toISOString().slice(0, 13)}`);
      } catch (e) { console.error('Deposit not charged:', (e as Error).message); throw new GuestError('The card was refused, so nothing was charged. Try again in an hour, or write to the guest.'); }
      if (paid.status !== 'succeeded') throw new GuestError('The guest’s bank wants them to approve this, so nothing was charged. Please write to the guest.');
    }
    await db('rpc/close_deposit', 'POST', { p_booking: b.id, p_taken: paid ? paid.amount / 100 : 0, p_answer: say, p_payment: paid?.id ?? null });
    return reply({ sent: await closedDeposit(b.id) });
  } catch (e) { return failed(e, 'That did not go through. Check Stripe before you try again.'); }
}

/** Forgets cards nobody needs any more. */
export async function forget() {
  const old = await db<{ booking: string; method: string }[]>('rpc/cards_done', 'POST', {}) ?? []; let n = 0;
  for (const x of old) try {
    await stripe(`payment_methods/${x.method}/detach`, {}).catch(e => { if (!/not attached|No such/i.test((e as Error).message)) throw e; });
    await db('rpc/card_gone', 'POST', { p_booking: x.booking }); n++;
  } catch (e) { console.error('Card not removed:', (e as Error).message); }
  return n;
}
