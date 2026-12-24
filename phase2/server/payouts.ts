import 'server-only';
import { db, isTeam, leads, refused, reply, row } from '../../lib/server/db.ts';
import { stripe } from '../../lib/server/stripe.ts';
import { fmt } from '../../lib/format.ts';
import { today } from '../../lib/pricing.ts';
import type { Booking, HomeRow, Payout } from '../../lib/types.ts';

const problem = (e: unknown, message: string) => { console.error(message, (e as Error).message); return reply({ error: message }, 502); };

/** Asks Stripe whether this home's bank can be paid, and remembers the answer. */
async function bankReady(h: HomeRow) {
  const a = await stripe<{ payouts_enabled: boolean; capabilities?: { transfers?: string } }>(`accounts/${h.stripe_account}`), ready = a.payouts_enabled && a.capabilities?.transfers === 'active';
  if (ready !== h.payouts_on) await db(`homes?id=eq.${h.id}`, 'PATCH', { payouts_on: ready });
  return ready;
}

/** Opens Stripe's bank forms inside our admin. We never see or keep bank or identity details. */
export async function bank(req: Request) {
  const b = await req.json().catch(() => ({})) as { home?: string; country?: string; check?: boolean };
  if (!(await leads(req, b.home))) return reply({ error: 'Only the main owner looks after the bank.' }, 403);
  try {
    const h = await row<HomeRow>('homes', b.home);
    if (!h) return refused();
    if (b.check) {
      if (!h.stripe_account) return reply({ ready: false });
      return reply({ ready: await bankReady(h) });
    }
    let account = h.stripe_account;
    if (!account) {
      if (b.country !== 'US' && b.country !== 'CA') return reply({ error: 'Choose the country your bank is in.' }, 400);
      // A new main owner must never be handed the last one's account, so the key names whose bank it is.
      const [who] = await db<{ email: string }[]>(`owners?home=eq.${h.id}&main=is.true&select=email`, 'GET'), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(who?.email ?? 'us')));
      account = (await stripe<{ id: string }>('accounts', {
        country: b.country, 'controller[stripe_dashboard][type]': 'express', 'controller[fees][payer]': 'application', 'controller[losses][payments]': 'application',
        'capabilities[transfers][requested]': 'true', 'metadata[home]': h.id,
      }, `account-${h.id}-${b.country}-${[...hash.slice(0, 12)].map(x => x.toString(16).padStart(2, '0')).join('')}`)).id;
      await db(`homes?id=eq.${h.id}`, 'PATCH', { stripe_account: account });
    }
    const on = Object.fromEntries(['account_onboarding', 'account_management', 'payouts', 'notification_banner'].map(c => [`components[${c}][enabled]`, 'true']));
    return reply({ secret: (await stripe<{ client_secret: string }>('account_sessions', { account, ...on })).client_secret });
  } catch (e) { return problem(e, 'Bank setup did not open. Please try again.'); }
}

interface Paid { payment_intent?: { latest_charge?: { id: string; amount: number; amount_refunded: number; disputed: boolean; balance_transaction?: { fee: number; currency: string } } } }
interface Sent { id: string; amount: number; metadata: { gross?: string; card_fee?: string; our_fee?: string; credit?: string } }

/** Sends an owner their share of one stay: what the guest paid, less Stripe's charge and our fee. Ours to press, once the guest has arrived. */
export async function pay(req: Request) {
  if (!(await isTeam(req))) return reply({ error: 'Only our team can pay owners.' }, 403);
  const { booking } = await req.json().catch(() => ({})) as { booking?: string };
  try {
    const b = await row<Booking & { stripe_session: string | null; real_in: string | null }>('bookings', booking), h = b && await row<HomeRow>('homes', b.home);
    const no = (error: string) => reply({ error }, 409);
    if (!b || !h) return no('That stay was not found.');
    if (h.data.ours) return no('This money is already in your own Stripe account, so there is nothing to send.');
    if (b.status !== 'confirmed' || !(Number(b.card_paid) > 0) || !b.stripe_session) return no('Only a confirmed stay paid for here can be paid out.');
    if (b.checkin > today()) return no(`This can be paid once the guest arrives on ${fmt(b.checkin)}.`);
    if (b.real_in && b.real_in > today()) return no(`The arrival date was moved to a day that had passed. This can be paid from ${fmt(b.real_in)}, the day first booked.`);
    if (!h.stripe_account || !(h.payouts_on || await bankReady(h))) return no('The owner has not finished connecting a bank.');
    if ((await db<Payout[]>(`payouts?booking=eq.${b.id}&select=booking`, 'GET')).length) return no('This stay has already been paid out.');

    // Sent before but not recorded, such as a dropped connection? Record that one; never send twice.
    const group = `stay-${b.id}`;
    if ((await db<unknown[]>(`payments?booking=eq.${b.id}&select=session`, 'GET'))?.length > 1) return no('This guest paid more than once. Refund the extra payment and settle this one in Stripe.');
    let sent = (await stripe<{ data: Sent[] }>(`transfers?transfer_group=${group}&limit=1`)).data[0];
    if (!sent) {
      const c = (await stripe<Paid>(`checkout/sessions/${b.stripe_session}?expand[]=payment_intent.latest_charge.balance_transaction`)).payment_intent?.latest_charge;
      if (!c?.balance_transaction) return no('Stripe has not finished processing this payment. Try again later.');
      if (c.disputed) return no('The guest has disputed this payment. Settle that in Stripe first.');
      if (c.balance_transaction.currency !== 'usd') return no('This payment did not settle in US dollars, so pay it in Stripe.');
      const gross = c.amount - c.amount_refunded, card = c.balance_transaction.fee, fee = Math.round(gross * Number(b.our_pct) / 100);
      if (gross - card - fee <= 0) return no('Nothing is left to pay after refunds and fees.');
      // Credit the owner has with us covers our fee first, until it is used up.
      const credit = fee > 0 ? Math.round(Number(await db<number>('rpc/take_credit', 'POST', { p_booking: b.id, p_fee: fee / 100 }) ?? 0) * 100) : 0, ours = fee - credit, net = gross - card - ours;
      sent = await stripe<Sent>('transfers', {
        amount: String(net), currency: 'usd', destination: h.stripe_account, source_transaction: c.id, transfer_group: group,
        'metadata[gross]': String(gross), 'metadata[card_fee]': String(card), 'metadata[our_fee]': String(ours), 'metadata[credit]': String(credit),
      }, group);
    }
    const usd = (cents: unknown) => Number(cents) / 100, m = sent.metadata;
    await db('payouts', 'POST', { booking: b.id, home: b.home, gross: usd(m.gross), card_fee: usd(m.card_fee), our_fee: usd(m.our_fee), credit: usd(m.credit ?? 0), net: usd(sent.amount), transfer: sent.id });
    return reply({ paid: true });
  } catch (e) { return problem(e, 'The payout did not go through. Check Stripe, then try again.'); }
}
