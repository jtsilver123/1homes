// The calendar link pasted into Airbnb, Vrbo and others: /functions/v1/calendar?key=...
const env = (k: string) => Deno.env.get(k) ?? "";
export async function handler(req: Request) {
  const k = new URL(req.url).searchParams.get("key") ?? "", key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!/^[0-9a-f-]{36}$/.test(k)) return new Response("Not found", { status: 404 });
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/export_calendar`, {
    method: "POST", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ p_key: k }),
  });
  // An error, never an empty calendar: an empty one would reopen booked dates.
  if (!r.ok) return new Response("Unavailable", { status: 503 });
  const list = await r.json();
  if (!list) return new Response("Not found", { status: 404 });
  const d = (s: string) => s.replaceAll("-", ""), now = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const ev = list.flatMap((b: { id: string; start: string; end: string }) => ["BEGIN:VEVENT", `UID:${b.id}@direct`, `DTSTAMP:${now}`,
    `DTSTART;VALUE=DATE:${d(b.start)}`, `DTEND;VALUE=DATE:${d(b.end)}`, "SUMMARY:Not available", "END:VEVENT"]);
  return new Response(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//direct//EN", ...ev, "END:VCALENDAR", ""].join("\r\n"),
    { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" } });
}
Deno.serve(handler);
