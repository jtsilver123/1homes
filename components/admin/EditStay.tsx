import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Tip } from '@/components/Tip';
import { errorText, fmt, usd } from '@/lib/format';
import { nights, today } from '@/lib/pricing';
import { mailto } from '@/lib/messages';
import { paysOwner } from '@/lib/found';
import { Arrived, owes } from './Arrived';
import { channelFee, kept, ourFee } from '@/lib/money';
import { asksPrice, homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Letter, Status } from '@/lib/types';
import { Thread } from '@/components/Thread';
import { ownerSees, type Mark } from '@/lib/talk';
import { whyFee } from './Found';
import { Reply, nowhereToPay } from './Bookings';
import { OWNER_STAY, Told, copyPage } from './Today';
import { StayPromise } from './Terms';
import { Badge, LABEL, Sure, day, hasFee, sourceOf, type Draft, type ViewProps } from './shared';

const CHOICES: Status[] = ['request', 'confirmed', 'blocked', 'declined', 'cancelled'];

export function EditStay({ b, act, edit, bookings, channels, home: at, mine, me, jobs, toast, say, reload, close, settings, main, go }: { b: Draft; jobs: ReactNode; toast: ReactNode; close(): void } & Pick<ViewProps, 'act' | 'edit' | 'bookings' | 'channels' | 'home' | 'mine' | 'me' | 'say' | 'reload' | 'settings' | 'main' | 'go'>) {
  const ref = useRef<HTMLDialogElement>(null), title = useRef<HTMLHeadingElement>(null), [open, setOpen] = useState(!b.id || b.status === 'blocked'), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [fee, setFee] = useState(String(b.fee_pct ?? 0)), [total, setTotal] = useState(String(b.total ?? '')), [channel, setChannel] = useState(b.channel ?? ''), id = b.id, home = homeOf(at.data).name;
  // Our rate stays as booked unless the source changes, which is how the database sets it.
  const [comm, setComm] = useState(String(b.advisor_fee ?? 0)), [agent, setAgent] = useState(!!b.advisor?.name);
  const split = { total: +total || 0, fee_pct: +fee || 0, our_pct: id && channel === (b.channel ?? '') ? b.our_pct ?? 0 : channel || !id || b.sent ? 0 : Number(at.direct_pct), advisor_fee: (agent || b.partner) && !channel ? +comm || 0 : 0 }, ours = !!id && !b.channel && !b.sent && (!b.typed || !!b.claim) && b.status !== 'blocked' && !me.team, fixed = !!b.uid || Number(b.card_paid ?? 0) > 0 || ours;
  useEffect(() => { const d = ref.current!; if (!d.open) { d.showModal(); if (b.id) title.current?.focus(); } }, [b.id]);

  const [ask, setAsk] = useState<{ text: string; yes: string; no: string }>(), form = useRef<HTMLFormElement>(null), sure = useRef(''), typed = useRef(false), [leaving, setLeaving] = useState(false);
  const [why, setWhy] = useState(id ? b.name ?? '' : mine ? OWNER_STAY : ''), us = why === OWNER_STAY, asked = !!id && b.status === 'request' && bookings.find(x => x.id === id);
  const asIs = id ? bookings.find(x => x.id === id) : undefined;
  const fresh = !id && b.status !== 'blocked', [from, setFrom] = useState(!fresh || !!b.channel), [all, setAll] = useState(false), [price, setPrice] = useState(''), first1 = (b.name ?? '').split(' ')[0] || 'this guest';
  const shut = b.status === 'blocked', team = me.team, card = Number(b.card_paid ?? 0);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k) ?? '');
    if (t('checkout') <= t('checkin')) { setError(shut ? us ? 'The day you leave must be after you arrive.' : 'The day it opens again must be after the first night.' : 'Departure must be after arrival.'); return; }
    const n = {
      home: at.id, checkin: t('checkin'), checkout: t('checkout'), name: t('name').trim() || (!id && !shut && channel ? `${sourceOf({ channel }, channels)} guest` : t('name')), status: shut ? 'blocked' as const : t('status') as Status, email: shut || b.hidden ? b.email ?? '' : t('email'), phone: shut || b.hidden ? b.phone ?? '' : t('phone'),
      guests: shut ? b.guests ?? null : +t('guests') || null, total: split.total, paid: shut ? b.paid ?? 0 : +t('paid') || 0, fee_pct: split.fee_pct, notes: t('notes'),
      ...(agent || b.advisor?.name) && { advisor: agent && !channel ? { name: t('agent').trim(), agency: t('agency').trim() } : {}, advisor_fee: split.advisor_fee, advisor_paid: agent && !channel ? t('agent_paid') || null : null },
      ...b.partner && !agent && !b.advisor?.name && { advisor_fee: split.advisor_fee, advisor_paid: channel ? null : t('agent_paid') || null },
      channel: fixed ? b.channel ?? null : channel || null,
    };
    // Things that are easy to do by mistake are asked about once.
    const off = n.status === 'cancelled' || n.status === 'declined', first = (n.name || 'the guest').split(' ')[0];
    const mail = !!id && !n.channel && (!!n.email || !!b.hidden) && b.status !== n.status && (b.status === 'confirmed' ? off : b.status === 'request' && (n.status === 'confirmed' || n.status === 'declined'));
    const back = !card && off && b.status === 'confirmed' && !b.channel ? Number(b.paid ?? 0) : 0; // paid to the owner, so only they can send it back
    const stuck = asked && n.status === 'confirmed' && await nowhereToPay({ ...asked, total: n.total, paid: n.paid }, at.data.payOnline) ? ` ${first} will not see how to pay yet. The main owner adds that under Bookings, then Payments.` : '';
    const q = card > 0 && off && b.status !== n.status ? { text: `${b.name || 'The guest'} paid ${usd(card)} here. This does not send it back. ${team ? 'Refund them in Stripe.' : 'Ask us to refund them.'}${mail ? ' We will email them that the stay is cancelled.' : ''}`, yes: 'Cancel the stay', no: 'Keep the stay' }
      : back ? { text: `${b.name || 'The guest'} paid ${usd(back)} directly, not through us. They arrive in ${Math.max(0, nights(today(), b.checkin!))} days. ${b.no_refund ? 'They booked with no refund, so nothing is owed if they asked to cancel. If you are cancelling, everything is.' : b.terms || at.data.cancellation ? `The terms they booked on: “${b.terms || at.data.cancellation}”` : ''} If any of it is owed back, ${mine ? 'please send it to them yourself' : 'the owner sends it'}.${mail ? ' We will email them that the stay is cancelled.' : ''}`, yes: 'Cancel the stay', no: 'Keep the stay' }
      : mail ? { text: b.status === 'confirmed' ? `Cancel ${first}’s stay? We will email them.` : `${n.status !== 'confirmed' ? 'Decline this request?' : n.total > 0 ? `Say yes at ${usd(n.total)}?` : 'Approve this request?'} We will email ${first}.${stuck}`, yes: b.status === 'confirmed' ? 'Cancel the stay' : 'Yes, do it', no: 'Go back' }
      : !id && !shut && n.checkout <= today() ? { text: 'These dates have passed. Add the stay anyway?', yes: 'Add it', no: 'Change the dates' }
      : !shut && n.paid > n.total && n.total > 0 ? { text: `Paid is more than the total of ${usd(n.total)}. Save it anyway?`, yes: 'Save it', no: 'Change it' } : undefined;
    if (q && sure.current !== q.text) { setAsk(q); return; }
    setBusy(true); setError(''); setAsk(undefined);
    // Only what changed is sent, so a payment that arrives while this is open is not written over.
    const was = b as Record<string, unknown>, changed = Object.fromEntries(Object.entries(n).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k] ?? (typeof v === 'number' ? 0 : typeof v === 'string' ? '' : null))));
    let made = id;
    try { if (!id) made = await store.insert(n); else if (Object.keys(changed).length) await store.update(id, changed, 'status' in changed ? b.status : undefined); }
    catch (x) { setError(errorText(x)); setBusy(false); return; }
    let told = false; if (mail) try { told = await store.notify(id!); } catch {}
    const note = shut && /^owner stay/i.test(n.name) ? `Done. ${fmt(n.checkin)} to ${fmt(n.checkout)} is yours.` : shut ? `Closed ${fmt(n.checkin)} to ${fmt(n.checkout)}` : mail ? `${n.status === 'confirmed' ? 'Approved' : off && b.status === 'confirmed' ? 'Cancelled' : 'Declined'}. ${told ? `${first} has an email.` : 'No email was sent, so please tell them yourself.'}${card > 0 && off ? ' They have not been refunded yet.' : ''}` : card > 0 && off ? 'Cancelled. The guest has not been refunded yet.' : 'Saved';
    const fee = !id && !shut && !n.channel ? await store.list(at.id).then(l => whyFee(l.find(x => x.id === made) ?? {}), () => '') : '';
    close();
    try { await reload(); say(fee ? `Saved. ${fee}` : note, (card > 0 && off) || (mail && !told)); } catch { say('Saved. Refresh the page to see it.'); }
  };
  // Closing nights needs dates and nothing else. Opening them again keeps the record as cancelled.
  const reopen = async () => { setBusy(true); setError(''); try { await store.update(id!, { status: 'cancelled' }); await reload(); close(); say('Those nights are open again'); } catch (x) { setError(errorText(x)); setBusy(false); } };
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); say('Copied'); } catch { say('Copy was blocked by the browser.', true); } };

  const [reply, setReply] = useState(''), [drafting, setDrafting] = useState(false), [sending, setSending] = useState(false);
  const [fault, setFault] = useState('');
  const draft = async () => { setDrafting(true); setFault(''); try { setReply((await store.assist(at.id, { id, note: reply })).text); typed.current = true; } catch (x) { setFault(errorText(x)); } setDrafting(false); };

  // Sent only when the owner taps, and only the words they see here.
  const direct = !b.channel && (!!b.email || !!b.hidden) && !['hold', 'expired'].includes(b.status), [letters, setLetters] = useState<Letter[]>([]);
  useEffect(() => {
    if (!id || !direct) return;
    const look = () => { if (!document.hidden) store.letters(id).then(setLetters, () => {}); };
    look(); document.addEventListener('visibilitychange', look); return () => document.removeEventListener('visibilitychange', look);
  }, [id, direct]);
  const react = async (l: string, m: Mark | '') => { try { await store.react(l, m); setLetters(await store.letters(id!)); reload().catch(() => {}); } catch (x) { setFault(errorText(x)); } };
  const send = async () => {
    setFault(''); setSending(true);
    try { const kept = await store.write(id!, reply); setReply(''); if (!open) typed.current = false; say(store.demo ? 'Saved. In the demo no email is sent.' : `Sent to ${b.name?.split(' ')[0] || 'the guest'}.${kept ? '' : ' It may not show here.'}`); setLetters(await store.letters(id!).catch(() => letters)); reload().catch(() => {}); return true; } catch (x) { setFault(errorText(x)); return false; } finally { setSending(false); }
  };

  const who = <div className="f">{!b.hidden && <><label>Email<input name="email" type="email" defaultValue={b.email} /></label><label>Phone<input name="phone" type="tel" defaultValue={b.phone} /></label></>}<label>Guests<input name="guests" type="number" min="1" max="20" defaultValue={b.guests ?? ''} /></label></div>;
  const more = <>
    {open && !shut && !channel && b.partner && !agent && <><p className="small">Came through {b.partner_name || 'a partner'}’s link, at {Number(b.partner_pct)}% of the nights. You pay them yourself after the stay.</p><div className="f"><label>Commission, $<input type="number" min="0" step="0.01" value={comm} onChange={e => setComm(e.target.value)} /></label><label>Paid on<input name="agent_paid" type="date" defaultValue={b.advisor_paid ?? ''} /></label></div></>}
    {open && !shut && !channel && !b.gift?.from && !(b.partner && !agent) && (agent ? <><div className="f"><label>Travel advisor<input name="agent" required maxLength={120} defaultValue={b.advisor?.name} /></label><label>Agency<input name="agency" maxLength={120} defaultValue={b.advisor?.agency} /></label></div><div className="f"><label>Commission, $<input type="number" min="0" step="0.01" value={comm} onChange={e => setComm(e.target.value)} /></label><label>Paid on<input name="agent_paid" type="date" defaultValue={b.advisor_paid ?? ''} /></label></div><button type="button" className="link" onClick={() => setAgent(false)}>No travel advisor</button></> : <button type="button" className="link" onClick={() => setAgent(true)}>Booked by a travel advisor?</button>)}
    {open && <label><span>Private notes<Tip about="private notes">Only the people who run this home can read these. Guests never see them.</Tip></span><textarea aria-label="Private notes" name="notes" rows={2} defaultValue={b.notes} /></label>}
  </>;
  // Opened to answer someone, it starts at the conversation. A question or a problem lower down is brought into view.
  const chat = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (b.talk) chat.current?.scrollIntoView({ block: 'start' }); }, [b.talk, letters.length > 0]);
  useEffect(() => { if (error || ask || leaving) ref.current?.querySelector('[data-now]')?.scrollIntoView({ block: 'center' }); }, [error, ask, leaving]);
  const unsent = !!reply.trim(), [keep, setKeep] = useState(false);
  // Money and a missing price can be settled without opening the whole form.
  const due = asIs ? owes(asIs, at.data.payOnline) : 0, cancel = () => { setOpen(true); setTimeout(() => { const st = form.current?.elements.namedItem('status') as HTMLSelectElement | null; if (st) { st.value = 'cancelled'; form.current!.requestSubmit(); } }, 60); };

  return <dialog ref={ref} onClose={close} onCancel={e => { if (typed.current) { e.preventDefault(); setLeaving(true); } }} aria-labelledby="edit-title"><form ref={form} onSubmit={save} onInput={() => { typed.current = true; setAsk(undefined); setLeaving(false); }}>
    <h3 id="edit-title" ref={title} tabIndex={-1}>{id ? b.name || LABEL[b.status] : b.status === 'blocked' ? us ? 'Keep dates for us' : 'Close dates' : 'Add a stay'}</h3>
    {id && !shut && <p className="small">{sourceOf({ channel: b.channel ?? null }, channels)}{b.message ? `: “${b.message}”` : ''}</p>}
    {b.trip && <Told b={{ trip: b.trip }} />}
    {!open && <dl className="facts"><div><dt>Dates</dt><dd>{fmt(b.checkin!, { weekday: 'short', month: 'short', day: 'numeric' })} to {fmt(b.checkout!, { weekday: 'short', month: 'short', day: 'numeric' })}, {nights(b.checkin!, b.checkout!)} nights</dd></div><div><dt>Status</dt><dd>{LABEL[b.status]}{b.guests ? `, ${b.guests} guests` : ''}</dd></div>{b.hidden && <div><dt>Contact</dt><dd>Their email and phone appear here once {at.data.payOnline ? 'they have paid' : 'you say yes'}. Until then, write to them below.</dd></div>}{(b.email || b.phone) && <div><dt>Contact</dt><dd>{b.email && <a href={`mailto:${b.email}`}>{b.email}</a>}{b.email && b.phone && <br />}{b.phone && <a href={`tel:${b.phone}`}>{b.phone}</a>}</dd></div>}{b.advisor?.name && <div><dt>Travel advisor</dt><dd>{b.advisor.name}{b.advisor.agency && `, ${b.advisor.agency}`}</dd></div>}{b.notes && <div><dt>Notes</dt><dd>{b.notes}</dd></div>}</dl>}
    {fresh && !from && <fieldset className="pick1"><legend>Where was it booked?</legend>{channels.toSorted((x, y) => Number(y.live) - Number(x.live)).slice(0, all ? 99 : 3).map(c => <button key={c.id} type="button" className="ghost" onClick={() => { setChannel(c.id); setFee(String(c.fee ?? 0)); setFrom(true); }}><Badge name={c.name} /></button>)}<button type="button" className="ghost" onClick={() => { setChannel(''); setFrom(true); }}>With us directly</button>{channels.length > 3 && !all && <button type="button" className="ghost" onClick={() => setAll(true)}>Somewhere else</button>}</fieldset>}
    {open && from && <><div className="f"><label>{shut ? us ? 'Arriving' : 'First night closed' : 'Arrival'}<input name="checkin" type="date" required min={shut && !id ? today() : undefined} defaultValue={b.checkin} /></label><label>{shut ? us ? 'Leaving' : 'Open again on' : 'Departure'}<input name="checkout" type="date" required defaultValue={b.checkout} /></label></div>
    <div className="f">{shut ? <label>What for<select name="name" value={why} onChange={e => setWhy(e.target.value)}><option value={OWNER_STAY}>We are staying</option><option value="">Closed for something else</option>{b.name && b.name !== OWNER_STAY && <option>{b.name}</option>}</select></label> : <label>{fresh && channel ? 'Name (optional)' : 'Name'}<input name="name" required={!b.uid && !(fresh && channel)} readOnly={b.hidden} defaultValue={b.name} /></label>}
      {!shut && (fresh ? <input type="hidden" name="status" value={b.status} /> : <label>Status<select name="status" defaultValue={b.status}>{(CHOICES.includes(b.status) ? CHOICES : [...CHOICES, b.status]).map(k => <option key={k} value={k}>{LABEL[k]}</option>)}</select></label>)}{fresh && <label>What the guest pays, $<input name="total" type="number" min="0" step="0.01" value={total} onChange={e => setTotal(e.target.value)} /></label>}</div>
    {!shut && !fresh && who}{fresh && !channel && who}
    </>}
    {b.no_refund && <p className="small">Non-refundable: if they cancel, nothing is owed back. If you cancel, they get everything back.</p>}
    {b.gift?.from && <p className="small">A gift from {b.gift.from}, with nothing to pay.</p>}
    {open && !shut && !fresh && !b.gift?.from && <><div className="f"><label>Total, $<input name="total" type="number" min="0" step="0.01" value={total} onChange={e => setTotal(e.target.value)} /></label><label>Paid, $<input name="paid" type="number" min="0" step="0.01" defaultValue={b.paid ?? ''} /></label></div>
    <div className="f"><label>Where it was booked<select disabled={fixed} value={channel} onChange={e => { setChannel(e.target.value); setFee(String(channels.find(c => c.id === e.target.value)?.fee ?? 0)); }}><option value="">Direct</option>{channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      {channel && <label><span>Booking site fee, %<Tip about="the booking site fee">What the booking site keeps from what the guest pays. We take it off to show what you keep.</Tip></span><input aria-label="Booking site fee, %" type="number" min="0" max="100" step="0.01" value={fee} onChange={e => setFee(e.target.value)} /></label>}</div></>}
    {!fresh && more}
    {split.total > 0 && b.status !== 'blocked' && <p className="split"><span>{asked && asksPrice(settings) && !channel ? 'By your rates' : 'Guest total'} <b>{usd(split.total)}</b></span>{channelFee(split) > 0 && <span>Booking site fee <b>{usd(channelFee(split))}</b></span>}{hasFee(at, [split]) && !channel && <span>Our fee <b>{split.our_pct ? usd(ourFee(split)) : 'none'}</b>{!split.our_pct && (!id || b.sent) && (mine ? ', your own guest' : ', the owner’s own guest')}</span>}{split.advisor_fee > 0 && <span>Advisor <b>{usd(split.advisor_fee)}</b></span>}<span>{mine ? 'You keep' : 'Owner keeps'} <b>{usd(kept(split))}</b></span></p>}
    {whyFee(b) && <p className="small">{whyFee(b)}</p>}
    {fresh && from && <details><summary>Add more</summary><div className="ai"><div className="f"><label>Where it was booked<select disabled={fixed} value={channel} onChange={e => { setChannel(e.target.value); setFee(String(channels.find(c => c.id === e.target.value)?.fee ?? 0)); }}><option value="">Direct</option>{channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      {channel && <label><span>Booking site fee, %<Tip about="the booking site fee">What the booking site keeps from what the guest pays. We take it off to show what you keep.</Tip></span><input aria-label="Booking site fee, %" type="number" min="0" max="100" step="0.01" value={fee} onChange={e => setFee(e.target.value)} /></label>}</div>{channel && who}{!channel && <label>Paid so far, $<input name="paid" type="number" min="0" step="0.01" /></label>}{more}</div></details>}
    {!open && due > 0 && asIs && <div className="ask"><p><b>{usd(due)}</b> {Number(asIs.paid) > 0 ? 'is still to pay.' : 'not paid yet.'}</p><div className="acts"><Arrived b={asIs} home={at} act={act} say={say} done={close} /></div></div>}
    {!open && !shut && asIs && b.channel && b.status === 'confirmed' && !Number(b.total) && <div className="ask"><label>What did {sourceOf({ channel: b.channel }, channels)} charge the guest? $<input type="number" min="1" step="0.01" value={price} onChange={e => { e.stopPropagation(); setPrice(e.target.value); }} /></label><div className="acts"><button type="button" disabled={!(+price > 0)} onClick={async () => { if (await act(() => store.update(id!, { total: +price }), 'Price saved')) close(); }}>Save the price</button></div></div>}
    {id && (b.email || b.hidden) && <details className="msgs" ref={chat} open={!!b.message || !!b.talk || letters.length > 0}><summary>{direct ? letters.length || b.message ? `Messages with ${first1}` : `Write to ${first1}` : `Write to ${first1}`}</summary><div className="ai">
      {direct && <Thread lines={ownerSees(b, letters)} them={first1} teamNote="to our team only" react={react} shown={l => { if (!letters.find(x => x.id === l)?.read_at) store.saw(l).catch(() => {}); }} />}
      <label>{direct ? 'Your message' : 'Your words'}<textarea rows={reply.length > 160 ? 8 : 4} maxLength={5000} value={reply} onChange={e => setReply(e.target.value)} /></label>
      <div className="acts">{direct && <button type="button" disabled={sending || !reply.trim()} onClick={send}>{sending ? 'Sending…' : 'Send'}</button>}<button type="button" className="ghost" disabled={drafting} onClick={draft}>{drafting ? 'Writing…' : reply.trim() ? 'Improve my words' : 'Write it for me'}</button>{!direct && reply && <><a className="btn" href={mailto(b.email!, `Your stay at ${home}`, reply)}>Use my own email</a><button type="button" className="ghost" onClick={() => copy(reply)}>Copy</button></>}</div>
      <p className="err" role="alert">{fault}</p>
      {direct && <p className="small">{first1} gets an email{b.advisor?.name ? '' : ', and sees it on their private page, where they can answer'}.</p>}
    </div></details>}
    {asIs && <StayPromise b={asIs} team={team} ours={!!at.data.ours} direct={paysOwner(asIs, at.data.payOnline)} say={say} />}
    {jobs}
    {b.uid && <p className="small">This stay was booked on another site. To change or cancel it, go there.</p>}
    <div data-now=""><p className="err" role="alert">{error}</p>
    {ask && <div className="ask" role="alert"><p>{ask.text}</p><div className="acts"><button type="button" disabled={busy} onClick={() => { sure.current = ask.text; form.current?.requestSubmit(); }}>{ask.yes}</button><button type="button" className="ghost" onClick={() => { setAsk(undefined); const st = form.current?.elements.namedItem('status'); if (st instanceof HTMLSelectElement && st.value === 'cancelled') st.value = b.status; }}>{ask.no}</button></div></div>}
    {leaving && <div className="ask" role="alert"><p>Leave without saving?</p><div className="acts"><button type="button" className="ghost" onClick={close}>Leave</button><button type="button" onClick={() => setLeaving(false)}>Keep editing</button></div></div>}</div>
    {keep && <div className="ask" role="alert"><p>Your answer is saved, but the message you wrote to {first1} is not sent yet.</p><div className="acts"><button type="button" onClick={async () => { if (await send()) close(); }}>Send it too</button><button type="button" className="link" onClick={close}>Leave it out</button></div></div>}
    {asked && !open && <div className="acts answer"><Reply b={asked} done={() => unsent ? setKeep(true) : close()} {...{ act, say, edit, bookings, settings, main, go }} /></div>}
    <div className="acts">{open && from ? <button disabled={busy}>{busy ? 'Saving…' : shut && !id ? us ? 'Keep these dates' : 'Close these nights' : 'Save'}</button> : null}{shut && id && !b.uid && <button type="button" className="ghost" disabled={busy} onClick={reopen}>Open these nights again</button>}{b.status === 'confirmed' && b.guest_key && <button type="button" className="ghost" onClick={() => copyPage({ guest_key: b.guest_key! }, say)}>Copy their page link</button>}{b.status === 'confirmed' && !b.channel && !!b.email && b.checkout! > today() && !open && <Sure label="Send the confirmation again" look="link" ask={`Email ${first1} their confirmation?`} yes="Yes, send it" no="Not now" go={async () => { let ok = false; try { ok = await store.notify(id!); } catch (x) { say(errorText(x), true); return; } say(ok ? `Sent to ${first1}.` : 'No email was sent. Copy their page link and send it yourself.', !ok); }} />}{!open && <button type="button" key="edit" className="ghost" onClick={() => setOpen(true)}>Edit details</button>}{!open && !b.uid && !shut && b.status === 'confirmed' && b.checkout! > today() && <button type="button" className="link" onClick={cancel}>Cancel this stay</button>}<button type="button" className="link" onClick={() => typed.current && !leaving ? setLeaving(true) : close()}>{shut && !id ? 'Cancel' : 'Close'}</button></div>
  </form>{toast}</dialog>;
}
