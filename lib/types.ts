import type { Mark } from './talk.ts';
import type { PropertyId } from './properties.ts';
/** One photo with the words beside it. The first is the cover. */
export interface Shot { id: string; name: string; text: string; src: string }
/** What guests read about a home. Blank text and zero counts are left off the page. */
export interface Home {
  /** Where the home is, from lib/properties.ts. Sets the look of the owner's side. */
  property?: PropertyId;
  name: string; area: string; headline: string; tagline: string; intro: string;
  bedrooms: number; bedCount: number; bathrooms: number; sqft: number;
  beds: string; inside: string;
  /** For a condo: the building it is in. `amenities` are the building's or property's, shared with others. */
  building: string; amenities: string;
  placeTitle: string; placeText: string; nearby: string; gettingHere: string;
  arrival: string; rules: string; photos: Shot[];
  /** The people who own it, in their own words. First names only. Kept in the database, never in this public code. */
  hosts?: string; hostPhoto?: string;
  /** The heading above their words. Empty means "Meet your hosts". */
  hostsTitle?: string;
  /** Restaurants and places the owners love, one a line: "Name: why". */
  loved?: string;
  /** Its floor plan in lib/plans.ts, once we have drawn one. */
  plan?: string;
}
export interface Season { name: string; from: string; to: string; rate: number; minNights: number }
export interface Settings {
  baseRate: number; cleaningFee: number; taxRate: number; minNights: number; maxGuests: number; maxAdvanceDays: number;
  seasons: Season[]; cancellation: string; contactEmail: string; instantBook: boolean; sample: boolean;
  home?: Partial<Home>;
  /** Guests can pay by card on their own page once approved. Ours to switch on. */
  payOnline?: boolean;
  /** Commission for travel advisors, as a share of the nights. None when blank or 0. */
  advisorPct?: number;
  /** The non-refundable rate: a whole % off the nights for a guest who gives up their refund. None when blank or 0. */
  noRefund?: number;
  /** Every stay is non-refundable, at the usual price. */
  noRefundOnly?: boolean;
  /** Guests see no prices. The owner sends one with their yes. */
  askPrice?: boolean;
  /** The fewest days between asking and arriving, and how many days a guest has to pay after a yes. None when blank or 0. */
  notice?: number; payDays?: number;
  /** What a guest signs before they pay and arrive. */
  agreement?: { text: string; live: boolean };
  /** The most a guest's card may be charged for damage. None when blank or 0. */
  deposit?: number;
  /** The owner joined for the community only, so nothing asks them to get the home ready to rent. */
  stayOnly?: boolean;
  /** This home belongs to us, so card payments are already ours: no fee and no payouts. Only we can set it. */
  ours?: boolean;
}
export interface Block { start: string; end: string }
/** A home as any visitor may see it. */
export interface SiteData { id: string; slug: string; settings: Settings; blocks: Block[]; reviews: GuestWords[] }
/** What a guest said, as everyone sees it. `month` is 2026-03. */
export interface GuestWords { first: string; month: string; words: string; reply: string }

