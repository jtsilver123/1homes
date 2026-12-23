import { env } from 'cloudflare:workers';
import { handler } from '@/lib/server/photos';

export const POST = (req: Request) => handler(req, env.PHOTOS);
