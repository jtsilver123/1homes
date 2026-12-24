import { notYet } from '@/lib/phase';
import { send } from '@/phase2/server/joining';

export const POST = (req: Request) => notYet() ?? send(req);
