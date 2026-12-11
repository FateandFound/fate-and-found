import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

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
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
    const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
    const vapidSubject = Deno.env.get("VAPID_SUBJECT");
    if (!token || !url || !anonKey || !serviceKey || !vapidPublic || !vapidPrivate || !vapidSubject) {
      return json({ error: "Khatter push notifications are not fully configured." }, 503);
    }

    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Sign in is required." }, 401);
    const { data: isAdmin, error: adminError } = await authClient.rpc("is_fate_found_admin");
    if (adminError || isAdmin !== true) return json({ error: "Admin access is required." }, 403);

    const body = await req.json();
    const callId = typeof body?.callId === "string" ? body.callId : "";
    if (!callId) return json({ error: "A call ID is required." }, 400);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: call, error: callError } = await admin.from("team_calls")
      .select("id,caller_id,callee_id,call_type,status")
      .eq("id", callId).maybeSingle();
    if (callError) throw callError;
    if (!call || call.caller_id !== authData.user.id || call.status !== "ringing") {
      return json({ error: "The call is unavailable." }, 404);
    }

    const [{ data: profile }, { data: caller }, { data: subscriptions, error: subscriptionsError }] = await Promise.all([
      admin.from("team_member_profiles").select("display_name").eq("user_id", call.caller_id).maybeSingle(),
      admin.auth.admin.getUserById(call.caller_id),
      admin.from("khatter_push_subscriptions").select("id,subscription").eq("user_id", call.callee_id),
    ]);
    if (subscriptionsError) throw subscriptionsError;
    const callerName = profile?.display_name?.trim() || caller.user?.email || "A team member";
    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const payload = JSON.stringify({
      title: call.call_type === "video" ? "Incoming video call" : "Incoming voice call",
      body: callerName + " is calling you on Khatter.",
      tag: "khatter-call-" + call.id,
      data: {
        callId: call.id,
        url: "/fate-and-found/admin/?acceptCall=" + encodeURIComponent(call.id),
      },
    });

    const results = await Promise.all((subscriptions || []).map(async (row) => {
      try {
        await webpush.sendNotification(row.subscription, payload, { TTL: 60 });
        await admin.from("khatter_push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);
        return true;
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number })?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("khatter_push_subscriptions").delete().eq("id", row.id);
        }
        return false;
      }
    }));
    return json({ sent: results.filter(Boolean).length, attempted: results.length });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not send Khatter notification." }, 500);
  }
});
