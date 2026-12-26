import { signIn } from '@/lib/server/mcp';

export const dynamic = 'force-dynamic';
export const GET = () => signIn();
