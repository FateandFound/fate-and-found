import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://pinkfreakstudio.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const sharedPin = Deno.env.get("DASHBOARD_SHARED_PIN");
    if (!url || !serviceKey || !sharedPin || !/^\d{4}$/.test(sharedPin)) {
      console.error("Dashboard PIN verification is not configured correctly.");
      return json({ error: "Dashboard PIN protection is not configured yet. Please contact an administrator." }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const suppliedPin = typeof body.pin === "string" ? body.pin : "";
    if (!/^\d{4}$/.test(suppliedPin)) return json({ error: "Enter the four-digit PIN." }, 400);

    const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const clientIp = req.headers.get("cf-connecting-ip") || forwarded || "unknown";
    const ipHash = await sha256(clientIp + ":" + serviceKey);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count, error: countError } = await admin
      .from("dashboard_pin_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("attempted_at", windowStart);
    if (countError) throw countError;
    if ((count || 0) >= 5) {
      return json({ error: "Too many incorrect attempts. Try again in 15 minutes." }, 429);
    }

    if (suppliedPin !== sharedPin) {
      const { error: insertError } = await admin.from("dashboard_pin_attempts").insert({ ip_hash: ipHash });
      if (insertError) throw insertError;
      return json({ error: "That PIN is incorrect. Please try again." }, 401);
    }

    await admin.from("dashboard_pin_attempts").delete().eq("ip_hash", ipHash);
    return json({ success: true });
  } catch (error) {
    console.error("Dashboard PIN verification failed:", error);
    return json({ error: "Could not verify the dashboard PIN. Please try again." }, 500);
  }
});
