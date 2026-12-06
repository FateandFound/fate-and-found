"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setMessage("Password reset is not configured. Please contact the store administrator.");
      setReady(true);
      return;
    }

    let active = true;
    const client = supabase;
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || session) setHasSession(Boolean(session));
      if (event === "SIGNED_OUT") setHasSession(false);
      setReady(true);
    });

    client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      setHasSession(Boolean(data.session) && !error);
      setReady(true);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    if (password.length < 8) {
      setMessage("Choose a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("The passwords do not match. Check them and try again.");
      return;
    }

    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setUpdated(true);
    setPassword("");
    setConfirmPassword("");
    setMessage("Your password has been updated. You can now sign in to your account.");
  }

  return (
    <main className="admin-page">
      <div className="admin-top">
        <a href="/fate-and-found/account/">← Back to account</a>
        <span>FATE &amp; FOUND · PASSWORD RESET</span>
      </div>
      <section className="admin-login">
        <p className="eyebrow">ACCOUNT SECURITY</p>
        <h1>Choose a new <em>password.</em></h1>
        {!ready ? (
          <p>Checking your password reset link…</p>
        ) : updated ? (
          <>
            <p className="admin-message" role="status">{message}</p>
            <a className="button dark-button" href="/fate-and-found/account/">Return to account sign in</a>
          </>
        ) : !hasSession ? (
          <>
            <p>This reset link is missing or has expired. Request a new password reset email from the customer account page, then open the newest email.</p>
            {message && <p className="admin-message" role="status">{message}</p>}
            <a className="button dark-button" href="/fate-and-found/account/">Back to account sign in</a>
          </>
        ) : (
          <>
            <p>Enter your new password below. Use at least 8 characters.</p>
            <form onSubmit={updatePassword}>
              <label>New password
                <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} />
              </label>
              <label>Confirm new password
                <input type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} />
              </label>
              <button className="button dark-button" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
            </form>
            {message && <p className="admin-message" role="status">{message}</p>}
          </>
        )}
      </section>
    </main>
  );
}
