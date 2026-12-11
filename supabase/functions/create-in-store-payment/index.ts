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
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  let paymentId: string | null = null;
  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!token || !url || !anonKey || !serviceKey || !stripeKey?.startsWith("sk_live_")) {
      throw new Error("Live Stripe and Supabase server configuration is incomplete.");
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
    const amount = Number(body?.amount);
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    const customerName = typeof body?.customerName === "string" ? body.customerName.trim().slice(0, 120) : "";
    const customerEmail = typeof body?.customerEmail === "string" ? body.customerEmail.trim().toLowerCase().slice(0, 254) : "";
    const reference = typeof body?.reference === "string" ? body.reference.trim().slice(0, 120) : "";
    if (!Number.isFinite(amount) || Math.round(amount * 100) < 50 || Math.round(amount * 100) > 1000000) {
      return json({ error: "Enter an amount between NZ$0.50 and NZ$10,000.00." }, 400);
    }
    if (!description || description.length > 160) return json({ error: "Enter a short item or sale description." }, 400);
    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      return json({ error: "Enter a valid customer email address." }, 400);
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const cents = Math.round(amount * 100);
    const { data: record, error: insertError } = await admin.from("finance_in_store_payments").insert({
      amount: (cents / 100).toFixed(2),
      description,
      customer_name: customerName || null,
      customer_email: customerEmail || null,
      reference: reference || null,
      created_by: authData.user.id,
    }).select("id").single();
    if (insertError) throw insertError;
    if (!record?.id) throw new Error("Could not create the in-store payment record.");
    const createdPaymentId: string = record.id;
    paymentId = createdPaymentId;

    const site = "https://pinkfreakstudio.github.io/fate-and-found";
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("success_url", site + "/admin/in-store-management/?payment=success&payment_id=" + encodeURIComponent(createdPaymentId));
    params.set("cancel_url", site + "/admin/in-store-management/?payment=cancel&payment_id=" + encodeURIComponent(createdPaymentId));
    params.set("client_reference_id", createdPaymentId);
    params.set("line_items[0][price_data][currency]", "nzd");
    params.set("line_items[0][price_data][unit_amount]", String(cents));
    params.set("line_items[0][price_data][product_data][name]", description);
    params.set("line_items[0][quantity]", "1");
    if (customerEmail) params.set("customer_email", customerEmail);
    params.set("metadata[payment_channel]", "in_store");
    params.set("metadata[in_store_payment_id]", createdPaymentId);
    params.set("metadata[reference]", reference || createdPaymentId);
    params.set("payment_intent_data[metadata][payment_channel]", "in_store");
    params.set("payment_intent_data[metadata][in_store_payment_id]", createdPaymentId);
    params.set("payment_intent_data[metadata][reference]", reference || createdPaymentId);

    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: "Bearer " + stripeKey, "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const session = await stripeResponse.json();
    if (!stripeResponse.ok || !session.url || !session.id) {
      throw new Error(session?.error?.message || "Stripe could not create the in-store payment.");
    }
    const { error: updateError } = await admin.from("finance_in_store_payments")
      .update({ stripe_checkout_session_id: session.id }).eq("id", createdPaymentId);
    if (updateError) throw updateError;
    return json({ paymentId: createdPaymentId, checkoutUrl: session.url, amount: cents / 100 });
  } catch (error) {
    if (paymentId) {
      const url = Deno.env.get("SUPABASE_URL");
      const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (url && key) {
        const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
        await admin.from("finance_in_store_payments").update({ payment_status: "failed" }).eq("id", paymentId);
      }
    }
    return json({ error: error instanceof Error ? error.message : "Could not create the in-store payment." }, 500);
  }
});
