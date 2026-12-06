"use client";
import {useEffect,useState} from "react";
import {supabase,supabaseConfigError} from "@/lib/supabase";
export default function AdminDashboard(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[signedIn,setSignedIn]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [stats,setStats]=useState({products:0,available:0,orders:0,active:0});
 async function loadStats(){if(!supabase)return;const [p,o]=await Promise.all([supabase.from("products").select("id,stock_status",{count:"exact"}),supabase.from("orders").select("id,order_status",{count:"exact"})]);if(p.error)throw p.error;if(o.error)throw o.error;setStats({products:p.count||0,available:(p.data||[]).filter(x=>x.stock_status==="available").length,orders:o.count||0,active:(o.data||[]).filter(x=>!["completed","cancelled"].includes(x.order_status)).length});}
 async function checkAdmin(){if(!supabase)return;const {data,error}=await supabase.rpc("is_fate_found_admin");if(error)throw error;setAllowed(data===true);if(data===true)await loadStats();else setMessage("This account is signed in but is not authorised to manage Fate & Found.");}
 useEffect(()=>{let live=true;(async()=>{if(!supabase){setMessage(supabaseConfigError||"Supabase is not configured.");setReady(true);return;}try{const {data}=await supabase.auth.getSession();if(data.session){setSignedIn(true);await checkAdmin();}}catch(e){setMessage(e instanceof Error?e.message:"Could not load dashboard.");}finally{if(live)setReady(true);}})();return()=>{live=false;};},[]);
 async function signIn(event:React.FormEvent<HTMLFormElement>){event.preventDefault();if(!supabase)return;setBusy(true);setMessage("");try{const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;setSignedIn(true);setPassword("");await checkAdmin();}catch(e){setMessage(e instanceof Error?e.message:"Could not sign in.");}finally{setBusy(false);}}
 async function signOut(){if(supabase)await supabase.auth.signOut();setAllowed(false);setSignedIn(false);setMessage("You have signed out.");}
 if(!ready)return <main className="admin-page"><p>Loading dashboard…</p></main>;
 if(!supabase)return <main className="admin-page"><section className="admin-login"><h1>Admin setup</h1><p>{message}</p></section></main>;
 if(!signedIn||!allowed)return <main className="admin-page"><div className="admin-top"><a href="/fate-and-found/">← Back to shop</a><span>FATE &amp; FOUND · ADMIN</span></div><section className="admin-login"><p className="eyebrow">PRIVATE STORE MANAGEMENT</p><h1>Fate &amp; Found <em>admin.</em></h1><p>Sign in to manage your store.</p>{!signedIn?<form onSubmit={signIn}><label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="button dark-button" disabled={busy}>{busy?"Signing in…":"Sign in"}</button></form>:<button className="button outline-button" onClick={signOut}>Sign out</button>}{message&&<p className="admin-message" role="status">{message}</p>}</section></main>;
 return <main className="admin-page admin-dashboard-page">
  <header className="admin-top admin-dashboard-top"><a href="/fate-and-found/">← View shop</a><span>FATE &amp; FOUND · STORE MANAGEMENT</span><button className="text-button" onClick={signOut}>Sign out</button></header>
  <section className="admin-welcome"><div><p className="eyebrow">YOUR STORE AT A GLANCE</p><h1>Good morning.<br/><em>Let’s get organised.</em></h1><p>Manage orders, products and the look of your store from one place.</p></div><div className="admin-welcome-mark">F&amp;F</div></section>
  {message&&<p className="admin-message" role="status">{message}</p>}
  <section className="admin-stat-grid"><article><span>PRODUCTS LISTED</span><strong>{stats.products}</strong><small>{stats.available} currently available</small></article><article><span>TOTAL ORDERS</span><strong>{stats.orders}</strong><small>{stats.active} active orders</small></article><article><span>ORDERS IN PROGRESS</span><strong>{stats.active}</strong><small>Not yet completed or cancelled</small></article></section>
  <section className="admin-section-block"><div className="admin-section-heading"><p className="eyebrow">STORE MANAGEMENT</p><h2>What would you like to do?</h2></div><div className="admin-nav-grid">
   <a href="/fate-and-found/admin/notifications/"><span>00 · STORE ACTIVITY</span><strong>Notifications &amp; daily updates <b>↗</b></strong><small>Review new store alerts and today’s activity summary.</small></a>
   <a href="/fate-and-found/admin/back-in-stock/"><span>01 · INVENTORY</span><strong>Back-in-stock requests <b>↗</b></strong><small>Review customers waiting for unavailable pieces to return.</small></a>
   <a href="/fate-and-found/admin/orders/"><span>01 · SALES</span><strong>Orders <b>↗</b></strong><small>Review customer orders, payments and fulfilment.</small></a>
   <a href="/fate-and-found/admin/shipping/"><span>02 · FULFILMENT</span><strong>Shipping &amp; dispatch <b>↗</b></strong><small>Manage courier details, tracking references and dispatch status.</small></a>
   <a href="/fate-and-found/admin/analytics/"><span>03 · PERFORMANCE</span><strong>Sales analytics <b>↗</b></strong><small>Track paid revenue, order activity and top-selling pieces.</small></a>
   <a href="/fate-and-found/admin/intake/"><span>04 · STOCK OPERATIONS</span><strong>Clothing intake <b>↗</b></strong><small>Record incoming pieces, condition checks and preparation.</small></a>
   <a href="/fate-and-found/admin/sellers-swaps/"><span>05 · COMMUNITY</span><strong>Sellers &amp; swaps <b>↗</b></strong><small>Track seller submissions, swap offers, item values and store credit.</small></a>
   <a href="/fate-and-found/admin/customers/"><span>06 · RELATIONSHIPS</span><strong>Customers <b>↗</b></strong><small>View customer details, repeat orders and purchase history.</small></a>
   <a href="/fate-and-found/admin/reviews/"><span>07 · CUSTOMER EXPERIENCE</span><strong>Reviews &amp; ratings <b>↗</b></strong><small>Moderate customer feedback before it appears on product pages.</small></a>
   <a href="/fate-and-found/admin/returns/"><span>08 · CUSTOMER CARE</span><strong>Returns &amp; refunds <b>↗</b></strong><small>Review customer return requests and record decisions.</small></a>
   <a href="/fate-and-found/admin/products/"><span>07 · CATALOGUE</span><strong>Products <b>↗</b></strong><small>Add clothing, update prices, photos and availability.</small></a>
   <a href="/fate-and-found/admin/style-archive/"><span>09 · EDITORIAL</span><strong>Style Archive <b>↗</b></strong><small>Manage model profiles, campaigns and looks.</small></a>
   <a href="/fate-and-found/admin/guides/"><span>09 · CUSTOMER EXPERIENCE</span><strong>Shopping Guides <b>↗</b></strong><small>Edit the public size guide and product condition descriptions.</small></a>
   <a href="/fate-and-found/admin/experience/"><span>10 · WEBSITE</span><strong>Homepage &amp; theme <b>↗</b></strong><small>Change the appearance, music and homepage films.</small></a>
  </div></section><p className="admin-dashboard-foot">FATE &amp; FOUND · PRIVATE ADMINISTRATION</p>
 </main>;
}
