import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const recipients = "Keianamw@gmail.com, Rukumoanaoneroawainohu@gmail.com";
const timezone = "Pacific/Auckland";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-cron-secret",
};

function getLocalDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function getOffsetMilliseconds(date: Date) {
  const value = new Intl.DateTimeFormat("en", {
    timeZone: timezone, timeZoneName: "longOffset",
  }).formatToParts(date).find((part) => part.type === "timeZoneName")?.value ?? "GMT+12:00";
  const match = value.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!match) return 12 * 60 * 60 * 1000;
  const minutes = (Number(match[2]) * 60 + Number(match[3])) * (match[1] === "+" ? 1 : -1);
  return minutes * 60 * 1000;
}

function localMidnightUtc(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);
  const approximate = new Date(Date.UTC(year, month - 1, day, 12));
  return new Date(Date.UTC(year, month - 1, day) - getOffsetMilliseconds(approximate)).toISOString();
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  const cronSecret = Deno.env.get("DAILY_REPORT_CRON_SECRET");
  if (!cronSecret || request.headers.get("x-cron-secret") !== cronSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
  }

  const now = new Date();
  const local = getLocalDateParts(now);
  const hour = Number(new Intl.DateTimeFormat("en-NZ", {
    timeZone: timezone, hour: "2-digit", hourCycle: "h23",
  }).format(now));
  const minute = Number(new Intl.DateTimeFormat("en-NZ", {
    timeZone: timezone, minute: "2-digit",
  }).format(now));

  // The database job runs hourly in UTC; this local-time gate follows NZ daylight saving automatically.
  if (hour !== 8 || minute > 10) {
    return Response.json({ skipped: true, reason: "Outside the 8:00 am New Zealand send window." }, { headers: corsHeaders });
  }

  const dateString = `${local.year}-${local.month}-${local.day}`;
  const nextDate = new Date(Date.UTC(Number(local.year), Number(local.month) - 1, Number(local.day) + 1));
  const nextDateString = `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, "0")}-${String(nextDate.getUTCDate()).padStart(2, "0")}`;
  const start = localMidnightUtc(dateString);
  const end = localMidnightUtc(nextDateString);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const emailjsServiceId = Deno.env.get("EMAILJS_SERVICE_ID");
  const emailjsTemplateId = Deno.env.get("EMAILJS_DAILY_REPORT_TEMPLATE_ID");
  const emailjsPublicKey = Deno.env.get("EMAILJS_PUBLIC_KEY");
  const emailjsPrivateKey = Deno.env.get("EMAILJS_PRIVATE_KEY");
  if (!supabaseUrl || !serviceRoleKey || !emailjsServiceId || !emailjsTemplateId || !emailjsPublicKey || !emailjsPrivateKey) {
    return Response.json({ error: "Daily report secrets are not fully configured." }, { status: 500, headers: corsHeaders });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: existing } = await supabase.from("daily_email_report_runs")
    .select("status,started_at").eq("report_date", dateString).maybeSingle();
  if (existing?.status === "sent") {
    return Response.json({ skipped: true, reason: "Today's report has already been sent." }, { headers: corsHeaders });
  }
  if (existing?.status === "sending" && Date.now() - new Date(existing.started_at).getTime() < 30 * 60 * 1000) {
    return Response.json({ skipped: true, reason: "Today's report is already being sent." }, { headers: corsHeaders });
  }

  const runWrite = await supabase.from("daily_email_report_runs").upsert({
    report_date: dateString, status: "sending", started_at: now.toISOString(), sent_at: null, error_message: null,
  });
  if (runWrite.error) return Response.json({ error: "Could not record report run." }, { status: 500, headers: corsHeaders });

  try {
    const [orders, returns, reviews, enquiries, activity] = await Promise.all([
      supabase.from("orders").select("id,total,payment_status,order_status", { count: "exact" }).gte("created_at", start).lt("created_at", end),
      supabase.from("return_requests").select("id", { count: "exact", head: true }).gte("created_at", start).lt("created_at", end),
      supabase.from("product_reviews").select("id", { count: "exact", head: true }).gte("created_at", start).lt("created_at", end),
      supabase.from("customer_enquiries").select("id", { count: "exact", head: true }).gte("created_at", start).lt("created_at", end),
      supabase.from("admin_notifications").select("event_type,title,message,created_at").gte("created_at", start).lt("created_at", end).order("created_at", { ascending: false }).limit(30),
    ]);
    for (const result of [orders, returns, reviews, enquiries, activity]) {
      if (result.error) throw result.error;
    }

    const orderRows = orders.data ?? [];
    const paidRows = orderRows.filter((order) => order.payment_status === "paid");
    const revenue = paidRows.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const pending = orderRows.filter((order) => order.payment_status === "pending").length;
    const activityRows = activity.data ?? [];
    const activityText = activityRows.length
      ? activityRows.map((item) => `• ${item.title}: ${item.message}`).join("\n")
      : "No recorded store activity today.";

    const reportText = [
      "FATE & FOUND — DAILY STORE REPORT",
      `Date: ${dateString} (New Zealand time)`,
      "",
      `New orders: ${orderRows.length}`,
      `Paid orders: ${paidRows.length}`,
      `Paid revenue: NZ$${revenue.toFixed(2)}`,
      `Pending payments: ${pending}`,
      `New enquiries: ${enquiries.count ?? 0}`,
      `Return requests: ${returns.count ?? 0}`,
      `Product reviews: ${reviews.count ?? 0}`,
      "",
      "STORE ACTIVITY",
      activityText,
      "",
      "This automated report covers midnight to midnight in Pacific/Auckland time.",
    ].join("\n");

    const emailResponse = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: emailjsServiceId,
        template_id: emailjsTemplateId,
        user_id: emailjsPublicKey,
        accessToken: emailjsPrivateKey,
        template_params: {
          to_email: recipients,
          report_date: dateString,
          new_orders: String(orderRows.length),
          paid_orders: String(paidRows.length),
          paid_revenue: `NZ$${revenue.toFixed(2)}`,
          pending_payments: String(pending),
          new_enquiries: String(enquiries.count ?? 0),
          return_requests: String(returns.count ?? 0),
          product_reviews: String(reviews.count ?? 0),
          activity: activityText,
          report_text: reportText,
          subject: `Fate & Found daily store report — ${dateString}`,
        },
      }),
    });
    const emailResult = await emailResponse.text();
    if (!emailResponse.ok) throw new Error(`EmailJS rejected the report (${emailResponse.status}): ${emailResult.slice(0, 300)}`);

    const { error: finishError } = await supabase.from("daily_email_report_runs")
      .update({ status: "sent", sent_at: new Date().toISOString(), error_message: null })
      .eq("report_date", dateString);
    if (finishError) throw finishError;

    return Response.json({ sent: true, date: dateString, recipients, provider: "EmailJS" }, { headers: corsHeaders });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown email error";
    await supabase.from("daily_email_report_runs").update({ status: "failed", error_message: message.slice(0, 500) }).eq("report_date", dateString);
    return Response.json({ error: message }, { status: 500, headers: corsHeaders });
  }
});
