import { notYet } from '@/lib/phase';
import { send } from '@/lib/server/joining';

export const POST = (req: Request) => notYet() ?? send(req);
