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
    const turnixToken = Deno.env.get("TURNIX_API_TOKEN");

    if (!projectUrl || !anonKey) {
      console.error("Khatter TURN: Supabase environment is incomplete.");
      return json({ error: "Call authentication is not configured." }, 503);
    }

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
    if (!token) return json({ error: "Sign in is required." }, 401);

    const client = createClient(projectUrl, anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return json({ error: "Your session is invalid. Sign in again." }, 401);

    if (!turnixToken) {
      console.error("Khatter TURN: TURNIX_API_TOKEN secret is missing.");
      return json({ error: "The Khatter call relay is not configured yet. Contact an administrator." }, 503);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    let relayResponse: Response;
    try {
      relayResponse = await fetch("https://turnix.io/api/v1/credentials/ice", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${turnixToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 3600 }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!relayResponse.ok) {
      const detail = await relayResponse.text();
      console.error("Turnix credential request failed:", relayResponse.status, detail);
      if (relayResponse.status === 429) {
        return json({ error: "The free TURN relay allowance has been reached. Try again after the allowance resets." }, 429);
      }
      return json({ error: "The call relay provider could not issue credentials. Check the Turnix project and API token." }, 502);
    }

    const payload = await relayResponse.json();
    if (!Array.isArray(payload?.iceServers) || payload.iceServers.length === 0) {
      console.error("Turnix returned an invalid ICE server response.");
      return json({ error: "The call relay provider returned an invalid configuration." }, 502);
    }

    return json({ iceServers: payload.iceServers, expiresAt: payload.expiresAt });
  } catch (error) {
    console.error("Khatter TURN configuration error:", error);
    return json({
      error: error instanceof Error && error.name === "AbortError"
        ? "The call relay provider timed out. Please try again."
        : "Could not securely obtain call relay credentials.",
    }, 502);
  }
});
