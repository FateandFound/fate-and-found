"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setError("Password reset is temporarily unavailable. Please contact the store administrator.");
      return;
    }
    setBusy(true);
    setMessage("");
    setError("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + "/fate-and-found/reset-password/"
    });
    setBusy(false);
    if (resetError) setError(resetError.message);
    else setMessage("If an account exists for that email, a password reset link has been sent. Check your inbox.");
  }

  return (
    <main className="customer-account-page">
      <header className="customer-account-header">
        <a href="/fate-and-found/">FATE &amp; FOUND</a>
        <a href="/fate-and-found/account/">← Back to login</a>
      </header>
      <section className="customer-account-panel">
        <p className="eyebrow">FATE &amp; FOUND · ACCOUNT SECURITY</p>
        <h1>Forgot your <em>password?</em></h1>
        <p className="customer-account-intro">Enter the email address linked to your account. We’ll send you a secure link to choose a new password.</p>
        <form className="customer-account-form" onSubmit={submit}>
          <label>EMAIL ADDRESS
            <input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} />
          </label>
          <button className="button dark-button" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
        {message && <p className="customer-account-message" role="status">{message}</p>}
        {error && <p className="customer-account-error" role="alert">{error}</p>}
      </section>
      <footer className="customer-account-footer"><a href="/fate-and-found/account/">Return to login</a><span>PRE-LOVED · RE-LOVED</span></footer>
    </main>
  );
}
