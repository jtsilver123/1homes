// One data interface for the site and admin: Supabase when connected, this browser when not.
import type { Link, AutoMail, StayTerms, Application, Board, Booking, BookingInput, Channel, Check, Cost, Official, Credit, ChannelInput, Done, GuestStay, Guide, Helper, HomePatch, HomeRow, Invite, InviteInput, Letter, Me, MyReview, OpenInvite, Owner, Partner, PartnerInput, PartnerPage, Payout, Review, SiteData, StayRequest, Status, StayResult, SyncResult, Task, Trip } from '../types.ts';
import type { Mark } from '../talk.ts';
import type { RateRule } from '../advice.ts';
import type { Draft } from '../draft.ts';
import type { Connected, Knock, Made, Said } from '../assistants.ts';
import { demoStore } from './demo.ts';
import { remoteStore } from './remote.ts';

/** Reads marked `home?` return every home the person runs when it is left out: for bookings, stays that end from two weeks ago onward. */
export interface Store {
  demo: boolean;
  getSites(): Promise<SiteData[]>;
  /** null when the home is not live. */
  getSite(slug: string): Promise<SiteData | null>;
  request(r: StayRequest, turnstileToken: string): Promise<StayResult>;
  /** Whether owners of a second home have joined, so there is somebody to meet. */
  communityOpen(): Promise<boolean>;
  apply(a: Omit<Application, 'id' | 'created_at' | 'invited_by'>, turnstileToken: string): Promise<void>;
  /** The guest's own page. null when the link is wrong. */
  guestStay(key: string): Promise<GuestStay | null>;
  guestNote(key: string, t: Trip): Promise<void>;
  /** Takes back a request the owners have not answered. */
  guestWithdraw(key: string): Promise<void>;
  /** Pays what is due on an approved stay. Returns the card page to go to, or nothing in the demo, where it is simply marked paid. */
  pay(key: string): Promise<string | undefined>;
  /** Signs the agreement. `words` is what they read, so a change in between is caught. */
  sign(key: string, name: string, words: string): Promise<void>;
  /** Adds a card for the damage deposit. Returns the card page to go to, or nothing in the demo. */
  addCard(key: string): Promise<string | undefined>;
  /** A guest writes to the owners, or with `team` to us alone. */
  guestWrite(key: string, text: string, team?: boolean): Promise<void>;
  /** The guest has the owners' messages on screen. */
  guestSaw(key: string, letter: string): Promise<void>;
  guestReact(key: string, letter: string, mark: Mark | ''): Promise<void>;
  /** A link for a friend, from a guest who has stayed. Returns its key. */
  passOn(key: string, sender: string, name: string): Promise<string>;
  /** null when it was withdrawn or is too old. */
  openInvite(key: string, look?: boolean): Promise<OpenInvite | null>;
  invites(home: string): Promise<Invite[]>;
  /** Returns the key for its link. `hold`: keep its dates for them alone, for this many days. */
  invite(i: InviteInput, hold?: number): Promise<string>;
  withdraw(key: string): Promise<void>;
  /** People who send this home guests, each with their own link and share. */
  partners(home: string): Promise<Partner[]>;
  addPartner(p: PartnerInput): Promise<Partner>;
  /** A new share counts for stays asked for from now on. */
  changePartner(key: string, p: Partial<Pick<Partner, 'pct' | 'ended_at'>>): Promise<void>;
  /** Opened by someone the partner sent, and counted. null once it is off. */
  openPartner(key: string): Promise<{ name: string; agency: string; slug: string } | null>;
  /** The partner's own page. */
  partnerPage(page: string): Promise<PartnerPage | null>;
  /** Suggestions already taken or put aside. */
  hushed(home: string): Promise<string[]>;
  hush(home: string, key: string, until: string): Promise<void>;
  guide(home: string): Promise<Guide>;
  /** Only what is given changes. */
  saveGuide(home: string, g: Partial<Guide>): Promise<void>;
  /** The emails that go by themselves. Ones never written are left out. */
  mails(home: string): Promise<AutoMail[]>;
  saveMail(home: string, m: AutoMail): Promise<void>;
  stayTerms(booking: string): Promise<StayTerms>;
  /** An owner asks for part of the deposit. False when the guest could not be emailed. */
  askDeposit(booking: string, amount: number, why: string): Promise<boolean>;
  /** Us only. Charges the kept card, or says no with 0. False when the guest could not be emailed. */
  closeDeposit(booking: string, amount: number, answer: string): Promise<boolean>;
  /** Us only. */
  applications(): Promise<Application[]>;
  clearApplication(id: string): Promise<void>;
  /** null when nobody is signed in. */
  me(): Promise<Me | null>;
  /** Leaves for Google, then comes back to /admin, or to `back`. */
  signInWithGoogle(back?: string): Promise<void>;
  /** Emails a link that signs them in. */
  emailLink(email: string, back?: string): Promise<void>;
  signOut(): Promise<void>;
  homes(): Promise<HomeRow[]>;
  saveHome(id: string, p: HomePatch): Promise<void>;
  /** Us only. Returns the new home's id. */
  addHome(name: string, slug: string): Promise<string>;
  owners(): Promise<Owner[]>;
  /** Adds an owner and emails them. A main owner may add one other person. False when the email could not be sent. */
  addOwner(o: Omit<Owner, 'main'>): Promise<boolean>;
  /** Emails someone who has not signed in yet once more. */
  askAgain(o: Omit<Owner, 'main'>): Promise<boolean>;
  makeMain(o: Owner): Promise<void>;
  removeOwner(o: Owner): Promise<void>;
  helpers(home: string): Promise<Helper[]>;
  /** Adds a cleaner or local manager and emails them. False when the email could not be sent. */
  addHelper(h: Helper): Promise<boolean>;
  removeHelper(h: Helper): Promise<void>;
  /** The signed-in helper's own jobs and dates. */
  board(): Promise<Board>;
  helperTick(booking: string, task: string, on: boolean): Promise<void>;
  /** Photos and a note for a home's owners. Asked by a helper or an owner; owners are emailed. `step` hears how many photos have gone. */
  sendCheck(home: string, c: { files: File[]; note: string; wrong: boolean }, step?: (sent: number) => void): Promise<void>;
  /** Newest first. For the people who run the home. */
  checks(home: string): Promise<Check[]>;
  /** What the signed-in helper sent in the last 30 days. */
  myChecks(): Promise<Check[]>;
  /** An address an <img> can show. Private, so it is fetched as the signed-in person. */
  checkPhoto(id: string): Promise<string>;
  /** An owner has dealt with what was wrong, or not after all. */
  settleCheck(id: string, on: boolean): Promise<void>;
  dropCheck(id: string): Promise<void>;
  /** The guest's own, by their stay's key. null when there is nothing they can write. */
  myReview(key: string): Promise<MyReview | null>;
  leaveReview(key: string, first: string, words: string): Promise<void>;
  /** The guest takes theirs down. */
  dropReview(key: string): Promise<void>;
  /** Newest first. */
  reviews(home?: string): Promise<Review[]>;
  /** An empty reply takes it away. */
  replyReview(id: string, reply: string): Promise<void>;
  /** Asks us to look at one that breaks the rules. */
  reportReview(id: string, why: string): Promise<void>;
  /** Us only. Takes one down with a reason, or keeps it and closes the report. */
  judgeReview(id: string, remove: boolean, why?: string): Promise<void>;
  /** Newest first. */
  costs(home: string): Promise<Cost[]>;
  official(home: string): Promise<Official[]>;
  addOfficial(o: Omit<Official, 'id' | 'seen_on' | 'auto' | 'service' | 'full_price' | 'flex' | 'flex_service'>): Promise<void>;
  /** Looks up the building's own prices now. How many were found, or null if we looked within the hour. */
  checkOfficial(home: string): Promise<number | null>;
  /** How far below the building this home stays. Null until its owner chooses. */
  rateRule(home: string): Promise<RateRule | null>;
  saveRateRule(home: string, r: RateRule): Promise<void>;
  removeOfficial(id: string): Promise<void>;
  addCost(c: Omit<Cost, 'id'>): Promise<void>;
  removeCost(id: string): Promise<void>;
  list(home?: string): Promise<Booking[]>;
  /** `was`: only if it still stands this way, so two people cannot answer one request. */
  /** `was`: what it must still be, so two people never write over each other. */
  update(id: string, p: Partial<BookingInput>, was?: Status | { paid: number }): Promise<void>;
  /** Us only. Decides whether we introduced this guest, so our fee stays, or they are the owner's own. */
  settleGuest(id: string, ours: boolean): Promise<void>;
  /** Whether the signed-in owner has agreed to the rule in lib/rules.ts as it stands. */
  agreed(): Promise<boolean>;
  agree(): Promise<void>;
  /** The signed-in person's private calendar link for a home. `fresh` replaces it and stops the old one. */
  scheduleLink(home: string, fresh?: boolean): Promise<string>;
  /** Returns its id. */
  insert(b: BookingInput): Promise<string>;
  channels(home?: string): Promise<Channel[]>;
  updateChannel(id: string, p: ChannelInput): Promise<void>;
  addChannel(home: string, name: string): Promise<void>;
  tasks(home?: string): Promise<Task[]>;
  done(home?: string): Promise<Done[]>;
  addTask(t: Omit<Task, 'id'>): Promise<void>;
  /** Whose job it is: a helper's, or the owner's. */
  taskFor(id: string, helper: boolean): Promise<void>;
  removeTask(id: string): Promise<void>;
  tick(booking: string, task: string, on: boolean): Promise<void>;
  sync(home: string): Promise<SyncResult[]>;
  /** The direct connection to booking sites, if this home has one. */
  link(home: string): Promise<Link | undefined>;
  /** Us only. */
  setLink(l: Pick<Link, 'home' | 'property' | 'room' | 'sites' | 'live'>): Promise<void>;
  /** Emails the guest that their stay is confirmed. False when there is nothing to send it with. */
  notify(id: string): Promise<boolean>;
  /** Emails a guest exactly these words. `auto`: our ready-made ones, which answer nothing. False when it went but is not in the conversation. */
  write(booking: string, text: string, auto?: boolean): Promise<boolean>;
  /** The newest messages of every stay, without notes to our team. */
  talk(home?: string): Promise<Letter[]>;
  /** What this guest wrote needs no answer. */
  heard(letter: string): Promise<void>;
  /** An owner has this message, and the ones before it, on screen. */
  saw(letter: string): Promise<void>;
  react(letter: string, mark: Mark | ''): Promise<void>;
  letters(booking: string): Promise<Letter[]>;
  /** The signed-in person's own AI assistants. */
  assistants(): Promise<Connected[]>;
  /** What assistants changed at a home, latest first. */
  assistantChanges(home: string): Promise<Made[]>;
  letChange(client: string, changes: boolean): Promise<void>;
  /** Stops an assistant at once. */
  disconnect(client: string): Promise<void>;
  /** Who is asking to connect, or the address to go to when they were already let in. */
  knock(id: string): Promise<Knock | string>;
  /** Lets it in, or turns it away. Returns where to go next, or nothing in the demo. */
  letIn(id: string, k: Knock, changes: boolean): Promise<string | undefined>;
  turnAway(id: string): Promise<string | undefined>;
  /** AI help: answers a question about a home, or drafts a reply when given a stay. */
  /** The home's page, written by AI from the owner's own words. Nothing is saved. */
  draft(home: string, text: string): Promise<Draft>;
  assist(home: string, q: { turns?: { role: 'user' | 'assistant'; content: string }[]; id?: string; note?: string }): Promise<Said>;
  /** The owner's yes to one change it suggested. Returns what was done. */
  yes(home: string, code: string): Promise<string>;
  uploadPhoto(home: string, file: File): Promise<string>;
  /** What an owner is given for bringing another in. Null means no credit. */
  creditTerms(): Promise<number | null>;
  /** Us only. */
  setCreditTerms(amount: number | null): Promise<void>;
  credits(home: string): Promise<Credit[]>;
  payouts(home?: string): Promise<Payout[]>;
  /** Us only. Sends the owner their share of a stay guests paid for here. */
  payOwner(booking: string): Promise<void>;
  /** The secret Stripe's own forms need to show this home's bank details and payouts. The country is needed the first time. */
  bankSession(home: string, country?: 'US' | 'CA'): Promise<string>;
  /** Asks Stripe whether the bank can be paid yet, and saves the answer. */
  bankReady(home: string): Promise<boolean>;
}

export const store: Store = process.env.NEXT_PUBLIC_SUPABASE_URL ? remoteStore : demoStore;
export const exportUrl = (c: Channel) => `${location.origin}/calendar/${c.export_key}.ics`;
