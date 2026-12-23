import { env } from 'cloudflare:workers';
import { handler, openPhoto } from '@/lib/server/checks';

export const POST = (req: Request) => handler(req, env.PROOFS);
export const GET = (req: Request) => openPhoto(req, env.PROOFS);
