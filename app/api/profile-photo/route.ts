import { notYet } from '@/lib/phase';
import { env } from 'cloudflare:workers';
import { handler } from '@/phase2/server/profile-photo';

export const POST = (req: Request) => notYet() ?? handler(req, env.PHOTOS);
