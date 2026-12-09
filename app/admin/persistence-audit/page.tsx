"use client";

import { useState } from "react";
import { supabase, supabaseConfigError } from "@/lib/supabase";

type Result = { name: string; status: "passed" | "failed" | "info"; detail: string };

export default function PersistenceAuditPage() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [finishedAt, setFinishedAt] = useState<string | null>(null);

  async function runAudit() {
    if (!supabase || running) return;
    setRunning(true);
    setResults([]);
    setFinishedAt(null);
    const report: Result[] = [];
    const add = (name: string, status: Result["status"], detail: string) => {
      report.push({ name, status, detail });
      setResults([...report]);
    };
    let userId: string | null = null;
    let runId: string | null = null;
    let rowId: string | null = null;
    let filePath: string | null = null;
    let fileUploaded = false;

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session?.user) throw new Error("No active admin session. Sign in through the main dashboard first.");
      userId = sessionData.session.user.id;
      add("Supabase connection and session", "passed", "An authenticated session is available.");

      const { data: isAdmin, error: adminError } = await supabase.rpc("is_fate_found_admin");
      if (adminError) throw adminError;
      if (isAdmin !== true) throw new Error("The signed-in account does not pass the Fate & Found admin permission check.");
      add("Admin permission check", "passed", "The is_fate_found_admin() check returned true.");

      add("Dashboard section checks", "info", "Checking read access to the live tables used by dashboard sections. These checks do not change business records.");
      const sectionChecks: Array<[string, { error: { message: string } | null }]> = [
        ["Products & Inventory", await supabase.from("products").select("*").limit(1)],
        ["Online Orders", await supabase.from("orders").select("*").limit(1)],
        ["Order Items", await supabase.from("order_items").select("*").limit(1)],
        ["Clothing Intake", await supabase.from("clothing_intake").select("*").limit(1)],
        ["Sellers & Swaps", await supabase.from("seller_swap_records").select("*").limit(1)],
        ["Shipping Settings", await supabase.from("shipping_settings").select("*").limit(1)],
        ["Customer Enquiries", await supabase.from("customer_enquiries").select("*").limit(1)],
        ["Returns & Refunds", await supabase.from("return_requests").select("*").limit(1)],
        ["Product Reviews", await supabase.from("product_reviews").select("*").limit(1)],
        ["Style Archive Models", await supabase.from("style_models").select("*").limit(1)],
        ["Style Archive Looks", await supabase.from("style_looks").select("*").limit(1)],
        ["Shopping Guides", await supabase.from("shop_guides").select("*").limit(1)],
        ["Newsletter Subscribers", await supabase.from("newsletter_subscribers").select("*").limit(1)],
        ["Newsletter Campaigns", await supabase.from("newsletter_campaigns").select("*").limit(1)],
        ["Admin Notifications", await supabase.from("admin_notifications").select("*").limit(1)],
        ["Finance Expenses", await supabase.from("finance_expenses").select("*").limit(1)],
        ["Finance Income", await supabase.from("finance_income").select("*").limit(1)],
        ["Finance Documents", await supabase.from("finance_documents").select("*").limit(1)],
        ["Stripe Payout Records", await supabase.from("finance_stripe_payouts").select("*").limit(1)],
        ["Finance Settings", await supabase.from("finance_settings").select("*").limit(1)],
        ["Finance Refund Adjustments", await supabase.from("finance_refund_adjustments").select("*").limit(1)],
        ["Team Members", await supabase.from("team_members").select("*").limit(1)],
        ["Team Activity Log", await supabase.from("team_activity_log").select("*").limit(1)],
        ["Team Tasks", await supabase.from("team_tasks").select("*").limit(1)],
        ["Team Conversations", await supabase.from("team_conversations").select("*").limit(1)],
        ["Team Conversation Members", await supabase.from("team_conversation_members").select("*").limit(1)],
        ["Team Messages", await supabase.from("team_messages").select("*").limit(1)],
        ["Team Message Attachments", await supabase.from("team_message_attachments").select("*").limit(1)],
        ["Team Location Preferences", await supabase.from("team_location_preferences").select("*").limit(1)],
        ["Team Profiles", await supabase.from("team_member_profiles").select("*").limit(1)],
        ["Homepage & Theme Settings", await supabase.from("site_experience_settings").select("*").limit(1)],
        ["Homepage Videos", await supabase.from("homepage_videos").select("*").limit(1)],
        ["Admin Login History", await supabase.from("admin_login_history").select("*").limit(1)],
      ];
      for (const [section, result] of sectionChecks) {
        if (result.error) add(section + " read access", "failed", result.error.message);
        else add(section + " read access", "passed", "The dashboard can query this section's Supabase table.");
      }

      runId = crypto.randomUUID();
      const { data: inserted, error: insertError } = await supabase
        .from("admin_persistence_audit_tests")
        .insert({ created_by: userId, run_id: runId, label: "created" })
        .select("id, run_id, label")
        .single();
      if (insertError) throw insertError;
      if (!inserted?.id) throw new Error("The database did not return the new test row.");
      rowId = inserted.id;
      add("Database create", "passed", "Created an isolated test row.");

      const { data: selected, error: selectError } = await supabase
        .from("admin_persistence_audit_tests")
        .select("id, run_id, label")
        .eq("id", rowId)
        .eq("run_id", runId)
        .single();
      if (selectError) throw selectError;
      if (!selected || selected.label !== "created") throw new Error("The saved test row did not contain the expected value.");
      add("Database read", "passed", "Read back the exact test row.");

      const { data: updated, error: updateError } = await supabase
        .from("admin_persistence_audit_tests")
        .update({ label: "updated", updated_at: new Date().toISOString() })
        .eq("id", rowId)
        .eq("run_id", runId)
        .select("id, label")
        .single();
      if (updateError) throw updateError;
      if (!updated || updated.label !== "updated") throw new Error("The database update did not persist the expected value.");
      add("Database update", "passed", "Updated the isolated test row and verified the new value.");

      const contentBefore = "Fate & Found persistence audit test";
      const contentAfter = "Fate & Found persistence audit update test";
      filePath = userId + "/" + runId + "/persistence-check.txt";
      const { error: uploadError } = await supabase.storage
        .from("admin-audit-tests")
        .upload(filePath, new Blob([contentBefore], { type: "text/plain" }), {
          contentType: "text/plain",
          upsert: false,
        });
      if (uploadError) throw uploadError;
      fileUploaded = true;
      add("Storage upload", "passed", "Uploaded a temporary text file to the private audit bucket.");

      const { error: storageUpdateError } = await supabase.storage
        .from("admin-audit-tests")
        .update(filePath, new Blob([contentAfter], { type: "text/plain" }), {
          contentType: "text/plain",
        });
      if (storageUpdateError) throw storageUpdateError;
      add("Storage update", "passed", "Replaced the temporary file using the storage update operation.");

      const { data: downloaded, error: downloadError } = await supabase.storage
        .from("admin-audit-tests")
        .download(filePath);
      if (downloadError) throw downloadError;
      const downloadedText = await downloaded.text();
      if (downloadedText !== contentAfter) throw new Error("The downloaded file did not match the updated contents.");
      add("Storage read", "passed", "Downloaded the file and verified its updated contents.");

      const { error: fileDeleteError } = await supabase.storage
        .from("admin-audit-tests")
        .remove([filePath]);
      if (fileDeleteError) throw fileDeleteError;
      fileUploaded = false;
      add("Storage delete", "passed", "Deleted the temporary file.");
      
      const { error: rowDeleteError } = await supabase
        .from("admin_persistence_audit_tests")
        .delete()
        .eq("id", rowId)
        .eq("run_id", runId);
      if (rowDeleteError) throw rowDeleteError;
      rowId = null;
      add("Database delete", "passed", "Deleted the temporary database row.");
    } catch (error) {
      add("Audit operation", "failed", error instanceof Error ? error.message : "An unexpected audit error occurred.");
    } finally {
      let cleanupFailed = false;
      if (fileUploaded && filePath) {
        const { error } = await supabase.storage.from("admin-audit-tests").remove([filePath]);
        if (error) {
          cleanupFailed = true;
          add("File cleanup", "failed", "The temporary file could not be removed: " + error.message);
        } else {
          add("File cleanup", "passed", "Removed the temporary file after an interrupted test.");
        }
      }
      if (rowId && runId) {
        const { error } = await supabase.from("admin_persistence_audit_tests").delete().eq("id", rowId).eq("run_id", runId);
        if (error) {
          cleanupFailed = true;
          add("Database cleanup", "failed", "The temporary row could not be removed: " + error.message);
        } else {
          add("Database cleanup", "passed", "Removed the temporary database row after an interrupted test.");
        }
      }
      if (!cleanupFailed && !report.some((item) => item.status === "failed")) {
        add("Cleanup verification", "passed", "All temporary test data was removed.");
      } else if (cleanupFailed) {
        add("Cleanup verification", "failed", "Review the cleanup errors above before running the audit again.");
      }
      setFinishedAt(new Date().toLocaleString("en-NZ", { timeZone: "Pacific/Auckland" }));
      setRunning(false);
    }
  }

  const passed = results.filter((item) => item.status === "passed").length;
  const failed = results.filter((item) => item.status === "failed").length;

  if (!supabase) {
    return <main className="admin-page"><section className="admin-login"><h1>Storage &amp; Persistence Audit</h1><p>{supabaseConfigError || "Supabase is not configured."}</p><a className="button dark-button" href="/fate-and-found/admin/">Return to dashboard</a></section></main>;
  }

  return (
    <main className="admin-page admin-orders-page">
      <div className="admin-top">
        <a href="/fate-and-found/admin/team-hub/">← Team &amp; Administration</a>
        <span>FATE &amp; FOUND · SYSTEM CHECK</span>
      </div>
      <div className="admin-page-intro">
        <p className="eyebrow">ADMINISTRATION / SYSTEM HEALTH</p>
        <h1>Storage &amp; <em>persistence audit.</em></h1>
        <p>Run controlled database and private-storage tests, plus read-only connection checks for the live dashboard tables.</p>
      </div>
      <section className="admin-editor">
        <div className="admin-heading">
          <div><p className="eyebrow">SAFE TEST MODE</p><h2>Isolated test records only</h2></div>
        </div>
        <p className="admin-hint">The audit checks read access to the live dashboard tables, then uses a dedicated test table and private storage bucket for create, read, update and delete tests. It does not change products, customers, orders, seller records or financial records. Temporary test data is removed at the end of the run. A passing table read check confirms connection and read permission only; it does not prove that the section save form works.</p>
        <button className="button dark-button" type="button" onClick={() => void runAudit()} disabled={running}>
          {running ? "Running audit…" : "Run complete persistence audit"}
        </button>
      </section>
      {results.length > 0 && (
        <section className="admin-analytics-panel" aria-live="polite">
          <div className="admin-analytics-heading">
            <div><p className="eyebrow">AUDIT RESULTS</p><h2>{failed ? "Review required" : finishedAt ? "Audit finished" : "Audit running"}</h2></div>
            <span>{passed} passed · {failed} failed</span>
          </div>
          <div className="admin-analytics-list">
            {results.map((item, index) => (
              <div key={item.name + index}>
                <span><strong>{item.name}</strong><small>{item.detail}</small></span>
                <strong>{item.status === "passed" ? "Passed" : item.status === "failed" ? "Failed" : "Info"}</strong>
              </div>
            ))}
          </div>
          {finishedAt && <p className="admin-hint">Completed {finishedAt}. A passing result verifies the isolated audit resources; it does not automatically prove that every individual dashboard feature has been tested.</p>}
        </section>
      )}
      <p className="admin-dashboard-foot">FATE &amp; FOUND · PRIVATE ADMINISTRATION</p>
    </main>
  );
}
