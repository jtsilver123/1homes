import { useEffect, useState, type FormEvent } from 'react';
import { errorText } from '@/lib/format';
import { MAX, WAYS, problem, read, written, type Filled } from '@/lib/howtopay';
import { store } from '@/lib/store';
import { More, type ViewProps } from './shared';

/** How an owner's own guests pay them. That money never comes through us, so this is only words on the guest's page. The owner taps a way and fills in a few boxes. */
export function HowToPay({ home, say, main, mine }: Pick<ViewProps, 'home' | 'say' | 'mine'> & { main: boolean }) {
  const [was, setWas] = useState<string>(), [on, setOn] = useState<Filled>({}), [own, setOwn] = useState<string>(), [busy, setBusy] = useState(false), [error, setError] = useState(''), whose = mine ? 'you' : 'the owner';
  // Until card payment is on, everyone who books our own home pays this way.
  const all = !!home.data.ours && !home.data.payOnline, start: Filled = all ? { zelle: {}, venmo: {} } : { bank: {} };
  useEffect(() => { setWas(undefined); store.guide(home.id).then(g => { const f = read(g.pay); setWas(g.pay); setOn(f && Object.keys(f).length ? f : start); setOwn(g.pay && !f ? g.pay : undefined); }, () => {}); }, [home.id]);
  if (was === undefined) return null;
  const text = own === undefined ? written(on) : own.trim(), none = own === undefined && !Object.keys(on).length;
  const save = async (e: FormEvent) => {
    e.preventDefault(); const wrong = own === undefined ? problem(on) : undefined; setError(wrong ?? ''); if (wrong) return;
    setBusy(true);
    try { await store.saveGuide(home.id, { pay: none ? '' : text }); setWas(none ? '' : text); say(none || !text ? `Saved. ${all ? 'Guests' : 'Your own guests'} will be told to write to you.` : `Saved. ${all ? 'Guests' : 'Your own guests'} see it once you say yes to their stay.`); } catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  const flip = (id: keyof Filled) => { setError(''); setOn(o => { const { [id]: had, ...rest } = o; return had ? rest : { ...o, [id]: {} }; }); };
  return <More id="pay-words" title={all ? 'How guests pay you' : `How ${mine ? 'your' : 'the owner’s'} own guests pay`} hint={was ? `They pay ${whose} directly` : 'Not set up yet'}>
    {all ? <p>Guests pay you directly for now. Once you say yes to a stay, their page shows this and lets them tell you when they have sent it.</p> : <p>Guests {mine ? 'you send' : 'the owner sends'} pay {whose} directly{!home.data.ours && ', and we take nothing'}. Guests who find the home here pay by card.</p>}
    {main ? <form className="stack ways" style={{ marginTop: 12 }} onSubmit={save}>
      {own === undefined ? <fieldset><legend>How would you like to be paid? Choose one or more.</legend>{WAYS.map(w => <div key={w.id} className={on[w.id] ? 'way on' : 'way'}><label className="ck"><input type="checkbox" checked={!!on[w.id]} onChange={() => flip(w.id)} /><span><b>{w.name}</b><span className="small">{w.about}</span></span></label>
        {on[w.id] && <div className="stack">{w.fields.map(x => <label key={x.label}>{x.label}{!x.need && ' (optional)'}{x.hint && <span className="hint">{x.hint}</span>}<input type={x.link ? 'url' : 'text'} autoComplete="off" maxLength={200} value={on[w.id]![x.label] ?? ''} onChange={e => { const v = e.target.value; setError(''); setOn(o => ({ ...o, [w.id]: { ...o[w.id], [x.label]: v } })); }} /></label>)}</div>}</div>)}</fieldset>
        : <label>Your own words<textarea rows={6} maxLength={MAX} value={own} onChange={e => setOwn(e.target.value)} /></label>}
      <button type="button" className="link" onClick={() => { setError(''); setOwn(own === undefined ? written(on) : undefined); }}>{own === undefined ? 'Write it in my own words' : 'Choose from the list instead'}</button>
      {text && !none && own === undefined && <div className="see"><b>Your guest sees</b><p>{text}</p></div>}
      <p className="small">Only {all ? 'guests you approve' : 'your own guests'} see this, after you say yes to their stay. Never put a password or a card number here. When the money arrives, {all ? 'press “It has arrived” on Today' : 'open the stay and press “It has arrived”'}. Their page then shows how to get in.</p>
      <p className="err" role="alert">{error}</p>
      <div className="acts"><button disabled={busy || (none ? '' : text) === was}>{busy ? 'Saving…' : 'Save'}</button></div></form>
      : was ? <p style={{ whiteSpace: 'pre-wrap', marginTop: 12 }}>{was}</p> : <p className="small">Only the main owner can write this.</p>}
  </More>;
}
