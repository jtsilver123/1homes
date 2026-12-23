// Stripe tells us a stay was paid; the booking becomes confirmed.
const env = (k: string) => Deno.env.get(k) ?? "";

async function signed(raw: string, header: string) {
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!env("STRIPE_WEBHOOK_SECRET") || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(env("STRIPE_WEBHOOK_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const [k, v] of parts) {
    if (k !== "v1" || !/^[0-9a-f]{64}$/.test(v)) continue;
    const sig = Uint8Array.from(v.match(/../g)!, (h) => parseInt(h, 16));
    if (await crypto.subtle.verify("HMAC", key, sig, enc.encode(`${t}.${raw}`))) return true;
  }
  return false;
}

export async function handler(req: Request) {
  const raw = await req.text();
  if (!(await signed(raw, req.headers.get("stripe-signature") ?? ""))) return new Response("Bad signature", { status: 400 });
  const { type, data } = JSON.parse(raw), s = data.object;
  if (type === "checkout.session.completed" && s.payment_status === "paid" && s.client_reference_id) {
    const key = env("SUPABASE_SERVICE_ROLE_KEY");
    const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/confirm_payment`, {
      method: "POST", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_id: s.client_reference_id, p_session: s.id, p_amount: s.amount_total / 100 }),
    });
    if (!r.ok) return new Response("Database error", { status: 500 }); // Stripe retries
  }
  return new Response("ok");
}
Deno.serve(handler);
