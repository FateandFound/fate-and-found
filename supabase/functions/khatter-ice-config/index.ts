import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const projectUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const turnKeyId = Deno.env.get("TURN_KEY_ID");
    const turnKeySecret = Deno.env.get("TURN_KEY_API_TOKEN");

    if (!projectUrl || !anonKey) return json({ error: "Supabase authentication is not configured." }, 503);

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
    if (!token) return json({ error: "Sign in is required." }, 401);

    const client = createClient(projectUrl, anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return json({ error: "Your session is invalid. Sign in again." }, 401);

    if (!turnKeyId || !turnKeySecret) {
      return json({ error: "Cloudflare TURN is not configured. Add TURN_KEY_ID and TURN_KEY_API_TOKEN to this Supabase Edge Function's secrets." }, 503);
    }

    const ttl = Math.min(Math.max(Number(Deno.env.get("TURN_TTL_SECONDS") || "86400"), 3600), 86400);
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(turnKeyId)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${turnKeySecret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl }),
      },
    );

    if (!response.ok) {
      const detail = await response.text();
      console.error("Cloudflare TURN credential request failed:", response.status, detail);
      return json({ error: "Cloudflare could not issue TURN credentials. Check the TURN key ID, secret, and account status." }, 502);
    }

    const payload = await response.json();
    if (!Array.isArray(payload?.iceServers) || payload.iceServers.length === 0) {
      return json({ error: "Cloudflare returned an invalid ICE server configuration." }, 502);
    }

    return json({ iceServers: payload.iceServers, expiresIn: ttl });
  } catch (error) {
    console.error("Khatter TURN configuration error:", error);
    return json({ error: "Could not create secure call relay credentials." }, 500);
  }
});
