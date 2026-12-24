import { notYet } from '@/lib/phase';
import { pay } from '@/phase2/server/payouts';

export const POST = (req: Request) => notYet() ?? pay(req);
