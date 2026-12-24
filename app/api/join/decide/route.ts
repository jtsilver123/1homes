import { notYet } from '@/lib/phase';
import { env } from 'cloudflare:workers';
import { decide } from '@/phase2/server/joining';

export const POST = (req: Request) => notYet() ?? decide(req, env.PROOFS);
