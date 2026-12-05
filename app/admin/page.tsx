"use client";
import {useEffect,useState} from "react";
import {supabase,supabaseConfigError} from "@/lib/supabase";
export default function AdminDashboard(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[message,setMessage]=useState("");
 const [stats,setStats]=useState({products:0,available:0,orders:0,active:0});
 useEffect(()=>{let live=true;(async()=>{if(!supabase){setMessage(supabaseConfigError||"Supabase is not configured.");setReady(true);return;}try{const {data}=await supabase.auth.getSession();if(data.session){const {data:ok,error}=await supabase.rpc("is_fate_found_admin");if(error)throw error;if(ok===true){setAllowed(true);const [p,o]=await Promise.all([supabase.from("products").select("id,stock_status",{count:"exact"}),supabase.from("orders").select("id,order_status",{count:"exact"})]);if(p.error)throw p.error;if(o.error)throw o.error;if(live)setStats({products:p.count||0,available:(p.data||[]).filter(x=>x.stock_status==="available").length,orders:o.count||0,active:(o.data||[]).filter(x=>!["completed","cancelled"].includes(x.order_status)).length});}}}catch(e){setMessage(e instanceof Error?e.message:"Could not load dashboard.");}finally{if(live)setReady(true);}})();return()=>{live=false;};},[]);
 async function signOut(){if(supabase)await supabase.auth.signOut();setAllowed(false);}
 if(!ready)return <main className="admin-page"><p>Loading dashboard…</p></main>;
 if(!supabase)return <main className="admin-page"><section className="admin-login"><h1>Admin setup</h1><p>{message}</p></section></main>;
 if(!allowed)return <main className="admin-page"><div className="admin-top"><a href="/fate-and-found/">← Back to shop</a><span>FATE &amp; FOUND · ADMIN</span></div><section className="admin-login"><p className="eyebrow">PRIVATE STORE MANAGEMENT</p><h1>Fate &amp; Found <em>admin.</em></h1><p>{message||"Sign in to your private admin account to continue."}</p><a className="button dark-button" href="/fate-and-found/admin/">Open admin sign-in ↗</a></section></main>;
 return <main className="admin-page admin-dashboard-page">
  <header className="admin-top admin-dashboard-top"><a href="/fate-and-found/">← View shop</a><span>FATE &amp; FOUND · STORE MANAGEMENT</span><button className="text-button" onClick={signOut}>Sign out</button></header>
  <section className="admin-welcome"><div><p className="eyebrow">YOUR STORE AT A GLANCE</p><h1>Good morning.<br/><em>Let’s get organised.</em></h1><p>Manage orders, products and the look of your store from one place.</p></div><div className="admin-welcome-mark">F&amp;F</div></section>
  {message&&<p className="admin-message" role="status">{message}</p>}
  <section className="admin-stat-grid"><article><span>PRODUCTS LISTED</span><strong>{stats.products}</strong><small>{stats.available} currently available</small></article><article><span>TOTAL ORDERS</span><strong>{stats.orders}</strong><small>{stats.active} active orders</small></article><article><span>ORDERS IN PROGRESS</span><strong>{stats.active}</strong><small>Not yet completed or cancelled</small></article></section>
  <section className="admin-section-block"><div className="admin-section-heading"><p className="eyebrow">STORE MANAGEMENT</p><h2>What would you like to do?</h2></div><div className="admin-nav-grid">
   <a href="/fate-and-found/admin/orders/"><span>01 · SALES</span><strong>Orders <b>↗</b></strong><small>Review customer orders, payments and fulfilment.</small></a>
   <a href="/fate-and-found/admin/products/"><span>02 · CATALOGUE</span><strong>Products <b>↗</b></strong><small>Add clothing, update prices, photos and availability.</small></a>
   <a href="/fate-and-found/admin/style-archive/"><span>03 · EDITORIAL</span><strong>Style Archive <b>↗</b></strong><small>Manage model profiles, campaigns and looks.</small></a>
   <a href="/fate-and-found/admin/experience/"><span>04 · WEBSITE</span><strong>Homepage &amp; theme <b>↗</b></strong><small>Change the appearance, music and homepage films.</small></a>
  </div></section><p className="admin-dashboard-foot">FATE &amp; FOUND · PRIVATE ADMINISTRATION</p>
 </main>;
}
