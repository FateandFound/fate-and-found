import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const recipients = ["Fateandfound1@gmail.com", "Rukumoanaw@gmail.com"];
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

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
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
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("DAILY_REPORT_FROM_EMAIL");
  if (!supabaseUrl || !serviceRoleKey || !resendKey || !fromEmail) {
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
    const [orders, returns, reviews, activity] = await Promise.all([
      supabase.from("orders").select("id,total,payment_status,order_status", { count: "exact" }).gte("created_at", start).lt("created_at", end),
      supabase.from("return_requests").select("id", { count: "exact", head: true }).gte("created_at", start).lt("created_at", end),
      supabase.from("product_reviews").select("id", { count: "exact", head: true }).gte("created_at", start).lt("created_at", end),
      supabase.from("admin_notifications").select("event_type,title,message,created_at").gte("created_at", start).lt("created_at", end).order("created_at", { ascending: false }).limit(30),
    ]);
    for (const result of [orders, returns, reviews, activity]) {
      if (result.error) throw result.error;
    }

    const orderRows = orders.data ?? [];
    const paidRows = orderRows.filter((order) => order.payment_status === "paid");
    const revenue = paidRows.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const pending = orderRows.filter((order) => order.payment_status === "pending").length;
    const activityRows = activity.data ?? [];
    const activityHtml = activityRows.length
      ? activityRows.map((item) => `<li><strong>${escapeHtml(item.title)}</strong><br>${escapeHtml(item.message)}</li>`).join("")
      : "<li>No recorded store activity today.</li>";

    const subject = `Fate & Found daily store report — ${dateString}`;
    const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#242424;line-height:1.5">
      <div style="max-width:640px;margin:0 auto;padding:24px">
      <h1 style="font-size:24px">Fate &amp; Found</h1><h2>Daily store report</h2>
      <p>${escapeHtml(dateString)} · New Zealand time</p>
      <table style="width:100%;border-collapse:collapse">
      <tr><td style="padding:10px;border-bottom:1px solid #ddd">New orders</td><td style="padding:10px;border-bottom:1px solid #ddd;text-align:right"><strong>${orderRows.length}</strong></td></tr>
      <tr><td style="padding:10px;border-bottom:1px solid #ddd">Paid orders</td><td style="padding:10px;border-bottom:1px solid #ddd;text-align:right"><strong>${paidRows.length}</strong></td></tr>
      <tr><td style="padding:10px;border-bottom:1px solid #ddd">Paid revenue</td><td style="padding:10px;border-bottom:1px solid #ddd;text-align:right"><strong>NZ$${revenue.toFixed(2)}</strong></td></tr>
      <tr><td style="padding:10px;border-bottom:1px solid #ddd">Pending payments</td><td style="padding:10px;border-bottom:1px solid #ddd;text-align:right"><strong>${pending}</strong></td></tr>
      <tr><td style="padding:10px;border-bottom:1px solid #ddd">Return requests</td><td style="padding:10px;border-bottom:1px solid #ddd;text-align:right"><strong>${returns.count ?? 0}</strong></td></tr>
      <tr><td style="padding:10px;border-bottom:1px solid #ddd">Product reviews</td><td style="padding:10px;border-bottom:1px solid #ddd;text-align:right"><strong>${reviews.count ?? 0}</strong></td></tr>
      </table>
      <h3>Store activity</h3><ul>${activityHtml}</ul>
      <p style="font-size:12px;color:#666">This automated report covers activity from midnight to midnight in Pacific/Auckland time.</p>
      </div></body></html>`;

    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: fromEmail, to: recipients, subject, html }),
    });
    const emailResult = await emailResponse.json();
    if (!emailResponse.ok) throw new Error(emailResult.message || "Email provider rejected the report.");

    const { error: finishError } = await supabase.from("daily_email_report_runs")
      .update({ status: "sent", sent_at: new Date().toISOString(), error_message: null })
      .eq("report_date", dateString);
    if (finishError) throw finishError;

    return Response.json({ sent: true, date: dateString, recipients, email_id: emailResult.id }, { headers: corsHeaders });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown email error";
    await supabase.from("daily_email_report_runs").update({ status: "failed", error_message: message.slice(0, 500) }).eq("report_date", dateString);
    return Response.json({ error: message }, { status: 500, headers: corsHeaders });
  }
});
