import { useState, type FormEvent } from 'react';
import { ROOMS, homeOf, type Room } from '@/lib/site';
import { store } from '@/lib/store';
import type { Home as HomeInfo } from '@/lib/types';
import type { ViewProps } from './shared';

/** Text to paste when creating a listing on another site. */
const listing = (h: HomeInfo, guests: number) => `${h.name}: three-bedroom ocean view home above Médano Beach

Three bedrooms, four beds, three and a half bathrooms, 3,473 square feet, up to ${guests} guests.

A covered terrace looks across the bay to Land’s End. Inside there is a full kitchen with an island, a long dining table and a living room that opens to the terrace.${h.pool ? ' The home has its own plunge pool.' : ''}

Beds: ${h.beds}
In the home: washer and dryer, WiFi, TVs, Bluetooth speaker, Nespresso machine, cotton bedding and robes.
At the property: ${h.amenities}
Location: Médano, the swimmable beach in Cabo San Lucas, next to the marina. About 45 minutes from Los Cabos airport (SJD).

Check in from 3 pm, check out by 12 pm. No smoking. No pets; service animals are welcome.`;

export function Home({ settings: S, act, say }: ViewProps) {
  const h = homeOf(S), [busy, setBusy] = useState<Room>(), text = listing(h, S.maxGuests);
  const keep = (p: Partial<HomeInfo>, done: string) => act(() => store.saveSettings({ ...S, home: { ...h, ...p } }), done);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k)).trim();
    keep({ name: t('name'), beds: t('beds'), amenities: t('amenities'), pool: d.has('pool') }, 'Saved. The site shows it now.');
  };
  const upload = async (room: Room, file?: File) => {
    if (!file) return;
    setBusy(room);
    await act(async () => { const url = await store.uploadPhoto(room, file); await store.saveSettings({ ...S, home: { ...h, photos: { ...h.photos, [room]: url } } }); }, 'Photo added');
    setBusy(undefined);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(text); say('Copied'); } catch { say('Copy was blocked. Select the text instead.', true); } };
  const missing = (Object.keys(ROOMS) as Room[]).filter(r => !h.photos[r]).length;
  return <>
    <h2>Your home</h2>
    <form className="card" onSubmit={save}>
      <div className="f"><label>Name guests see<input name="name" required maxLength={60} defaultValue={h.name} /></label><label>Beds<input name="beds" required maxLength={200} defaultValue={h.beds} /></label></div>
      <label style={{ marginTop: 14 }}>What direct guests can use at the property<textarea name="amenities" rows={2} required maxLength={300} defaultValue={h.amenities} /></label>
      <label className="sw" style={{ margin: '14px 0' }}><input type="checkbox" name="pool" defaultChecked={h.pool} />The home has its own plunge pool</label>
      <button>Save</button>
    </form>
    <h2>Photos</h2>
    <p style={{ marginBottom: 14 }}>{missing ? 'A drawing stands in wherever a photo is missing.' : 'Every room has a photo.'} Wide photos in natural light work best.</p>
    <div className="ph8">{(Object.keys(ROOMS) as Room[]).map(r => <div className="card" key={r}>
      {h.photos[r] ? <img src={h.photos[r]} alt="" /> : <div className="none">Drawing for now</div>}
      <h3>{ROOMS[r]}</h3>
      <div className="acts"><label className="btn ghost">{busy === r ? 'Adding…' : h.photos[r] ? 'Replace' : 'Add photo'}<input type="file" accept="image/*" aria-label={`Photo for ${ROOMS[r]}`} disabled={!!busy} onChange={e => { upload(r, e.target.files?.[0]); e.target.value = ''; }} /></label>
        {h.photos[r] && <button className="link" onClick={() => keep({ photos: { ...h.photos, [r]: '' } }, 'Photo removed')}>Remove</button>}</div>
    </div>)}</div>
    <h2>Text for your listings</h2>
    <div className="card"><p style={{ marginBottom: 12 }}>Paste this when you list the home on Airbnb, Vrbo or anywhere else. It follows the details above.</p>
      <textarea readOnly rows={14} aria-label="Listing text" value={text} /><div className="acts" style={{ marginTop: 12 }}><button onClick={copy}>Copy text</button></div></div>
  </>;
}
