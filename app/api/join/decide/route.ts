import { env } from 'cloudflare:workers';
import { decide } from '@/lib/server/joining';

export const POST = (req: Request) => decide(req, env.PROOFS);
