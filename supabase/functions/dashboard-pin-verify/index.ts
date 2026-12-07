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
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const bootstrapPin = Deno.env.get("DASHBOARD_SHARED_PIN");
    if (!url || !serviceKey || !anonKey) {
      console.error("Dashboard PIN function is missing Supabase configuration.");
      return json({ error: "Dashboard PIN protection is not configured correctly." }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    if (body.action === "set-pin") {
      const authHeader = req.headers.get("Authorization") || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
      if (!token) return json({ error: "Sign in before changing the dashboard PIN." }, 401);

      const userClient = createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: \`Bearer \${token}\` } },
      });
      const { data: userData, error: userError } = await userClient.auth.getUser(token);
      if (userError || !userData.user) return json({ error: "Your session has expired. Sign in again." }, 401);
      const { data: isAdmin, error: permissionError } = await userClient.rpc("is_fate_found_admin");
      if (permissionError || isAdmin !== true) return json({ error: "You are not authorised to change the dashboard PIN." }, 403);

      const newPin = typeof body.pin === "string" ? body.pin : "";
      if (!/^[0-9]{4}$/.test(newPin)) return json({ error: "The new PIN must contain exactly four digits." }, 400);
      const pinHash = await sha256(newPin + ":" + serviceKey);
      const { error: saveError } = await admin.from("dashboard_pin_config").upsert({
        id: 1,
        pin_hash: pinHash,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });
      if (saveError) throw saveError;
      return json({ success: true, message: "Dashboard PIN updated." });
    }

    const suppliedPin = typeof body.pin === "string" ? body.pin : "";
    if (!/^[0-9]{4}$/.test(suppliedPin)) return json({ error: "Enter the four-digit PIN." }, 400);

    const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const clientIp = req.headers.get("cf-connecting-ip") || forwarded || "unknown";
    const ipHash = await sha256(clientIp + ":" + serviceKey);
    const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count, error: countError } = await admin
      .from("dashboard_pin_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("attempted_at", windowStart);
    if (countError) throw countError;
    if ((count || 0) >= 5) return json({ error: "Too many incorrect attempts. Try again in 15 minutes." }, 429);

    const { data: pinConfig, error: configError } = await admin
      .from("dashboard_pin_config")
      .select("pin_hash")
      .eq("id", 1)
      .maybeSingle();
    if (configError) throw configError;

    const isCorrect = pinConfig?.pin_hash
      ? (await sha256(suppliedPin + ":" + serviceKey)) === pinConfig.pin_hash
      : !!bootstrapPin && /^[0-9]{4}$/.test(bootstrapPin) && suppliedPin === bootstrapPin;

    if (!isCorrect) {
      const { error: insertError } = await admin.from("dashboard_pin_attempts").insert({ ip_hash: ipHash });
      if (insertError) throw insertError;
      return json({ error: "That PIN is incorrect. Please try again." }, 401);
    }

    await admin.from("dashboard_pin_attempts").delete().eq("ip_hash", ipHash);
    return json({ success: true });
  } catch (error) {
    console.error("Dashboard PIN operation failed:", error);
    return json({ error: "Could not complete the PIN request. Please try again." }, 500);
  }
});
