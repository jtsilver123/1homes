// Owners joining: what they tell us, and the rules for the documents that show a home is theirs.
export type JoinStatus = 'draft' | 'sent' | 'more' | 'approved' | 'declined';
export type Wants = 'rent' | 'community' | 'both';
export interface Proof { id: string; name: string; type: string; size: number }
/** What the applicant fills in. */
export interface JoinInput { name: string; partner: string; property: string; unit: string; wants: Wants | ''; note: string }
/** Their application as they see it. `seen`: one of us has opened the documents. */
export interface Joining extends JoinInput { status: JoinStatus; reply: string; home: string | null; greeted: boolean; seen: boolean; proofs: Proof[] }
/** `owner`: they already have a home here, or are one of us. */
export interface Joined { email: string; owner: boolean; application: Joining | null }
/** An application as we see it. */
export interface Asked extends JoinInput { id: string; email: string; status: JoinStatus; reply: string; invited_by: string; /** What we promised whoever invited them. */ credit?: number | null; credit_name?: string; sent_at: string | null; seen_by: string | null; seen_at: string | null; decided_by: string | null; decided_at: string | null; proofs: Proof[] }
export interface Answer { what: 'approve' | 'more' | 'decline'; note: string; name: string; slug: string }

export const MAX_PROOF = 10 * 1024 * 1024, MAX_PROOFS = 4;
/** What a file really is, from its first bytes. Its name and the browser's word for it are not trusted. */
export function proofType(b: Uint8Array): 'application/pdf' | 'image/jpeg' | 'image/png' | undefined {
  const starts = (...x: number[]) => x.every((n, i) => b[i] === n);
  return starts(0x25, 0x50, 0x44, 0x46, 0x2d) ? 'application/pdf' : starts(0xff, 0xd8, 0xff) ? 'image/jpeg' : starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? 'image/png' : undefined;
}
const first = (s: string) => s.trim().split(/\s+/)[0];
/** "Ana", or "Ana and Ben". */
export const firstNames = (a: Pick<JoinInput, 'name' | 'partner'>) => [a.name, a.partner].filter(s => s.trim()).map(first).join(' and ');
/** "Ana Ruiz and Ben Cole" */
export const fullNames = (a: Pick<JoinInput, 'name' | 'partner'>) => [a.name, a.partner].map(s => s.trim()).filter(Boolean).join(' and ');
