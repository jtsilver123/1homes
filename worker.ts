// The site plus the calendar schedule.
import site from 'vinext/server/fetch-handler';

export default {
  fetch: site.fetch,

  // Runs on the schedule in cloudflare.config.ts and reads every channel's calendar.
  async scheduled(_event: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    if (!env.SYNC_KEY) throw new Error('SYNC_KEY is not set, so calendars were not synced.');
    const r = await site.fetch(new Request('https://sync.internal/api/sync', { method: 'POST', headers: { 'x-sync-key': env.SYNC_KEY } }), env, ctx);
    const text = await r.text();
    if (!r.ok) throw new Error(`Calendar sync answered ${r.status}: ${text}`);
    console.log('Calendar sync', text);
  },
};
