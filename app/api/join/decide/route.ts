import { notYet } from '@/lib/phase';
import { env } from 'cloudflare:workers';
import { decide } from '@/lib/server/joining';

export const POST = (req: Request) => notYet() ?? decide(req, env.PROOFS);
