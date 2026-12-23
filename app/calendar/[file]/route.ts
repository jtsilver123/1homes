import { calendar } from '@/lib/server/calendar';

export const GET = async (_: Request, { params }: { params: Promise<{ file: string }> }) => calendar((await params).file);
