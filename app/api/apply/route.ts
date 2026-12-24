import { notYet } from '@/lib/phase';
import { handler } from '@/lib/server/apply';
import { refuseBots } from '@/lib/server/turnstile';

export const POST = async (req: Request) => notYet() ?? await refuseBots(req) ?? handler(req);