export type Status = 'request' | 'hold' | 'confirmed' | 'blocked' | 'declined' | 'cancelled' | 'expired' | 'conflict';
export interface Booking {
  id: string; home: string; status: Status; checkin: string; checkout: string; guests: number | null;
  name: string; email: string; phone: string; message: string; notes: string;
  total: number; paid: number; channel: string | null; uid?: string | null; fee_pct: number; our_pct: number; card_paid: number; /** We sent a cancelled stay's card payment back. */ refunded_at?: string | null; created_at: string; alerted_at?: string | null;
  /** Opens the guest's own page. */
  guest_key: string; trip: Partial<Trip>; invite?: string | null; withdrawn?: boolean;
  /** The owner brought this guest, so we take no fee. Only the database sets it. */
  sent?: boolean;
  /** Typed in by an owner or read from a booking site, so no guest here can review it. Only the database sets it. */
  typed?: boolean;
  /** We found this guest and they have not paid yet, so their email and phone are left out for owners. */
  hidden?: boolean;
  /** We introduced this guest before. `flag`: only for us to look at, with no fee. Only the database sets it. */
  claim?: { why: 'email' | 'phone' | 'name' | 'dates'; since: string; until: string; flag?: boolean } | null;
  /** One of us looked and decided. */ claim_ok?: string | null;
  /** Dates kept for one invited guest until `hold_until`. */
  held?: boolean; hold_until?: string | null;
  /** Given by the owners, with nothing to pay. */
  gift?: Partial<Gift>;
  advisor?: Partial<Advisor>; advisor_fee?: number; advisor_paid?: string | null;
  /** The partner link they came through, and its share when they asked. Only the database sets these. */
  partner?: string | null; partner_pct?: number | null; partner_name?: string | null;
  /** They took the non-refundable rate. Fixed when they booked. */ no_refund?: boolean;
  /** The cancellation terms they booked on. */ terms?: string;
  /** The day to pay by, set by the database when an owner says yes. */ pay_by?: string | null;
  /** Both fixed when they booked. */
  needs_sign?: boolean; deposit?: number;
  /** What the booking site said it was worth. */ direct_price?: number | null;
}
export interface Gift { from: string; note: string }
/** A travel advisor booking for a client. */
export interface Advisor { name: string; agency: string; /** Their own rate, when they came from their partner page. Only to show them. */ pct?: number }
/** Someone who sends the owner guests. `key` is in the link they share, `page` in the one to their own page. */
export interface PartnerInput { home: string; name: string; agency: string; pct: number }
export interface Partner extends PartnerInput { key: string; page: string; opened: number; ended_at: string | null; created_at: string }
/** Their own page. It never says who a guest is. */
export interface PartnerPage { key: string; name: string; agency: string; pct: number; opened: number; today: string; on: boolean; slug: string | null; email: string | null; home: { name: string; photo?: string }; stays: { checkin: string; checkout: string; status: Status; pct: number; fee: number | null; paid: string | null }[] }
/** What a guest tells the owners before they arrive. */
export interface Trip { arriving: string; occasion: string; wishes: string }
/** Private notes for guests with a confirmed stay, shown from a week before arrival. */
export interface Guide { address: string; entry: string; wifi: string; help: string; tips: string; /** How the owner's own guests pay them. Only the main owner writes it. */ pay: string }
/** A stay as the guest sees it. Money is left out for stays booked on another platform. */
export interface GuestStay {
  status: Status; checkin: string; checkout: string; guests: number | null; today: string; name: string; direct: boolean; total: number | null; paid: number | null;
  trip: Partial<Trip>; slug: string | null; home: Partial<Home>; email: string; /** The terms they booked on. */ cancellation: string; no_refund: boolean; /** Null when there is no date, or nothing left to pay. */ pay_by: string | null; opens: string; guide: Omit<Guide, 'pay'> | null;
  /** The owner's own guest, who pays the owner and not us. `pay` is how, in the owner's words, until the stay is paid. */ theirs: boolean; pay: string;
  /** They can pay by card here, pass the home on, and come back the same week next year. */
  /** They took their own request back. */ withdrawn: boolean;
  /** Booked here and not paid in full, so how to get in is held back. */ locked: boolean;
  /** To sign when `name` is empty, else as they signed it. `who` is the name ready to sign with. */ agreement: { text: string; name: string; who?: string; at: string | null } | null;
  /** `owner`: the owners arrange it with them. `needed`: they still have to add a card. */ deposit: { amount: number; card: 'owner' | 'needed' | 'saved' | 'gone'; asked: number | null; why: string; taken: number | null; answer: string } | null;
  /** They can write to the owners from their page. */ write: boolean; /** Neither side sees the other's contact details yet. */ hidden?: boolean; /** What they wrote when they asked for the dates. */ asked?: { body: string; at: string } | null; /** They found the home here, and pay by card on their page. */ found: boolean; /** What both sides wrote, newest first. */ said: { id?: string; read?: boolean; reaction?: Mark | ''; body: string; at: string; team?: boolean; /** The owners wrote it. */ ours?: boolean }[];
  gift: Gift | null; payable: boolean; share: boolean; again: { in: string; out: string } | null;
}
export interface InviteInput { kind: 'guest' | 'owner'; home: string; sender: string; name: string; note: string; checkin: string | null; checkout: string | null; /** The owner's own nightly rate for exactly these dates. */ rate?: number | null }
export interface Invite extends InviteInput { key: string; credit?: number | null; from_stay?: string | null; opened_at: string | null; used_at: string | null; created_at: string }
/** An invitation as the person invited sees it. */
export interface OpenInvite { kind: 'guest' | 'owner'; sender: string; name: string; note: string; checkin: string | null; checkout: string | null; rate?: number | null; slug: string; home: { name: string; photo?: string } | null; /** The last day these dates are kept for them. */ held: string | null }
export type BookingInput = Omit<Booking, 'partner' | 'partner_pct' | 'partner_name' | 'direct_price' | 'terms' | 'pay_by' | 'no_refund' | 'needs_sign' | 'deposit' | 'typed' | 'sent' | 'hidden' | 'claim' | 'claim_ok' | 'refunded_at' | 'guest_key' | 'trip' | 'invite' | 'id' | 'uid' | 'message' | 'our_pct' | 'card_paid' | 'created_at' | 'alerted_at'> & { refunded_at?: string | null };

