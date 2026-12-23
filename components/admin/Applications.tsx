import { useCallback, useEffect, useState } from 'react';
import { fmt } from '@/lib/format';
import { mailto } from '@/lib/messages';
import { store } from '@/lib/store';
import type { Application } from '@/lib/types';
import { Sure, type ViewProps } from './shared';

const WANTS: Record<Application['wants'], string> = { rent: 'List a home', community: 'Join the community', both: 'List a home and join the community' };

/** Owners who asked to join, for us only. Shows nothing until someone does. */
export function Applications({ act }: Pick<ViewProps, 'act'>) {
  const [list, setList] = useState<Application[]>([]);
  const load = useCallback(() => store.applications().then(setList, () => {}), []);
  useEffect(() => { load(); }, [load]);
  if (!list.length) return null;
  return <><h2>Owners who asked to join</h2>{list.map(a => <article className="card" key={a.id}>
    <h3>{a.name}</h3><p>{WANTS[a.wants]}{a.place && `, ${a.place}`}</p>{a.note && <p>“{a.note}”</p>}
    {a.invited_by && <p>Invited by {a.invited_by}</p>}
    <p className="small">Asked on {fmt(a.created_at.slice(0, 10))}</p>
    <div className="acts" style={{ marginTop: 12 }}><a className="btn" href={mailto(a.email, 'Your home in Cabo', `Hi ${a.name.split(' ')[0]},\n\n`)}>Email them</a><Sure label="Remove" say={`Remove ${a.name}`} ask="Remove their details?" yes="Remove" go={async () => { await act(() => store.clearApplication(a.id), 'Removed'); await load(); }} /></div>
  </article>)}</>;
}
