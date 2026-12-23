import { schedule } from '@/lib/server/calendar';

export const GET = async (_: Request, { params }: { params: Promise<{ file: string }> }) => schedule((await params).file);