export type HomeStatus = 'draft' | 'live' | 'paused';
/** A home as the people who run it see it. Owners cannot change the slug, status, fees or Stripe fields. */
export interface HomeRow {
  id: string; slug: string; status: HomeStatus; data: Settings; direct_pct: number;
  stripe_account: string | null; payouts_on: boolean; created_at: string;
}
export type HomePatch = Partial<Pick<HomeRow, 'slug' | 'status' | 'data' | 'direct_pct'>>;
/** `main`: looks after the bank and who has access. One for each home. */
export interface Owner { home: string; email: string; main: boolean; /** Added, but has not signed in yet. */ waiting?: boolean }
/** One stay's payout. net = gross - card_fee - our_fee. */
export interface Payout { booking: string; home: string; gross: number; card_fee: number; our_fee: number; /** Our fee that their credit covered. */ credit?: number; net: number; transfer: string; created_at: string }
/** One line of an owner's credit with us: given for bringing an owner in, or taken off our fee on a stay. */
export interface Credit { id: string; home: string; amount: number; name: string; booking: string | null; /** Empty until the new home's first stay is paid out. */ earned_at: string | null; created_at: string }
/** An owner asking to list a home or join the community. */
export interface Application { id: string; name: string; email: string; place: string; wants: 'rent' | 'community' | 'both'; note: string; created_at: string; invited_by: string; /** 'note': a short note from /owners. Anything else is a full application, in phase2/lib/joining.ts. */ status?: string }
/** Who is signed in. `team` is us, the superadmins. */
export interface Me { email: string; team: boolean }

export interface Channel {
  id: string; home: string; name: string; kind: 'calendar' | 'manual'; live: boolean; fee: number | null;
  listing_url: string; import_url: string; export_key: string; last_sync: string | null; last_error: string; note: string; sort: number; alerted_at?: string | null;
}
/** A home connected straight to its booking sites through Beds24. */
export interface Link { home: string; property: number; room: number; sites: string[]; live: boolean; last_sync: string | null; last_error: string }
export type ChannelInput = Partial<Pick<Channel, 'live' | 'fee' | 'listing_url' | 'import_url'>>;

/** A job every sold stay needs, due some days before or after arrival or departure. */
export interface Task { id: string; home: string; name: string; anchor: 'checkin' | 'checkout'; days: number; sort: number; /** A job for the cleaner or local manager, so it shows on their page. */ helper?: boolean }
export interface Done { booking: string; task: string }
/** Someone an owner hires, such as a cleaner. They see jobs and dates only. */
export interface Helper { home: string; email: string }
/** A helper's own page. `owners`: the owners are staying, so there are no jobs. */
export interface Board { today: string; homes: { id: string; name: string }[]; tasks: Task[]; done: Done[]; stays: { id: string; home: string; checkin: string; checkout: string; guests: number | null; owners: boolean }[] }
/** Photos and a note that show how a home is. `photos` are ids for `checkPhoto`. `me`: sent by the person looking. */
export interface Check { id: string; home: string; by: string; me: boolean; note: string; wrong: boolean; at: string; settled: boolean; photos: string[] }
/** A guest's words, as the people who run the home see them. Removed ones stay here with our reason. */
export interface Review { id: string; booking: string; home: string; first: string; stayed: string; words: string; reply: string; created_at: string; reported_at: string | null; reported_why: string; removed_at: string | null; removed_why: string }
/** The guest's own review on their stay page. `words` is empty until they write one. `removed` is our reason, or empty. */
export interface MyReview { first: string; words: string; reply: string; removed: string }
/** Something the home cost, typed in by its owners. */
export interface Cost { id: string; home: string; paid_on: string; kind: string; what: string; amount: number }
/** What the building asked a night for a home of the same size, as the owner saw it. */
export interface Official { id: string; home: string; checkin: string; checkout: string; nightly: number; seen_on: string; /** Their service charge a night. */ service?: number; /** What their guest pays a night in all, tax included. */ full_price?: number | null; /** Their lowest price a guest can still cancel, and the service charge on it. */ flex?: number | null; flex_service?: number; /** Which of the building's homes it is for, by its code. */ room?: string | null; /** Looked up by us, not typed in. */ auto?: boolean }
/** An email that goes by itself: a week before arrival, or the day before they leave. */
export interface AutoMail { kind: 'arrival' | 'leaving'; body: string; live: boolean }
/** What a guest signed, and the card kept for damage. */
export interface StayTerms {
  signed: { name: string; words: string; at: string } | null; mailed: { kind: AutoMail['kind']; at: string }[];
  deposit: { saved_at: string; dropped_at: string | null; asked: number | null; why: string; asked_at: string | null; taken: number | null; answer: string; answered_at: string | null } | null;
}
/** A reply an owner sent a guest from here. */
export interface Letter { id: string; booking?: string; body: string; sent_at: string; /** Answered, or marked as needing no answer. */ seen_at?: string | null; /** When the other side saw it. */ read_at?: string | null; reaction?: Mark | ''; /** The guest wrote it, from their page. */ from_guest?: boolean; /** For us, not the owner. */ to_team?: boolean }

export interface StayRequest { home: string; checkin: string; checkout: string; guests: number; name: string; email: string; phone: string; message: string; invite?: string; /** They came through the owner's own link to this home. */ sent?: boolean; advisor?: Advisor; /** The partner link they came through. */ partner?: string; /** They chose the non-refundable rate. */ noRefund?: boolean }
export interface StayResult { total?: number; url?: string; key?: string }
export interface SyncResult { name: string; ok: boolean; error?: string }
