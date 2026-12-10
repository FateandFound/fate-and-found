"use client";
import {useCallback,useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
type Item={id:string;product_name:string;quantity:number;line_total:number};
type Order={id:string;order_number:string;customer_name:string;customer_email:string;customer_phone:string|null;fulfilment_method:"pickup"|"shipping";shipping_address:Record<string,string>|null;customer_note:string|null;total:number;payment_status:string;order_status:string;stripe_payment_mode:"live"|"test";created_at:string;order_items:Item[]};
const statuses=["awaiting_payment","processing","ready_for_collection","dispatched","completed","cancelled"];
function pretty(value:string){return value.split("_").map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(" ");}
export default function OrdersAdmin(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[orders,setOrders]=useState<Order[]>([]),[message,setMessage]=useState(""),[busy,setBusy]=useState("");
 const load=useCallback(async()=>{if(!supabase)return;const {data,error}=await supabase.from("orders").select("*,order_items(*)").order("created_at",{ascending:false});if(error)setMessage(error.message);else setOrders((data||[]) as Order[]);},[]);
 useEffect(()=>{(async()=>{if(!supabase){setReady(true);return;}const {data}=await supabase.auth.getSession();if(data.session){const {data:ok,error}=await supabase.rpc("is_fate_found_admin");if(error)setMessage(error.message);if(ok===true){setAllowed(true);await load();}}setReady(true);})();},[load]);
 async function updateStatus(order:Order,status:string){if(!supabase)return;setBusy(order.id);const {error}=await supabase.from("orders").update({order_status:status,updated_at:new Date().toISOString()}).eq("id",order.id);setMessage(error?.message||"Order status updated.");if(!error)await load();setBusy("");}
 if(!ready)return <main className="admin-page"><p>Loading orders…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>Orders</h1><p>{message||"Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;
 return <main className="admin-page admin-orders-page"><div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · ORDERS</span><button className="text-button" onClick={load}>Refresh ↻</button></div>
 <div className="admin-page-intro"><p className="eyebrow">SALES &amp; FULFILMENT</p><h1>Customer <em>orders.</em></h1><p>Review what customers have ordered and keep each order moving.</p></div>
 {message&&<p className="admin-message" role="status">{message}</p>}
 <div className="admin-order-summary"><span>{orders.filter(o=>o.stripe_payment_mode!=="test").length} Live orders</span><span>{orders.filter(o=>o.stripe_payment_mode!=="test"&&o.payment_status==="paid").length} paid</span><span>{orders.filter(o=>o.stripe_payment_mode!=="test"&&!["completed","cancelled"].includes(o.order_status)).length} active</span><span>{orders.filter(o=>o.stripe_payment_mode==="test").length} Test transactions</span></div>
 {orders.length===0?<section className="admin-empty-state"><span>F&amp;F</span><h2>No orders yet.</h2><p>Customer orders will appear here once checkout is connected.</p></section>:
 <div className="admin-order-list">{orders.map(order=><article className="admin-order-card" key={order.id}>
  <header><div><span className="admin-order-number">{order.order_number}</span>{order.stripe_payment_mode==="test"&&<strong className="admin-message">TEST TRANSACTION · NOT FOR FULFILMENT</strong>}<small>{new Date(order.created_at).toLocaleString("en-NZ",{dateStyle:"medium",timeStyle:"short"})}</small></div><strong>NZ${Number(order.total).toFixed(2)}</strong></header>
  <div className="admin-order-customer"><strong>{order.customer_name}</strong><a href={"mailto:"+order.customer_email}>{order.customer_email}</a>{order.customer_phone&&<span>{order.customer_phone}</span>}</div>
  <div className="admin-order-details"><div><span>FULFILMENT</span><strong>{order.fulfilment_method==="pickup"?"Click & collect":"Delivery by mail"}</strong>{order.shipping_address&&<small>{Object.values(order.shipping_address).filter(Boolean).join(", ")}</small>}</div><div><span>PAYMENT</span><strong>{pretty(order.payment_status)}</strong></div><div><span>ORDER STATUS</span><select value={order.order_status} disabled={busy===order.id||order.stripe_payment_mode==="test"} onChange={e=>void updateStatus(order,e.target.value)}>{statuses.map(status=><option key={status} value={status}>{pretty(status)}</option>)}</select></div></div>
  <div className="admin-order-items">{order.order_items?.map(item=><div key={item.id}><span>{item.product_name} × {item.quantity}</span><strong>NZ${Number(item.line_total).toFixed(2)}</strong></div>)}</div>
  {order.customer_note&&<p className="admin-order-note">Customer note: {order.customer_note}</p>}
 </article>)}</div>}
 </main>;
}
