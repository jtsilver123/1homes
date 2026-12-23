import { env } from 'cloudflare:workers';
import { addProof, dropProof, openProof } from '@/lib/server/joining';

export const POST = (req: Request) => addProof(req, env.PROOFS);
export const GET = (req: Request) => openProof(req, env.PROOFS);
export const DELETE = (req: Request) => dropProof(req, env.PROOFS);
