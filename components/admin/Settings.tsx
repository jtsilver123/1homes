import { OPEN } from '@/lib/phase';
import { HOME_STATUS, type Tab, type ViewProps } from './shared';

/** Things set once and rarely changed, each on its own page, with how it stands now. */
export function Settings({ home, owners, channels, me, go }: ViewProps) {
  const people = owners.filter(o => o.home === home.id).length, linked = channels.filter(c => c.live && c.import_url).map(c => c.name);
  const list: [Tab, string, string][] = [
    ['Rules', 'Booking rules', home.data.sample ? 'Guests cannot book yet. Turn it on here' : 'Cancellation, tax, agreement and how guests pay'],
    ['Channels', 'Airbnb, Vrbo and other sites', linked.length ? `${linked.join(', ')} linked` : 'None linked yet'],
    ['People', 'People', people === 1 ? 'One person can sign in' : people ? `${people} people can sign in` : 'Add yourself first'],
    ...(me.team ? [['Setup', OPEN ? 'Setup' : 'Who can see your home', `${HOME_STATUS[home.status]}, and its web address`] as [Tab, string, string]] : []),
  ];
  return <><h2>Settings</h2><div className="card sets">{list.map(([t, name, hint]) => <button key={t} onClick={() => go(t)}><b>{name}</b><span>{hint}</span><i aria-hidden="true">›</i></button>)}</div></>;
}
