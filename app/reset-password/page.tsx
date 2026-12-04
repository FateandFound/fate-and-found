"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("Checking your recovery link...");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setMessage("The password reset service is not configured.");
      return;
    }

    const client = supabase;
    let active = true;

    const checkSession = async () => {
      const { data } = await client.auth.getSession();
      if (!active) return;
      if (data.session) {
        setReady(true);
        setMessage("Enter a new password for your admin account.");
      } else {
        setMessage("This recovery link is invalid or has expired. Request a new password recovery email.");
      }
    };

    checkSession();

    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || session) {
        setReady(true);
        setMessage("Enter a new password for your admin account.");
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    if (password.length < 8) {
      setMessage("Use a password with at least 8 characters.");
      return;
    }

    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setPassword("");
    setReady(false);
    setMessage("Your password has been updated. You can now sign in at the admin page.");
  }

  return (
    <main className="min-h-screen bg-[#fbf6f2] px-6 py-16 text-[#493b39]">
      <section className="mx-auto max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <p className="text-xs uppercase tracking-[0.25em] text-[#a77d7c]">Fate & Found</p>
        <h1 className="mt-3 font-serif text-3xl">Reset your password</h1>
        <p className="mt-4 text-sm leading-6">{message}</p>
        {ready && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-sm">
              New password
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 w-full rounded-lg border border-[#e7d8d4] px-3 py-3 outline-none focus:border-[#b98787]"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#b98787] px-4 py-3 text-sm text-white disabled:opacity-60"
            >
              {saving ? "Updating..." : "Update password"}
            </button>
          </form>
        )}
        <a href="/fate-and-found/admin/" className="mt-6 inline-block text-sm underline underline-offset-4">
          Return to admin sign in
        </a>
      </section>
    </main>
  );
}
