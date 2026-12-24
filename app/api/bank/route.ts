import { notYet } from '@/lib/phase';
import { bank } from '@/phase2/server/payouts';

export const POST = (req: Request) => notYet() ?? bank(req);
