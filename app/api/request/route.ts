import { handler } from '@/lib/server/request';
import { refuseBots } from '@/lib/server/turnstile';

export const POST = async (req: Request) => await refuseBots(req) ?? handler(req);
