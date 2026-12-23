import { env } from 'cloudflare:workers';
import { handler } from '@/lib/server/profile-photo';

export const POST = (req: Request) => handler(req, env.PHOTOS);
