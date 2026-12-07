import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://pinkfreakstudio.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function hash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (request) => {
  let diagnosticStage = "request-start";
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return reply({ error: "Method not allowed." }, 405);
  }

  try {
    diagnosticStage = "read-environment";
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const initialPin = Deno.env.get("DASHBOARD_SHARED_PIN");

    if (!supabaseUrl || !serviceKey || !anonKey) {
      return reply({ error: "Supabase environment variables are missing." }, 503);
    }

    diagnosticStage = "parse-request-body";
    const body = await request.json();
    diagnosticStage = "create-admin-client";
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (body.action === "set-pin") {
      const authorization = request.headers.get("Authorization") || "";
      const token = authorization.startsWith("Bearer ")
        ? authorization.slice(7)
        : "";

      if (!token) {
        return reply({ error: "Please sign in before changing the PIN." }, 401);
      }

      const userClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: "Bearer " + token } },
      });

      const userResult = await userClient.auth.getUser(token);
      if (userResult.error || !userResult.data.user) {
        return reply({ error: "Your session has expired. Sign in again." }, 401);
      }

      const permission = await userClient.rpc("is_fate_found_admin");
      if (permission.error || permission.data !== true) {
        return reply({ error: "You are not authorised to change the PIN." }, 403);
      }

      const newPin = typeof body.pin === "string" ? body.pin : "";
      if (!/^[0-9]{4}$/.test(newPin)) {
        return reply({ error: "The PIN must contain exactly four digits." }, 400);
      }

      const saved = await admin.from("dashboard_pin_config").upsert(
        {
          id: 1,
          pin_hash: await hash(newPin + ":" + serviceKey),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      );

      if (saved.error) {
        console.error("PIN_CONFIG_SAVE_ERROR", JSON.stringify({ code: saved.error.code, message: saved.error.message, details: saved.error.details, hint: saved.error.hint }));
        return reply({ error: "The new PIN could not be saved." }, 500);
      }

      return reply({ success: true });
    }

    diagnosticStage = "validate-pin";
    const pin = typeof body.pin === "string" ? body.pin : "";
    if (!/^[0-9]{4}$/.test(pin)) {
      return reply({ error: "Enter your four-digit PIN." }, 400);
    }

    diagnosticStage = "check-attempt-limit";
    const ip = request.headers.get("cf-connecting-ip") ||
      (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
    const ipHash = await hash(ip + ":" + serviceKey);
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();

    const attempts = await admin
      .from("dashboard_pin_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("attempted_at", since);

    if (attempts.error) {
      console.error("PIN_ATTEMPTS_CHECK_ERROR", JSON.stringify({ code: attempts.error.code, message: attempts.error.message, details: attempts.error.details, hint: attempts.error.hint }));
      return reply({ error: "Could not check PIN attempts." }, 500);
    }

    if ((attempts.count || 0) >= 5) {
      return reply({ error: "Too many attempts. Try again in 15 minutes." }, 429);
    }

    diagnosticStage = "load-pin-configuration";
    const config = await admin
      .from("dashboard_pin_config")
      .select("pin_hash")
      .eq("id", 1)
      .maybeSingle();

    if (config.error) {
      console.error("PIN_CONFIG_LOAD_ERROR", JSON.stringify({ code: config.error.code, message: config.error.message, details: config.error.details, hint: config.error.hint }));
      return reply({ error: "Could not load the PIN configuration." }, 500);
    }

    diagnosticStage = "compare-pin";
    const correct = config.data && config.data.pin_hash
      ? await hash(pin + ":" + serviceKey) === config.data.pin_hash
      : Boolean(initialPin && /^[0-9]{4}$/.test(initialPin) && pin === initialPin);

    if (!correct) {
      const recorded = await admin.from("dashboard_pin_attempts").insert({ ip_hash: ipHash });
      if (recorded.error) {
        console.error("PIN_ATTEMPT_RECORD_ERROR", JSON.stringify({ code: recorded.error.code, message: recorded.error.message, details: recorded.error.details, hint: recorded.error.hint }));
        return reply({ error: "Could not record the failed attempt." }, 500);
      }
      return reply({ error: "Incorrect PIN." }, 401);
    }

    diagnosticStage = "clear-attempts";
    const cleared = await admin.from("dashboard_pin_attempts").delete().eq("ip_hash", ipHash);
    if (cleared.error) console.error("PIN_ATTEMPT_CLEAR_ERROR", JSON.stringify({ code: cleared.error.code, message: cleared.error.message, details: cleared.error.details, hint: cleared.error.hint }));

    return reply({ success: true });
  } catch (error) {
    const diagnostic = {
      name: error && error.name ? String(error.name) : "UnknownError",
      message: error && error.message ? String(error.message) : String(error),
      stack: error && error.stack ? String(error.stack) : "",
      cause: error && error.cause ? String(error.cause) : "",
    };
    console.error("Dashboard PIN function failure at stage " + diagnosticStage + ": " + JSON.stringify(diagnostic));
    return reply({ error: "The PIN request failed. Check the function logs." }, 500);
  }
});
