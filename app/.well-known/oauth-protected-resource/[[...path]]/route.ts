import { about } from '@/lib/server/mcp';

export const dynamic = 'force-dynamic';
export const GET = (req: Request) => about(req);
