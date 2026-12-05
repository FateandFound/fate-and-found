"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Order = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  total: number;
  payment_status: string;
  order_status: string;
  created_at: string;
};

type Customer = {
  email: string;
  name: string;
  phone: string | null;
  orders: Order[];
  totalPaid: number;
  lastOrder: string;
};

function money(value: number) {
  return new Intl.NumberFormat("en-NZ", { style: "currency", currency: "NZD" }).format(value);
}

export default function CustomersAdmin() {
  const [ready, setReady] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("orders")
      .select("id,order_number,customer_name,customer_email,customer_phone,total,payment_status,order_status,created_at")
      .order("created_at", { ascending: false });
    if (error) setMessage(error.message);
    else setOrders((data || []) as Order[]);
  }, []);

  useEffect(() => {
    (async () => {
      if (!supabase) { setReady(true); return; }
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        const { data: isAdmin, error } = await supabase.rpc("is_fate_found_admin");
        if (error) setMessage(error.message);
        if (isAdmin === true) { setAllowed(true); await load(); }
      }
      setReady(true);
    })();
  }, [load]);

  const customers = useMemo<Customer[]>(() => {
    const grouped = new Map<string, Customer>();
    for (const order of orders) {
      const email = order.customer_email.trim().toLowerCase();
      if (!email) continue;
      const existing = grouped.get(email);
      if (existing) {
        existing.orders.push(order);
        existing.totalPaid += order.payment_status === "paid" ? Number(order.total) : 0;
        if (!existing.phone && order.customer_phone) existing.phone = order.customer_phone;
      } else {
        grouped.set(email, {
          email,
          name: order.customer_name,
          phone: order.customer_phone,
          orders: [order],
          totalPaid: order.payment_status === "paid" ? Number(order.total) : 0,
          lastOrder: order.created_at,
        });
      }
    }
    return [...grouped.values()].sort((a, b) => b.lastOrder.localeCompare(a.lastOrder));
  }, [orders]);

  const filtered = customers.filter((customer) =>
    [customer.name, customer.email, customer.phone || ""].some((value) =>
      value.toLowerCase().includes(query.trim().toLowerCase())
    )
  );
  const activeCustomer = customers.find((customer) => customer.email === selected) || null;
  const repeatCustomers = customers.filter((customer) => customer.orders.length > 1).length;
  const paidRevenue = orders.reduce((sum, order) => sum + (order.payment_status === "paid" ? Number(order.total) : 0), 0);

  if (!ready) return <main className="admin-page"><p>Loading customers…</p></main>;
  if (!allowed) return <main className="admin-page"><section className="admin-login"><h1>Customers</h1><p>{message || "Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;

  return (
    <main className="admin-page admin-orders-page">
      <div className="admin-top">
        <a href="/fate-and-found/admin/">← Dashboard</a>
        <span>FATE &amp; FOUND · CUSTOMERS</span>
        <button className="text-button" onClick={() => void load()}>Refresh ↻</button>
      </div>
      <div className="admin-page-intro">
        <p className="eyebrow">CUSTOMER RELATIONSHIPS</p>
        <h1>Your <em>customers.</em></h1>
        <p>Customer profiles are securely compiled from submitted store orders.</p>
      </div>
      {message && <p className="admin-message" role="status">{message}</p>}
      <div className="admin-order-summary">
        <span>{customers.length} customers</span>
        <span>{repeatCustomers} repeat customers</span>
        <span>{money(paidRevenue)} paid revenue</span>
      </div>
      <label className="admin-search-label">
        SEARCH CUSTOMERS
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email or phone…" />
      </label>
      {filtered.length === 0 ? (
        <section className="admin-empty-state"><span>F&amp;F</span><h2>{customers.length ? "No matching customers." : "No customers yet."}</h2><p>Customers will appear here after they submit an order request.</p></section>
      ) : (
        <div className="admin-order-list">
          {filtered.map((customer) => (
            <article className="admin-order-card" key={customer.email}>
              <header>
                <div><span className="admin-order-number">{customer.name}</span><small>{customer.email}</small></div>
                <strong>{customer.orders.length} {customer.orders.length === 1 ? "order" : "orders"}</strong>
              </header>
              <div className="admin-order-details">
                <div><span>PHONE</span><strong>{customer.phone || "Not provided"}</strong></div>
                <div><span>PAID WITH STORE</span><strong>{money(customer.totalPaid)}</strong></div>
                <div><span>LAST ORDER</span><strong>{new Date(customer.lastOrder).toLocaleDateString("en-NZ")}</strong></div>
              </div>
              <button className="text-button" onClick={() => setSelected(selected === customer.email ? null : customer.email)}>
                {selected === customer.email ? "Hide order history ↑" : "View order history ↗"}
              </button>
              {selected === customer.email && (
                <div className="admin-order-items">
                  {customer.orders.map((order) => (
                    <div key={order.id}>
                      <span>{order.order_number} · {new Date(order.created_at).toLocaleDateString("en-NZ")} · {order.order_status.replaceAll("_", " ")}</span>
                      <strong>{money(Number(order.total))} · {order.payment_status}</strong>
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="admin-dashboard-foot">CUSTOMER INFORMATION IS VISIBLE TO AUTHORISED STORE ADMINS ONLY</p>
    </main>
  );
}
