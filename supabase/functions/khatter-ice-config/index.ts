import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const projectUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const sharedSecret = Deno.env.get("TURN_SHARED_SECRET");
    const urls = (Deno.env.get("TURN_URLS") || "").split(",").map((value) => value.trim()).filter(Boolean);
    if (!projectUrl || !anonKey) return json({ error: "Supabase auth is not configured." }, 503);

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
    if (!token) return json({ error: "Sign in is required." }, 401);
    const client = createClient(projectUrl, anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return json({ error: "Your session is invalid. Sign in again." }, 401);

    if (!sharedSecret || urls.length === 0) {
      return json({ error: "TURN relay is not configured. Set TURN_URLS and TURN_SHARED_SECRET in Supabase Edge Function secrets." }, 503);
    }

    const ttl = Math.min(Math.max(Number(Deno.env.get("TURN_TTL_SECONDS") || "3600"), 600), 86400);
    const expiry = Math.floor(Date.now() / 1000) + ttl;
    const username = `${expiry}:${data.user.id}`;
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(sharedSecret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
    const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(username));
    const credential = btoa(String.fromCharCode(...new Uint8Array(signature)));
    return json({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls, username, credential },
      ],
      expiresAt: new Date(expiry * 1000).toISOString(),
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not create call relay credentials." }, 500);
  }
});
