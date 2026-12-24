import { notYet } from '@/lib/phase';
import { env } from 'cloudflare:workers';
import { addProof, dropProof, openProof } from '@/lib/server/joining';

export const POST = (req: Request) => notYet() ?? addProof(req, env.PROOFS);
export const GET = (req: Request) => notYet() ?? openProof(req, env.PROOFS);
export const DELETE = (req: Request) => notYet() ?? dropProof(req, env.PROOFS);
