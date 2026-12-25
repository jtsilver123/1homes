// The site plus the calendar schedule.
import site from 'vinext/server/fetch-handler';

export default {
  fetch: site.fetch,

  // Runs on the schedule in cloudflare.config.ts and reads every channel's calendar.
  async scheduled(event: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    if (!env.SYNC_KEY) throw new Error('SYNC_KEY is not set, so calendars were not synced.');
    const run = (path: string) => site.fetch(new Request(`https://sync.internal/api/${path}`, { method: 'POST', headers: { 'x-sync-key': env.SYNC_KEY } }), env, ctx);
    const r = await run('sync');
    const text = await r.text();
    if (!r.ok) throw new Error(`Calendar sync answered ${r.status}: ${text}`);
    console.log('Calendar sync', text);
    // From 9am in Cabo, four tries an hour: emails owners turned on, reminders to owners, and cards no longer needed.
    if (new Date(event.scheduledTime).getUTCHours() === 16) console.log('Daily', await (await run('daily')).text());
    // An hour later, since our host limits how much one run may do: what the building asks, for a home not looked at this week.
    if (new Date(event.scheduledTime).getUTCHours() === 17) console.log('Official rate', await (await run('official')).text());
    // Once a day, at 3am in Cabo: photos nobody uses any more.
    const at = new Date(event.scheduledTime);
    if (at.getUTCHours() === 10 && at.getUTCMinutes() < 15) console.log('Photos', await (await run('tidy')).text());
  },
};
