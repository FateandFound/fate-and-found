import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let client: ReturnType<typeof createClient> | null = null;
  let createdOrderId: string | null = null;

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!url || !serviceKey) throw new Error("Order service is not configured.");
    if (!stripeKey || !stripeKey.startsWith("sk_live_")) {
      throw new Error("Live Stripe payments are not configured. Please contact the store.");
    }

    const body = await req.json();
    client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const authHeader = req.headers.get("Authorization") || "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    let customerUserId: string | null = null;
    if (accessToken) {
      const { data: authData, error: authError } = await client.auth.getUser(accessToken);
      if (!authError) customerUserId = authData.user?.id || null;
    }

    const { data: order, error } = await client.rpc("create_store_order", {
      p_customer_name: body.customer_name,
      p_customer_email: body.customer_email,
      p_customer_phone: body.customer_phone || null,
      p_fulfilment_method: body.fulfilment_method,
      p_shipping_address: body.shipping_address || null,
      p_customer_note: body.customer_note || null,
      p_items: body.items,
      p_shipping_rural: body.shipping_rural === true,
    });
    if (error) throw error;
    if (!order?.id || !order?.order_number) throw new Error("The order could not be created.");
    createdOrderId = order.id;

    if (customerUserId) {
      const { error: linkError } = await client
        .from("orders")
        .update({ customer_user_id: customerUserId })
        .eq("id", order.id);
      if (linkError) throw linkError;
    }

    const amount = Math.round(Number(order.total) * 100);
    if (!Number.isSafeInteger(amount) || amount < 50) {
      throw new Error("The order total is not a valid Stripe payment amount.");
    }

    const configuredSiteUrl = Deno.env.get("SITE_URL") || "https://fateandfound.github.io";
    const siteUrl = configuredSiteUrl.replace(/\/fate-and-found\/?$/, "").replace(/\/$/, "");
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("success_url", `${siteUrl}/checkout/success/?order=${encodeURIComponent(order.order_number)}&session_id={CHECKOUT_SESSION_ID}`);
    params.set("cancel_url", `${siteUrl}/bag/?checkout=cancelled&order=${encodeURIComponent(order.order_number)}`);
    params.set("customer_email", String(body.customer_email).trim());
    params.set("client_reference_id", order.id);
    params.set("expires_at", String(Math.floor(Date.now() / 1000) + 60 * 60));
    params.set("metadata[order_id]", order.id);
    params.set("metadata[order_number]", order.order_number);
    params.set("payment_intent_data[metadata][order_id]", order.id);
    params.set("payment_intent_data[metadata][order_number]", order.order_number);
    params.set("line_items[0][quantity]", "1");
    params.set("line_items[0][price_data][currency]", "nzd");
    params.set("line_items[0][price_data][unit_amount]", String(amount));
    params.set("line_items[0][price_data][product_data][name]", `Fate & Found order ${order.order_number}`);
    params.set("line_items[0][price_data][product_data][description]", "Pre-loved fashion order, including applicable delivery.");

    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
    });
    const session = await stripeResponse.json();
    if (!stripeResponse.ok || !session.url || !session.id) {
      throw new Error(session?.error?.message || "Stripe could not start checkout. Please try again.");
    }

    const { error: saveError } = await client
      .from("orders")
      .update({ stripe_checkout_session_id: session.id })
      .eq("id", order.id);
    if (saveError) throw saveError;

    return json({
      order: {
        id: order.id,
        order_number: order.order_number,
        total: order.total,
        currency: order.currency || "NZD",
      },
      checkout_url: session.url,
    }, 201);
  } catch (error) {
    if (client && createdOrderId) {
      // Release one-off stock if Stripe checkout could not be created.
      await client.from("orders")
        .update({ order_status: "cancelled", payment_status: "failed" })
        .eq("id", createdOrderId)
        .eq("payment_status", "pending");
    }
    const message = error instanceof Error ? error.message : "Unable to start checkout.";
    return json({ error: message }, 400);
  }
});
