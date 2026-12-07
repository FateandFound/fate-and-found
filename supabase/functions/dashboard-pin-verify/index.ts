import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://pinkfreakstudio.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const bootstrapPin = Deno.env.get("DASHBOARD_SHARED_PIN");

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      console.error("Missing Supabase environment configuration.");
      return jsonResponse({ error: "Dashboard PIN protection is not configured correctly." }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Allow an authenticated Fate & Found administrator to change the shared PIN.
    if (body.action === "set-pin") {
      const authorization = req.headers.get("Authorization") ?? "";
      const accessToken = authorization.startsWith("Bearer ")
        ? authorization.slice("Bearer ".length)
        : "";

      if (!accessToken) {
        return jsonResponse({ error: "Sign in before changing the dashboard PIN." }, 401);
      }

      const userClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      });

      const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);
      if (userError || !userData.user) {
        return jsonResponse({ error: "Your session has expired. Sign in again." }, 401);
      }

      const { data: isAdmin, error: permissionError } =
        await userClient.rpc("is_fate_found_admin");

      if (permissionError || isAdmin !== true) {
        return jsonResponse({ error: "You are not authorised to change the dashboard PIN." }, 403);
      }

      const newPin = typeof body.pin === "string" ? body.pin : "";
      if (!/^[0-9]{4}$/.test(newPin)) {
        return jsonResponse({ error: "The new PIN must contain exactly four digits." }, 400);
      }

      const pinHash = await sha256(`${newPin}:${serviceRoleKey}`);
      const { error: saveError } = await adminClient
        .from("dashboard_pin_config")
        .upsert(
          {
            id: 1,
            pin_hash: pinHash,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" },
        );

      if (saveError) {
        console.error("Could not save dashboard PIN:", saveError);
        return jsonResponse({ error: "Could not save the new dashboard PIN." }, 500);
      }

      return jsonResponse({ success: true, message: "Dashboard PIN updated." });
    }

    // Verify the shared four-digit PIN before allowing the dashboard login screen.
    const suppliedPin = typeof body.pin === "string" ? body.pin : "";
    if (!/^[0-9]{4}$/.test(suppliedPin)) {
      return jsonResponse({ error: "Enter the four-digit PIN." }, 400);
    }

    const forwardedFor = req.headers.get("x-forwarded-for");
    const clientIp =
      req.headers.get("cf-connecting-ip") ??
      forwardedFor?.split(",")[0]?.trim() ??
      "unknown";
    const ipHash = await sha256(`${clientIp}:${serviceRoleKey}`);
    const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();

    const { count, error: countError } = await adminClient
      .from("dashboard_pin_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("attempted_at", windowStart);

    if (countError) {
      console.error("Could not check PIN attempts:", countError);
      return jsonResponse({ error: "Could not verify the PIN. Please try again." }, 500);
    }

    if ((count ?? 0) >= 5) {
      return jsonResponse({ error: "Too many incorrect attempts. Try again in 15 minutes." }, 429);
    }

    const { data: pinConfig, error: configError } = await adminClient
      .from("dashboard_pin_config")
      .select("pin_hash")
      .eq("id", 1)
      .maybeSingle();

    if (configError) {
      console.error("Could not load dashboard PIN configuration:", configError);
      return jsonResponse({ error: "Dashboard PIN configuration could not be loaded." }, 500);
    }

    const isCorrect = pinConfig?.pin_hash
      ? (await sha256(`${suppliedPin}:${serviceRoleKey}`)) === pinConfig.pin_hash
      : Boolean(
          bootstrapPin &&
          /^[0-9]{4}$/.test(bootstrapPin) &&
          suppliedPin === bootstrapPin
        );

    if (!isCorrect) {
      const { error: insertError } = await adminClient
        .from("dashboard_pin_attempts")
        .insert({ ip_hash: ipHash });

      if (insertError) {
        console.error("Could not record failed PIN attempt:", insertError);
        return jsonResponse({ error: "Could not verify the PIN. Please try again." }, 500);
      }

      return jsonResponse({ error: "That PIN is incorrect. Please try again." }, 401);
    }

    const { error: clearError } = await adminClient
      .from("dashboard_pin_attempts")
      .delete()
      .eq("ip_hash", ipHash);

    if (clearError) {
      console.error("Could not clear successful PIN attempts:", clearError);
    }

    return jsonResponse({ success: true });
  } catch (error) {
    console.error("Dashboard PIN operation failed:", error);
    return jsonResponse({ error: "Could not complete the PIN request. Please try again." }, 500);
  }
});
