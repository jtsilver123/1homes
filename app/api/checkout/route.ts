import { handler } from '@/lib/server/checkout';
import { refuseBots } from '@/lib/server/turnstile';

export const POST = async (req: Request) => await refuseBots(req) ?? handler(req);
