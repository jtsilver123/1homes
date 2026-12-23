// Reads each channel's iCal link into the bookings table. Run by the owner's Sync button or on a schedule.
const env = (k: string) => Deno.env.get(k) ?? "";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info" };
const rest = (path: string, method: string, body?: unknown, token = env("SUPABASE_SERVICE_ROLE_KEY")) => fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, {
  method, headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
});

export function parse(text: string) {
  if (!/BEGIN:VCALENDAR/.test(text) || !/END:VCALENDAR/.test(text)) throw new Error("That link did not return a calendar.");
  const out: { uid: string; start: string; end: string; block: boolean; name: string }[] = [];
  let e: Record<string, string> | null = null;
  for (const l of text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    if (l === "BEGIN:VEVENT") e = {};
    else if (l === "END:VEVENT") {
      if (e?.start && e.status !== "CANCELLED") {
        const end = e.end > e.start ? e.end : new Date(Date.parse(e.start) + 864e5).toISOString().slice(0, 10), s = e.summary ?? "";
        out.push({ uid: e.uid || `${e.start}_${end}`, start: e.start, end, block: /not available|blocked|unavailable/i.test(s), name: s });
      }
      e = null;
    } else if (e) {
      const m = /^([A-Z]+)[^:]*:(.*)$/.exec(l);
      if (!m) continue;
      const d = /^(\d{4})(\d\d)(\d\d)/.exec(m[2]);
      if (m[1] === "DTSTART" && d) e.start = `${d[1]}-${d[2]}-${d[3]}`;
      else if (m[1] === "DTEND" && d) e.end = `${d[1]}-${d[2]}-${d[3]}`;
      else if (["UID", "SUMMARY", "STATUS"].includes(m[1])) e[m[1].toLowerCase()] = m[2].trim();
    }
  }
  return [...new Map(out.map((x) => [x.uid, x])).values()];
}

export async function handler(req: Request) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const cron = env("SYNC_KEY") && req.headers.get("x-sync-key") === env("SYNC_KEY");
  if (!cron) {
    const t = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    const r = t && await rest("rpc/is_admin", "POST", {}, t);
    if (!r || !r.ok || (await r.json()) !== true) return new Response("Forbidden", { status: 403, headers: cors });
  }
  const list = await (await rest("channels?import_url=neq.&select=id,name,import_url", "GET")).json();
  const results = [];
  for (const c of list) {
    try {
      if (!c.import_url.startsWith("https://")) throw new Error("The calendar link must start with https.");
      const f = await fetch(c.import_url, { signal: AbortSignal.timeout(15000) });
      if (!f.ok) throw new Error(`The calendar link answered ${f.status}.`);
      const r = await rest("rpc/sync_channel", "POST", { p_id: c.id, p_events: parse(await f.text()) });
      if (!r.ok) throw new Error((await r.json()).message);
      results.push({ name: c.name, ok: true });
    } catch (e) { // Keep the dates we already have; show the owner what went wrong.
      await rest(`channels?id=eq.${c.id}`, "PATCH", { last_error: (e as Error).message });
      results.push({ name: c.name, ok: false, error: (e as Error).message });
    }
  }
  return new Response(JSON.stringify(results), { headers: { ...cors, "content-type": "application/json" } });
}
Deno.serve(handler);
