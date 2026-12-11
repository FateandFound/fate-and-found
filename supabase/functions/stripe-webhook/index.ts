import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, "0")).join("");
}

async function verifyStripeSignature(payload: string, signatureHeader: string, secret: string): Promise<boolean> {
  const parts = signatureHeader.split(",").map((part) => part.split("=", 2));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || signatures.length === 0 || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;

  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = hex(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(`${timestamp}.${payload}`)));
  return signatures.some((signature) => {
    if (signature.length !== digest.length) return false;
    let difference = 0;
    for (let index = 0; index < digest.length; index++) {
      difference |= digest.charCodeAt(index) ^ signature.charCodeAt(index);
    }
    return difference === 0;
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!webhookSecret || !url || !serviceKey) {
      throw new Error("Stripe webhook is not configured.");
    }

    const payload = await req.text();
    const signature = req.headers.get("Stripe-Signature") || "";
    if (!(await verifyStripeSignature(payload, signature, webhookSecret))) {
      return json({ error: "Invalid Stripe signature." }, 400);
    }

    const event = JSON.parse(payload);
    const session = event?.data?.object;
    if (!session?.id) return json({ received: true });

    const supportedEvents = new Set([
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "checkout.session.async_payment_failed",
      "checkout.session.expired",
      "refund.created",
      "refund.updated",
      "refund.failed",
    ]);
    if (!supportedEvents.has(event.type)) return json({ received: true });

    const client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Refund events are matched to the original order through the verified PaymentIntent.
    // The Stripe refund ID is unique, so webhook retries update one record instead of duplicating it.
    if (event.type === "refund.created" || event.type === "refund.updated" || event.type === "refund.failed") {
      const refund = session;
      const paymentIntent = typeof refund.payment_intent === "string"
        ? refund.payment_intent
        : refund.payment_intent?.id || null;
      if (!paymentIntent || String(refund.currency || "").toLowerCase() !== "nzd") {
        return json({ received: true });
      }
      const { data: refundOrder, error: refundOrderError } = await client
        .from("orders")
        .select("id,order_number")
        .eq("stripe_payment_intent_id", paymentIntent)
        .maybeSingle();
      if (refundOrderError) throw refundOrderError;
      if (!refundOrder) return json({ received: true });

      const allowedRefundStatuses = new Set(["pending", "requires_action", "succeeded", "failed", "canceled"]);
      const refundStatus = allowedRefundStatuses.has(refund.status) ? refund.status : "pending";
      const refundAmount = Number(refund.amount) / 100;
      const refundTimestamp = Number(refund.created);
      if (!refund.id || !Number.isFinite(refundAmount) || refundAmount <= 0 || !Number.isFinite(refundTimestamp)) {
        throw new Error("Stripe refund event contains invalid refund details.");
      }
      const { error: refundSaveError } = await client
        .from("finance_refund_adjustments")
        .upsert({
          stripe_refund_id: refund.id,
          refund_date: new Date(refundTimestamp * 1000).toISOString().slice(0, 10),
          order_id: refundOrder.id,
          order_number: refundOrder.order_number,
          amount: refundAmount,
          currency: "NZD",
          reason: refund.reason || null,
          status: refundStatus,
          source: "stripe_webhook",
          updated_at: new Date().toISOString(),
        }, { onConflict: "stripe_refund_id" });
      if (refundSaveError) throw refundSaveError;
      return json({ received: true });
    }

    // In-store QR payments use their own ledger and never create or modify website orders.
    if (session.metadata?.payment_channel === "in_store") {
      const paymentId = session.metadata?.in_store_payment_id;
      if (!paymentId) return json({ received: true });
      const { data: inStorePayment, error: inStoreLookupError } = await client
        .from("finance_in_store_payments")
        .select("id,payment_status,stripe_checkout_session_id")
        .eq("id", paymentId)
        .maybeSingle();
      if (inStoreLookupError) throw inStoreLookupError;
      if (!inStorePayment || inStorePayment.stripe_checkout_session_id !== session.id) {
        return json({ received: true });
      }
      if (
        event.type === "checkout.session.completed" && session.payment_status === "paid" ||
        event.type === "checkout.session.async_payment_succeeded"
      ) {
        if (inStorePayment.payment_status !== "paid") {
          const paymentIntent = typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id || null;
          const { error } = await client.from("finance_in_store_payments").update({
            payment_status: "paid",
            stripe_payment_intent_id: paymentIntent,
            paid_at: new Date().toISOString(),
          }).eq("id", paymentId).eq("stripe_checkout_session_id", session.id);
          if (error) throw error;
        }
      } else if (
        event.type === "checkout.session.async_payment_failed" ||
        event.type === "checkout.session.expired"
      ) {
        if (inStorePayment.payment_status !== "paid") {
          const { error } = await client.from("finance_in_store_payments").update({
            payment_status: event.type === "checkout.session.expired" ? "expired" : "failed",
          }).eq("id", paymentId).eq("stripe_checkout_session_id", session.id);
          if (error) throw error;
        }
      }
      return json({ received: true });
    }

    const orderId = session.metadata?.order_id;
    if (!orderId) return json({ received: true });

    const { data: order, error: lookupError } = await client
      .from("orders")
      .select("id,payment_status,order_status,stripe_checkout_session_id")
      .eq("id", orderId)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!order || order.stripe_checkout_session_id !== session.id) {
      // Ignore unrelated or superseded sessions; acknowledge to prevent endless retries.
      return json({ received: true });
    }

    const paid = (
      event.type === "checkout.session.async_payment_succeeded" ||
      (event.type === "checkout.session.completed" && session.payment_status === "paid")
    );

    if (paid) {
      if (order.payment_status !== "paid") {
        const paymentIntent = typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id || null;
        const { error } = await client.from("orders").update({
          payment_status: "paid",
          payment_method: "stripe",
          stripe_payment_intent_id: paymentIntent,
          order_status: "processing",
          updated_at: new Date().toISOString(),
        }).eq("id", orderId).eq("stripe_checkout_session_id", session.id);
        if (error) throw error;
      }
    } else if (
      event.type === "checkout.session.async_payment_failed" ||
      event.type === "checkout.session.expired"
    ) {
      if (order.payment_status !== "paid" && order.order_status !== "cancelled") {
        const { error } = await client.from("orders").update({
          payment_status: "failed",
          order_status: "cancelled",
          updated_at: new Date().toISOString(),
        }).eq("id", orderId).eq("stripe_checkout_session_id", session.id);
        if (error) throw error;
      }
    }

    return json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing failed.";
    return json({ error: message }, 500);
  }
});
