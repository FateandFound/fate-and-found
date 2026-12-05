"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  size: string;
  brand: string;
  condition: string;
  images: string[];
  status: "available" | "reserved" | "sold";
};

type CheckoutForm = {
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  fulfilment_method: "pickup" | "shipping";
  address_line1: string;
  suburb: string;
  city: string;
  postcode: string;
  customer_note: string;
};

const emptyForm: CheckoutForm = {
  customer_name: "",
  customer_email: "",
  customer_phone: "",
  fulfilment_method: "pickup",
  address_line1: "",
  suburb: "",
  city: "",
  postcode: "",
  customer_note: "",
};

export default function ShoppingBagPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [bag, setBag] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [form, setForm] = useState<CheckoutForm>(emptyForm);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("ff-bag") || "[]");
      if (Array.isArray(stored)) setBag([...new Set(stored.filter((id): id is string => typeof id === "string"))]);
    } catch {
      setBag([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem("ff-bag", JSON.stringify(bag));
  }, [bag, loaded]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase
      .from("products")
      .select("id,name,category,price,size,brand,condition,images,stock_status")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (!active) return;
        setProducts((data || []).map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          price: Number(item.price),
          size: item.size || "One size",
          brand: item.brand || "",
          condition: item.condition || "",
          images: item.images || [],
          status: item.stock_status,
        })));
      });
    return () => { active = false; };
  }, []);

  const bagProducts = bag
    .map((id) => products.find((product) => product.id === id))
    .filter((product): product is Product => Boolean(product));
  const subtotal = bagProducts.reduce((sum, product) => sum + product.price, 0);
  const bagCategories = new Set(bagProducts.map((product) => product.category));
  const suggestions = useMemo(() => {
    const available = products.filter((product) => product.status === "available" && !bag.includes(product.id));
    return available
      .sort((a, b) => Number(bagCategories.has(b.category)) - Number(bagCategories.has(a.category)))
      .slice(0, 4);
  }, [products, bag, bagCategories.size]);

  function addToBag(id: string) {
    setBag((current) => current.includes(id) ? current : [...current, id]);
  }

  function removeFromBag(id: string) {
    setBag((current) => current.filter((item) => item !== id));
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setCheckoutError("The store is not connected right now. Please try again later.");
      return;
    }
    if (bagProducts.length === 0) {
      setCheckoutError("Your bag is empty. Add an available piece before checking out.");
      return;
    }

    setCheckoutBusy(true);
    setCheckoutError("");
    try {
      const shippingAddress = form.fulfilment_method === "shipping" ? {
        address_line1: form.address_line1.trim(),
        suburb: form.suburb.trim(),
        city: form.city.trim(),
        postcode: form.postcode.trim(),
        country: "New Zealand",
      } : null;

      const { data, error } = await supabase.functions.invoke("create-order", {
        body: {
          customer_name: form.customer_name.trim(),
          customer_email: form.customer_email.trim(),
          customer_phone: form.customer_phone.trim() || null,
          fulfilment_method: form.fulfilment_method,
          shipping_address: shippingAddress,
          customer_note: form.customer_note.trim() || null,
          items: bagProducts.map((product) => ({ product_id: product.id, quantity: 1 })),
        },
      });
      if (error) {
        let detail = error.message || "The order could not be submitted.";
        try {
          const response = (error as { context?: Response }).context;
          if (response) {
            const body = await response.clone().json();
            if (typeof body.error === "string") detail = body.error;
          }
        } catch { /* Keep the original function error. */ }
        throw new Error(detail);
      }

      const number = data?.order?.order_number;
      if (!number) throw new Error("The order service did not return an order number. Please contact us before trying again.");
      setOrderNumber(number);
      const orderedIds = bagProducts.map((product) => product.id);
      setProducts((current) => current.map((product) => orderedIds.includes(product.id) ? { ...product, status: "reserved" } : product));
      setBag([]);
      setCheckoutOpen(false);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "We could not submit your order. Please try again.");
    } finally {
      setCheckoutBusy(false);
    }
  }

  return (
    <main className="shopping-bag-page">
      <header className="bag-page-header">
        <a href="/fate-and-found/#home" aria-label="Fate and Found home"><img src="/fate-and-found/logo.svg" alt="Fate & Found" /></a>
        <nav aria-label="Shopping navigation">
          <a href="/fate-and-found/#shop">CONTINUE SHOPPING</a>
          <a href="/fate-and-found/#collections">COLLECTIONS</a>
          <a href="/fate-and-found/#contact">CONTACT</a>
        </nav>
      </header>

      <div className="bag-page-wrap">
        <div className="bag-page-intro">
          <div>
            <p className="eyebrow">A FEW GOOD FINDS</p>
            <h1>Your shopping <em>bag.</em></h1>
            <p>Take another look at the pieces you've found. Every item is a one-off pre-loved find.</p>
          </div>
          <p className="small-note">{bagProducts.length} {bagProducts.length === 1 ? "PIECE" : "PIECES"}</p>
        </div>

        {orderNumber ? (
          <section className="bag-page-success" role="status">
            <p className="eyebrow">ORDER REQUEST RECEIVED</p>
            <h2>Thank you for shopping pre-loved.</h2>
            <strong>{orderNumber}</strong>
            <p>Your order request has been recorded. Payment is not available yet, so this is not a completed purchase. Fate &amp; Found will contact you about payment and {form.fulfilment_method === "pickup" ? "collection" : "shipping"} arrangements.</p>
            <a className="button dark-button" href="/fate-and-found/#shop">Continue shopping ↗</a>
          </section>
        ) : (
          <div className="bag-page-layout">
            <section className="bag-page-items" aria-label="Items in your bag">
              {!loaded || (products.length === 0 && bag.length > 0) ? (
                <div className="bag-page-empty"><p className="eyebrow">LOADING YOUR FINDS</p><h2>One moment, please.</h2></div>
              ) : bagProducts.length === 0 ? (
                <div className="bag-page-empty">
                  <p className="eyebrow">NOTHING IN HERE JUST YET</p>
                  <h2>Your next favourite is waiting.</h2>
                  <p>Explore the current edit and add a one-off piece to your bag.</p>
                  <a className="button dark-button" href="/fate-and-found/#shop">Explore the shop ↗</a>
                </div>
              ) : bagProducts.map((product) => (
                <article className="bag-page-item" key={product.id}>
                  {product.images[0] ? <img src={product.images[0]} alt={product.name} /> : <div className="bag-page-item-placeholder">F&amp;F</div>}
                  <div>
                    <h3>{product.name}</h3>
                    <p>{product.category} · Size {product.size}</p>
                    <small>{product.condition}{product.brand ? ` · ${product.brand}` : ""}</small>
                    <p><button type="button" className="text-button" onClick={() => removeFromBag(product.id)}>Remove</button></p>
                  </div>
                  <strong className="bag-page-item-price">${product.price.toFixed(2)}</strong>
                </article>
              ))}
            </section>

            <aside className="bag-page-summary">
              <h2>Order summary</h2>
              <div className="bag-page-summary-row"><span>Subtotal</span><strong>${subtotal.toFixed(2)} NZD</strong></div>
              <div className="bag-page-summary-row"><span>Shipping</span><span>Confirmed after request</span></div>
              <p className="bag-page-summary-note">These are one-off pieces. Your order request does not take payment. We will contact you to confirm payment and collection or delivery details.</p>
              {!checkoutOpen ? (
                <button type="button" className="button dark-button" disabled={bagProducts.length === 0} onClick={() => { setCheckoutError(""); setCheckoutOpen(true); }}>Continue to checkout ↗</button>
              ) : (
                <form className="bag-page-checkout" onSubmit={submitOrder}>
                  <p className="eyebrow">YOUR DETAILS</p>
                  <label>FULL NAME<input required minLength={2} maxLength={120} autoComplete="name" value={form.customer_name} onChange={(event) => setForm({ ...form, customer_name: event.target.value })} /></label>
                  <label>EMAIL ADDRESS<input type="email" required autoComplete="email" value={form.customer_email} onChange={(event) => setForm({ ...form, customer_email: event.target.value })} /></label>
                  <label>PHONE NUMBER <span>(OPTIONAL)</span><input type="tel" autoComplete="tel" value={form.customer_phone} onChange={(event) => setForm({ ...form, customer_phone: event.target.value })} /></label>
                  <fieldset>
                    <legend>HOW WOULD YOU LIKE TO RECEIVE YOUR ORDER?</legend>
                    <label className="bag-fulfilment-choice"><input type="radio" name="bag-fulfilment" checked={form.fulfilment_method === "pickup"} onChange={() => setForm({ ...form, fulfilment_method: "pickup" })} /> Click and collect</label>
                    <label className="bag-fulfilment-choice"><input type="radio" name="bag-fulfilment" checked={form.fulfilment_method === "shipping"} onChange={() => setForm({ ...form, fulfilment_method: "shipping" })} /> Shipping / mailed</label>
                  </fieldset>
                  {form.fulfilment_method === "shipping" && (
                    <>
                      <label>ADDRESS<input required autoComplete="address-line1" value={form.address_line1} onChange={(event) => setForm({ ...form, address_line1: event.target.value })} /></label>
                      <label>SUBURB<input required autoComplete="address-level3" value={form.suburb} onChange={(event) => setForm({ ...form, suburb: event.target.value })} /></label>
                      <label>CITY<input required autoComplete="address-level2" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /></label>
                      <label>POSTCODE<input required autoComplete="postal-code" value={form.postcode} onChange={(event) => setForm({ ...form, postcode: event.target.value })} /></label>
                    </>
                  )}
                  <label>ORDER NOTE <span>(OPTIONAL)</span><textarea rows={3} maxLength={1000} value={form.customer_note} onChange={(event) => setForm({ ...form, customer_note: event.target.value })} /></label>
                  {checkoutError && <p className="bag-page-error" role="alert">{checkoutError}</p>}
                  <button type="submit" className="button dark-button" disabled={checkoutBusy}>{checkoutBusy ? "Submitting…" : "Submit order request ↗"}</button>
                  <button type="button" className="text-button" onClick={() => setCheckoutOpen(false)}>Back to order summary</button>
                </form>
              )}
              {checkoutError && !checkoutOpen && <p className="bag-page-error" role="alert">{checkoutError}</p>}
            </aside>
          </div>
        )}

        <section className="bag-page-suggestions">
          <p className="eyebrow">{bagProducts.length ? "COMPLETE THE EDIT" : "A GOOD PLACE TO START"}</p>
          <h2>{bagProducts.length ? "You may also like." : "Pieces worth a look."}</h2>
          {suggestions.length ? (
            <div className="bag-page-suggestion-grid">
              {suggestions.map((product) => (
                <article className="bag-page-suggestion" key={product.id}>
                  {product.images[0] ? <img src={product.images[0]} alt={product.name} /> : <div className="bag-page-suggestion-placeholder">F&amp;F</div>}
                  <h3>{product.name}</h3>
                  <p>{product.category} · Size {product.size}</p>
                  <strong>${product.price.toFixed(2)} NZD</strong>
                  <button type="button" onClick={() => addToBag(product.id)}>Add to bag</button>
                </article>
              ))}
            </div>
          ) : <p className="bag-page-summary-note">New pieces will appear here as they are added to the shop.</p>}
        </section>
      </div>
    </main>
  );
}
