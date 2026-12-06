import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new Error("Order service is not configured.");
    const body = await req.json();
    const client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const authHeader = req.headers.get("Authorization") || "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    let customerUserId: string | null = null;
    if (accessToken) {
      const { data: authData, error: authError } = await client.auth.getUser(accessToken);
      if (authError) throw new Error("Your login session could not be verified. Please log in again or continue as a guest.");
      customerUserId = authData.user?.id || null;
    }
    const { data, error } = await client.rpc("create_store_order", {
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
    if (customerUserId && data?.id) {
      const { error: linkError } = await client.from("orders").update({ customer_user_id: customerUserId }).eq("id", data.id);
      if (linkError) throw linkError;
    }
    return new Response(JSON.stringify({ order: data }), { status: 201, headers: { ...cors, "Content-Type": "application/json" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create order.";
    return new Response(JSON.stringify({ error: message }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
