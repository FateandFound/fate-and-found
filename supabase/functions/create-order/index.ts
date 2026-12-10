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
    if (!url || !serviceKey) throw new Error("Order service is not configured.");
    const body = await req.json();
    const authHeader = req.headers.get("Authorization") || "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const requestedTestMode = body.stripe_test_mode === true;
    let stripeKey: string | undefined;
    let customerUserId: string | null = null;

    if (requestedTestMode) {
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
      if (!anonKey || !accessToken) {
        throw new Error("Test checkout is restricted to an authenticated Fate & Found owner.");
      }
      const callerClient = createClient(url, anonKey, {
        global: { headers: { Authorization: `Bearer ${accessToken}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await callerClient.auth.getUser(accessToken);
      if (userError || !userData.user) {
        throw new Error("Sign in with an authorised owner account to use Test checkout.");
      }
      const { data: isOwner, error: ownerError } = await callerClient.rpc("is_fate_found_owner");
      if (ownerError || isOwner !== true) {
        throw new Error("Test checkout is restricted to authorised Fate & Found owners.");
      }
      customerUserId = userData.user.id;
      stripeKey = Deno.env.get("STRIPE_TEST_SECRET_KEY");
      if (!stripeKey || !stripeKey.startsWith("sk_test_")) {
        throw new Error("Stripe Test mode is not configured yet. Add the Test secret key in Supabase.");
      }
    } else {
      stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
      if (!stripeKey || !stripeKey.startsWith("sk_live_")) {
        throw new Error("Live Stripe payments are not configured. Please contact the store.");
      }
      if (accessToken) {
        const serviceClient = createClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: authData, error: authError } = await serviceClient.auth.getUser(accessToken);
        if (!authError) customerUserId = authData.user?.id || null;
      }
    }

    client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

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

    const { error: orderModeError } = await client
      .from("orders")
      .update({
        stripe_payment_mode: requestedTestMode ? "test" : "live",
        ...(requestedTestMode ? { order_status: "cancelled" } : {}),
        ...(customerUserId ? { customer_user_id: customerUserId } : {}),
      })
      .eq("id", order.id);
    if (orderModeError) throw orderModeError;

    const amount = Math.round(Number(order.total) * 100);
    if (!Number.isSafeInteger(amount) || amount < 50) {
      throw new Error("The order total is not a valid Stripe payment amount.");
    }

    const siteUrl = (Deno.env.get("SITE_URL") || "https://pinkfreakstudio.github.io/fate-and-found").replace(/\/$/, "");
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("success_url", `${siteUrl}/checkout/success/?order=${encodeURIComponent(order.order_number)}&session_id={CHECKOUT_SESSION_ID}`);
    params.set("cancel_url", `${siteUrl}/bag/?checkout=cancelled&order=${encodeURIComponent(order.order_number)}`);
    params.set("customer_email", String(body.customer_email).trim());
    params.set("client_reference_id", order.id);
    params.set("expires_at", String(Math.floor(Date.now() / 1000) + 60 * 60));
    params.set("metadata[order_id]", order.id);
    params.set("metadata[order_number]", order.order_number);
    params.set("metadata[payment_mode]", requestedTestMode ? "test" : "live");
    params.set("payment_intent_data[metadata][order_id]", order.id);
    params.set("payment_intent_data[metadata][order_number]", order.order_number);
    params.set("payment_intent_data[metadata][payment_mode]", requestedTestMode ? "test" : "live");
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
