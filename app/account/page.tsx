"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type CustomerOrder = {
  id: string;
  order_number: string;
  order_status: string;
  payment_status: string;
  total: number;
  currency: string;
  created_at: string;
};

export default function CustomerAccountPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [sessionReady, setSessionReady] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadAccount() {
    if (!supabase) { setSessionReady(true); setError("Customer accounts are temporarily unavailable."); return; }
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) { setUserEmail(""); setOrders([]); setSessionReady(true); return; }
    setUserEmail(user.email || "");
    if (new URLSearchParams(window.location.search).get("returnTo") === "checkout") {
      window.location.href = "/fate-and-found/?checkout=1";
      return;
    }
    const [{ data: profile }, { data: orderRows, error: orderError }] = await Promise.all([
      supabase.from("customer_profiles").select("full_name,phone").eq("user_id", user.id).maybeSingle(),
      supabase.from("orders").select("id,order_number,order_status,payment_status,total,currency,created_at").eq("customer_user_id", user.id).order("created_at", { ascending: false })
    ]);
    setFullName(profile?.full_name || String(user.user_metadata?.full_name || ""));
    setPhone(profile?.phone || "");
    if (orderError) setError("Your account is open, but order history could not be loaded yet.");
    else setOrders((orderRows || []) as CustomerOrder[]);
    setSessionReady(true);
  }

  useEffect(() => {
    const requestedMode = new URLSearchParams(window.location.search).get("mode");
    if (requestedMode === "signup" || requestedMode === "login") setMode(requestedMode);
    if (!supabase) { setSessionReady(true); setError("Customer accounts are temporarily unavailable."); return; }
    const { data: listener } = supabase.auth.onAuthStateChange(() => { void loadAccount(); });
    void loadAccount();
    return () => listener.subscription.unsubscribe();
  }, []);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "signup") {
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        const redirectTo = window.location.origin + "/fate-and-found/account/" + (new URLSearchParams(window.location.search).get("returnTo") === "checkout" ? "?returnTo=checkout" : "");
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() }, emailRedirectTo: redirectTo }
        });
        if (authError) throw authError;
        if (data.session) {
          setMessage("Your account has been created.");
          await loadAccount();
        } else {
          setMessage("Check your email to confirm your account. Once confirmed, return here and log in.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
        setMessage("You are now logged in.");
        await loadAccount();
        if (new URLSearchParams(window.location.search).get("returnTo") === "checkout") {
          window.location.href = "/fate-and-found/?checkout=1";
          return;
        }
      }
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not complete that request. Please try again.");
    } finally { setBusy(false); }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setError(""); setMessage("");
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) { setError("Please log in again."); setBusy(false); return; }
    const { error: saveError } = await supabase.from("customer_profiles").upsert({
      user_id: user.id, full_name: fullName.trim(), phone: phone.trim() || null, updated_at: new Date().toISOString()
    });
    if (saveError) setError(saveError.message);
    else {
      await supabase.auth.updateUser({ data: { full_name: fullName.trim() } });
      setMessage("Your details have been saved.");
    }
    setBusy(false);
  }

  async function requestPasswordReset() {
    if (!supabase) return;
    if (!email.trim()) { setError("Enter your email address first, then request a reset link."); return; }
    setBusy(true); setError(""); setMessage("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/fate-and-found/reset-password/" });
    setBusy(false);
    if (resetError) setError(resetError.message);
    else setMessage("If an account exists for that email, a password reset link has been sent.");
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUserEmail(""); setOrders([]); setMessage("You have been logged out.");
  }

  return <main className="customer-account-page">
    <header className="customer-account-header">
      <a href="/fate-and-found/">FATE &amp; FOUND</a>
      <a href="/fate-and-found/">← Back to shop</a>
    </header>
    <section className="customer-account-panel">
      <p className="eyebrow">FATE &amp; FOUND · CUSTOMER ACCOUNT</p>
      {!sessionReady ? <p>Loading your account…</p> : userEmail ? <>
        <div className="customer-account-title"><div><h1>Your <em>account.</em></h1><p>Signed in as {userEmail}</p></div><button className="button outline-button" type="button" onClick={signOut}>Log out</button></div>
        <section className="customer-account-section">
          <h2>Your details</h2>
          <form className="customer-account-form" onSubmit={saveProfile}>
            <label>FULL NAME<input required minLength={2} maxLength={120} value={fullName} onChange={e=>setFullName(e.target.value)}/></label>
            <label>EMAIL ADDRESS<input value={userEmail} readOnly/></label>
            <label>PHONE NUMBER<input type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
            <button className="button dark-button" disabled={busy}>{busy ? "Saving…" : "Save details"}</button>
          </form>
        </section>
        <section className="customer-account-section">
          <h2>Order history</h2>
          {orders.length ? <div className="customer-order-list">{orders.map(order=><article key={order.id}><div><strong>{order.order_number}</strong><small>{new Date(order.created_at).toLocaleDateString("en-NZ",{dateStyle:"medium"})}</small></div><span>{order.order_status.replace(/_/g," ")}</span><strong>${Number(order.total).toFixed(2)} {order.currency}</strong></article>)}</div> : <p>No orders are linked to this account yet. Guest orders are not automatically added to account history.</p>}
        </section>
      </> : <>
        <h1>{mode === "signup" ? <>Create your <em>account.</em></> : <>Welcome <em>back.</em></>}</h1>
        <p className="customer-account-intro">{mode === "signup" ? "Create an account to keep your details together and view future orders. You can still shop as a guest." : "Log in to view your account and order history. You can also continue shopping as a guest."}</p>
        <form className="customer-account-form" onSubmit={submitAuth}>
          {mode === "signup" && <label>FULL NAME<input required minLength={2} maxLength={120} autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)}/></label>}
          <label>EMAIL ADDRESS<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
          <label>PASSWORD<input required type="password" minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={e=>setPassword(e.target.value)}/></label>
          <button className="button dark-button" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}</button>
        </form>
        {mode === "login" && <button type="button" className="customer-forgot-password" disabled={busy} onClick={requestPasswordReset}>Forgot your password?</button>}
        <div className="customer-account-switch"><button type="button" onClick={()=>{setMode(mode === "login" ? "signup" : "login");setError("");setMessage("");}}>{mode === "login" ? "New to Fate & Found? Create an account" : "Already have an account? Log in"}</button></div>
      </>}
      {message && <p className="customer-account-message" role="status">{message}</p>}
      {error && <p className="customer-account-error" role="alert">{error}</p>}
    </section>
    <footer className="customer-account-footer"><a href="/fate-and-found/">Continue shopping</a><span>PRE-LOVED · RE-LOVED</span></footer>
  </main>;
}
