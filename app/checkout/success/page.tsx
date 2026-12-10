"use client";

import { useEffect } from "react";
import { useShoppingBag } from "@/lib/use-shopping-bag";

export default function CheckoutSuccessPage() {
  const { setBag, bagLoaded } = useShoppingBag();

  useEffect(() => {
    if (!bagLoaded) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has("order") && params.has("session_id")) setBag([]);
  }, [bagLoaded, setBag]);

  return (
    <main className="shopping-bag-page">
      <div className="bag-page-wrap">
        <section className="bag-page-success" role="status">
          <p className="eyebrow">PAYMENT SUBMITTED</p>
          <h1>Thank you for shopping <em>pre-loved.</em></h1>
          <p>Stripe has returned you to Fate &amp; Found after checkout. Your payment confirmation is being processed and your order will appear in our admin orders once the secure payment notification is received.</p>
          <p>If you have a question about your order, please contact Fate &amp; Found and include your Stripe receipt.</p>
          <a className="button dark-button" href="/fate-and-found/#home">Return to the shop ↗</a>
        </section>
      </div>
    </main>
  );
}
