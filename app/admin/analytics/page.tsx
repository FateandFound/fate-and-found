"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Item = { product_name: string; quantity: number; line_total: number };
type Order = {
  id: string;
  total: number;
  payment_status: string;
  order_status: string;
  fulfilment_method: string;
  created_at: string;
  order_items: Item[];
};

const money = (value: number) => new Intl.NumberFormat("en-NZ", { style: "currency", currency: "NZD" }).format(value);
const monthLabel = (date: Date) => date.toLocaleDateString("en-NZ", { month: "short", year: "2-digit" });

export default function SalesAnalyticsAdmin() {
  const [ready, setReady] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [range, setRange] = useState("30");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    setMessage("");
    const pageSize = 500;
    const allRows: Order[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from("orders")
        .select("id,total,payment_status,order_status,fulfilment_method,created_at,order_items(product_name,quantity,line_total)")
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) {
        setMessage("Could not load the complete sales report: " + error.message);
        return;
      }
      const rows = (data || []) as Order[];
      allRows.push(...rows);
      if (rows.length < pageSize) break;
    }
    setOrders(allRows);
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

  const filtered = useMemo(() => {
    if (range === "all") return orders;
    const cutoff = Date.now() - Number(range) * 24 * 60 * 60 * 1000;
    return orders.filter((order) => new Date(order.created_at).getTime() >= cutoff);
  }, [orders, range]);

  const paid = filtered.filter((order) => order.payment_status === "paid");
  const paidRevenue = paid.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const averageOrder = paid.length ? paidRevenue / paid.length : 0;
  const awaitingPayment = filtered.filter((order) => order.payment_status === "pending").length;
  const active = filtered.filter((order) => !["completed", "cancelled"].includes(order.order_status)).length;

  const trend = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      const key = date.getFullYear() + "-" + date.getMonth();
      const revenue = orders.filter((order) => {
        const created = new Date(order.created_at);
        return order.payment_status === "paid" && created.getFullYear() + "-" + created.getMonth() === key;
      }).reduce((sum, order) => sum + Number(order.total || 0), 0);
      return { label: monthLabel(date), revenue };
    });
  }, [orders]);
  const maxRevenue = Math.max(1, ...trend.map((item) => item.revenue));

  const topProducts = useMemo(() => {
    const totals = new Map<string, { quantity: number; revenue: number }>();
    for (const order of paid) {
      for (const item of order.order_items || []) {
        const current = totals.get(item.product_name) || { quantity: 0, revenue: 0 };
        current.quantity += Number(item.quantity || 0);
        current.revenue += Number(item.line_total || 0);
        totals.set(item.product_name, current);
      }
    }
    return [...totals.entries()].map(([name, values]) => ({ name, ...values }))
      .sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [paid]);

  const statuses = ["awaiting_payment", "processing", "ready_for_collection", "dispatched", "completed", "cancelled"];
  const statusCounts = statuses.map((status) => ({
    label: status.split("_").map((word) => word[0].toUpperCase() + word.slice(1)).join(" "),
    count: filtered.filter((order) => order.order_status === status).length,
  }));

  if (!ready) return <main className="admin-page"><p>Loading sales analytics…</p></main>;
  if (!allowed) return <main className="admin-page"><section className="admin-login"><h1>Sales analytics</h1><p>{message || "Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;

  return (
    <main className="admin-page admin-orders-page">
      <div className="admin-top">
        <a href="/fate-and-found/admin/">← Dashboard</a>
        <span>FATE &amp; FOUND · SALES ANALYTICS</span>
        <button className="text-button" onClick={() => void load()}>Refresh ↻</button>
      </div>
      <div className="admin-page-intro">
        <p className="eyebrow">STORE PERFORMANCE</p>
        <h1>Sales <em>analytics.</em></h1>
        <p>Understand paid revenue, order activity and the pieces customers are buying.</p>
      </div>
      {message && <p className="admin-message" role="status">{message}</p>}
      <div className="admin-analytics-controls">
        <label>REPORTING PERIOD
          <select value={range} onChange={(event) => setRange(event.target.value)}>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All time</option>
          </select>
        </label>
        <span>Revenue includes orders marked as paid only.</span>
      </div>
      <section className="admin-analytics-stats">
        <article><span>PAID REVENUE</span><strong>{money(paidRevenue)}</strong><small>From {paid.length} paid orders</small></article>
        <article><span>PAID ORDERS</span><strong>{paid.length}</strong><small>{filtered.length} orders in this period</small></article>
        <article><span>AVERAGE ORDER VALUE</span><strong>{money(averageOrder)}</strong><small>Paid revenue ÷ paid orders</small></article>
        <article><span>ACTIVE ORDERS</span><strong>{active}</strong><small>{awaitingPayment} awaiting payment</small></article>
      </section>
      <section className="admin-analytics-panel">
        <div className="admin-analytics-heading"><div><p className="eyebrow">REVENUE TREND</p><h2>Last six months</h2></div><span>NZD · paid orders</span></div>
        <div className="admin-revenue-chart" role="img" aria-label="Paid revenue by month for the last six months">
          {trend.map((item) => <div className="admin-revenue-column" key={item.label}><strong>{money(item.revenue)}</strong><div className="admin-revenue-track"><span style={{ height: (item.revenue / maxRevenue * 100) + "%" }} /></div><small>{item.label}</small></div>)}
        </div>
      </section>
      <div className="admin-analytics-grid">
        <section className="admin-analytics-panel">
          <div className="admin-analytics-heading"><div><p className="eyebrow">PRODUCT PERFORMANCE</p><h2>Top-selling pieces</h2></div></div>
          {topProducts.length ? <div className="admin-analytics-list">{topProducts.map((item) => <div key={item.name}><span>{item.name}<small>{item.quantity} sold</small></span><strong>{money(item.revenue)}</strong></div>)}</div> : <p className="admin-analytics-empty">Paid product sales will appear here.</p>}
        </section>
        <section className="admin-analytics-panel">
          <div className="admin-analytics-heading"><div><p className="eyebrow">ORDER FULFILMENT</p><h2>Order statuses</h2></div></div>
          <div className="admin-analytics-list">{statusCounts.map((item) => <div key={item.label}><span>{item.label}</span><strong>{item.count}</strong></div>)}</div>
        </section>
      </div>
      <p className="admin-dashboard-foot">REPORTS USE ORDER DATA AVAILABLE IN FATE &amp; FOUND · REFRESH TO LOAD THE LATEST FIGURES</p>
    </main>
  );
}
