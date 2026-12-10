"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useShoppingBag } from "@/lib/use-shopping-bag";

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
  weight_grams: number;
};
type ShippingSettings = { free_shipping_threshold: number; rural_surcharge: number; weight_rates: { max_grams: number; price: number }[] };

type CheckoutForm = {
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  fulfilment_method: "pickup" | "shipping";
  address_line1: string;
  suburb: string;
  city: string;
  postcode: string;
  shipping_rural: boolean;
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
  shipping_rural: false,
  customer_note: "",
};

export default function ShoppingBagPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const { bag, setBag, bagLoaded: loaded } = useShoppingBag();
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [productsLoadError, setProductsLoadError] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [form, setForm] = useState<CheckoutForm>(emptyForm);
  const [shippingSettings, setShippingSettings] = useState<ShippingSettings>({ free_shipping_threshold: 100, rural_surcharge: 6, weight_rates: [{max_grams:500,price:9.5},{max_grams:1000,price:12.5},{max_grams:2000,price:15.5},{max_grams:3000,price:18.5},{max_grams:5000,price:22.5}] });

  useEffect(() => {
    const client = supabase;
    if (!client) { setProductsLoadError(true); setProductsLoaded(true); return; }
    let active = true;

    const loadProducts = async () => {
      try {
        const { data, error } = await client
          .from("products")
          .select("id,name,category,price,size,brand,condition,images,stock_status,weight_grams")
          .eq("is_published", true)
          .order("created_at", { ascending: false });

        if (!active) return;
        if (error) { setProductsLoadError(true); return; }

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
          weight_grams: Number(item.weight_grams) || 500,
        })));

        try {
          const { data: settings } = await client
            .from("shipping_settings")
            .select("free_shipping_threshold,rural_surcharge,weight_rates")
            .eq("id", true)
            .maybeSingle();
          if (active && settings) setShippingSettings({
            free_shipping_threshold: Number(settings.free_shipping_threshold) || 100,
            rural_surcharge: Number(settings.rural_surcharge) || 6,
            weight_rates: Array.isArray(settings.weight_rates) ? settings.weight_rates : [],
          });
        } catch {
          // Keep the default shipping settings if this optional lookup fails.
        }
      } catch {
        if (active) setProductsLoadError(true);
      } finally {
        if (active) setProductsLoaded(true);
      }
    };

    void loadProducts();
    return () => { active = false; };
  }, []);

  const bagProducts = bag
    .map((id) => products.find((product) => product.id === id))
    .filter((product): product is Product => product !== undefined && product.status === "available");

  useEffect(() => {
    if (!loaded || !productsLoaded || productsLoadError) return;
    const availableIds = new Set(products.filter((product) => product.status === "available").map((product) => product.id));
    setBag((current) => current.filter((id) => availableIds.has(id)));
  }, [loaded, productsLoaded, productsLoadError, products, setBag]);
  const bagCount = productsLoaded && !productsLoadError ? bagProducts.length : bag.length;
  const subtotal = bagProducts.reduce((sum, product) => sum + product.price, 0);
  const parcelWeight = bagProducts.reduce((sum, product) => sum + product.weight_grams, 0) + (bagProducts.length ? 150 : 0);
  const weightRate = shippingSettings.weight_rates.slice().sort((a,b) => a.max_grams-b.max_grams).find((rate) => parcelWeight <= rate.max_grams);
  const baseShipping = subtotal >= shippingSettings.free_shipping_threshold ? 0 : (weightRate?.price ?? null);
  const shippingCost = form.fulfilment_method === "shipping" && baseShipping !== null ? baseShipping + (form.shipping_rural ? shippingSettings.rural_surcharge : 0) : 0;
  const orderTotal = subtotal + shippingCost;
  const bagCategories = new Set(bagProducts.map((product) => product.category));
  const suggestions = useMemo(() => {
    const available = products.filter((product) => product.status === "available" && !bag.includes(product.id));
    return available
      .sort((a, b) => Number(bagCategories.has(b.category)) - Number(bagCategories.has(a.category)))
      .slice(0, 4);
  }, [products, bag, bagCategories.size]);

  function addToBag(id: string) {
    const product = products.find((item) => item.id === id);
    if (!product || product.status !== "available") return;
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
          shipping_rural: form.fulfilment_method === "shipping" && form.shipping_rural,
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

      if (!data?.order?.order_number || typeof data?.checkout_url !== "string" || !data.checkout_url.startsWith("https://checkout.stripe.com/")) {
        throw new Error("Stripe did not return a valid secure checkout link. Please try again or contact us.");
      }
      window.location.assign(data.checkout_url);
      return;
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
          <p className="small-note" aria-live="polite">{bagCount} {bagCount === 1 ? "PIECE" : "PIECES"}</p>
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
              {!loaded || !productsLoaded ? (
                <div className="bag-page-empty"><p className="eyebrow">LOADING YOUR FINDS</p><h2>One moment, please.</h2></div>
              ) : productsLoadError ? (
                <div className="bag-page-empty"><p className="eyebrow">BAG TEMPORARILY UNAVAILABLE</p><h2>We could not load your finds.</h2><p>Your saved bag has been kept. Please refresh the page to try again.</p></div>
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
              <div className="bag-page-summary-row"><span>Parcel weight</span><span>{parcelWeight.toLocaleString("en-NZ")}g</span></div><div className="bag-page-summary-row"><span>Shipping</span><strong>{form.fulfilment_method === "pickup" ? "Free · collection" : baseShipping === null ? "Please contact us" : shippingCost === 0 ? "FREE" : `${shippingCost.toFixed(2)} NZD`}</strong></div><div className="bag-page-summary-row"><span>Estimated total</span><strong>${orderTotal.toFixed(2)} NZD</strong></div>
              <p className="bag-page-summary-note">Shipping is estimated from item weights plus a 150g packaging allowance. Free standard shipping applies to orders of $100 NZD or more. Rural delivery adds a $6.00 surcharge. Parcels over 5kg require a manual quote. Payment is completed securely through Stripe at checkout.</p>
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
                      <label className="bag-fulfilment-choice"><input type="checkbox" checked={form.shipping_rural} onChange={(event) => setForm({ ...form, shipping_rural: event.target.checked })} /> My delivery address is rural (+$6.00)</label>
                      {baseShipping === null && <p className="bag-page-error">This parcel is over 5kg. Please contact us for a delivery quote before submitting.</p>}
                    </>
                  )}
                  <label>ORDER NOTE <span>(OPTIONAL)</span><textarea rows={3} maxLength={1000} value={form.customer_note} onChange={(event) => setForm({ ...form, customer_note: event.target.value })} /></label>
                  {checkoutError && <p className="bag-page-error" role="alert">{checkoutError}</p>}
                  <button type="submit" className="button dark-button" disabled={checkoutBusy || (form.fulfilment_method === "shipping" && baseShipping === null)}>{checkoutBusy ? "Connecting to Stripe…" : "Pay securely with Stripe ↗"}</button>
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
