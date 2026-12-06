"use client";
import {useCallback,useEffect,useState, type FormEvent} from "react";
import {supabase} from "@/lib/supabase";

type Order = {
 id:string; order_number:string; customer_name:string; customer_email:string;
 fulfilment_method:"pickup"|"shipping"; shipping_address:Record<string,string>|null;
 order_status:string; payment_status:string; subtotal:number; shipping_cost:number; shipping_weight_grams:number; shipping_rural:boolean; total:number; created_at:string;
 shipping_carrier:string|null; tracking_number:string|null; tracking_url:string|null;
};
type Draft={carrier:string;tracking_number:string;tracking_url:string};
type ShippingSettings={free_shipping_threshold:number;rural_surcharge:number;weight_rates:{max_grams:number;price:number}[]};
const defaultSettings:ShippingSettings={free_shipping_threshold:100,rural_surcharge:6,weight_rates:[{max_grams:500,price:9.5},{max_grams:1000,price:12.5},{max_grams:2000,price:15.5},{max_grams:3000,price:18.5},{max_grams:5000,price:22.5}]};
const statuses=["awaiting_payment","processing","ready_for_collection","dispatched","completed","cancelled"];
const pretty=(value:string)=>value.split("_").map(x=>x.charAt(0).toUpperCase()+x.slice(1)).join(" ");
const safeUrl=(value:string|null)=>{if(!value)return "";try{const url=new URL(value);return url.protocol==="https:"?url.toString():"";}catch{return "";}};

export default function ShippingAdmin(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[orders,setOrders]=useState<Order[]>([]);
 const [drafts,setDrafts]=useState<Record<string,Draft>>({}),[busy,setBusy]=useState(""),[message,setMessage]=useState("");
 const [settings,setSettings]=useState<ShippingSettings>(defaultSettings),[settingsBusy,setSettingsBusy]=useState(false);
 const load=useCallback(async()=>{if(!supabase)return;const {data,error}=await supabase.from("orders").select("*").eq("fulfilment_method","shipping").order("created_at",{ascending:false});if(error){setMessage(error.message);return;}const rows=(data||[]) as Order[];setOrders(rows);setDrafts(Object.fromEntries(rows.map(o=>[o.id,{carrier:o.shipping_carrier||"",tracking_number:o.tracking_number||"",tracking_url:o.tracking_url||""}])));const {data:config}=await supabase.from("shipping_settings").select("free_shipping_threshold,rural_surcharge,weight_rates").eq("id",true).maybeSingle();if(config)setSettings({free_shipping_threshold:Number(config.free_shipping_threshold),rural_surcharge:Number(config.rural_surcharge),weight_rates:config.weight_rates as ShippingSettings["weight_rates"]});},[]);
 useEffect(()=>{(async()=>{if(!supabase){setReady(true);return;}const {data}=await supabase.auth.getSession();if(data.session){const {data:ok,error}=await supabase.rpc("is_fate_found_admin");if(error)setMessage(error.message);if(ok===true){setAllowed(true);await load();}}setReady(true);})();},[load]);
 function change(id:string,key:keyof Draft,value:string){setDrafts(current=>({...current,[id]:{...current[id],[key]:value}}));}
 async function saveSettings(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!supabase)return;setSettingsBusy(true);const {error}=await supabase.from("shipping_settings").update({free_shipping_threshold:settings.free_shipping_threshold,rural_surcharge:settings.rural_surcharge,weight_rates:settings.weight_rates,updated_at:new Date().toISOString()}).eq("id",true);setMessage(error?error.message:"Shipping prices saved.");setSettingsBusy(false);}
 function changeRate(index:number,key:"max_grams"|"price",value:string){setSettings(current=>({...current,weight_rates:current.weight_rates.map((rate,i)=>i===index?{...rate,[key]:Number(value)}:rate)}));}
 async function save(order:Order){if(!supabase)return;const draft=drafts[order.id];if(!draft)return;setBusy(order.id);setMessage("");const {error}=await supabase.from("orders").update({shipping_carrier:draft.carrier.trim()||null,tracking_number:draft.tracking_number.trim()||null,tracking_url:draft.tracking_url.trim()||null,updated_at:new Date().toISOString()}).eq("id",order.id);setMessage(error?error.message:"Dispatch details saved.");if(!error)await load();setBusy("");}
 async function updateStatus(order:Order,status:string){if(!supabase)return;setBusy(order.id);const {error}=await supabase.from("orders").update({order_status:status,dispatched_at:status==="dispatched"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",order.id);setMessage(error?error.message:"Order status updated.");if(!error)await load();setBusy("");}
 if(!ready)return <main className="admin-page"><p>Loading shipping manager…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>Shipping manager</h1><p>{message||"Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;
 const outstanding=orders.filter(o=>!["dispatched","completed","cancelled"].includes(o.order_status)).length;
 const dispatched=orders.filter(o=>["dispatched","completed"].includes(o.order_status)).length;
 return <main className="admin-page admin-orders-page">
  <div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · SHIPPING</span><button className="text-button" onClick={()=>void load()}>Refresh ↻</button></div>
  <div className="admin-page-intro"><p className="eyebrow">FULFILMENT OPERATIONS</p><h1>Shipping &amp; <em>dispatch.</em></h1><p>Prepare mailed orders, save courier details and keep dispatch status up to date.</p></div>
  {message&&<p className="admin-message" role="status">{message}</p>}
  <section className="admin-editor" style={{marginBottom:"2rem"}}><div className="admin-heading"><div><p className="eyebrow">CHECKOUT PRICING</p><h2>Shipping rates</h2></div></div><form className="admin-form" onSubmit={saveSettings}><label>Free shipping threshold (NZD)<input type="number" min="0" step="0.01" value={settings.free_shipping_threshold} onChange={e=>setSettings(s=>({...s,free_shipping_threshold:Number(e.target.value)}))}/></label><label>Rural delivery surcharge (NZD)<input type="number" min="0" step="0.01" value={settings.rural_surcharge} onChange={e=>setSettings(s=>({...s,rural_surcharge:Number(e.target.value)}))}/></label><div className="admin-form-row">{settings.weight_rates.map((rate,index)=><div key={index}><label>Up to {rate.max_grams.toLocaleString("en-NZ")}g · price (NZD)<input type="number" min="0" step="0.01" value={rate.price} onChange={e=>changeRate(index,"price",e.target.value)}/></label></div>)}</div><button className="button dark-button" disabled={settingsBusy}>{settingsBusy?"Saving…":"Save shipping rates"}</button><p className="admin-hint">Weight limits are fixed at 500g, 1kg, 2kg, 3kg and 5kg. Parcels over 5kg require a manual quote. Orders meeting the free-shipping threshold pay no base shipping; the rural surcharge still applies.</p></form></section>
  <div className="admin-order-summary"><span>{orders.length} shipping orders</span><span>{outstanding} to dispatch</span><span>{dispatched} dispatched / completed</span></div>
  {orders.length===0?<section className="admin-empty-state"><span>F&amp;F</span><h2>No shipping orders yet.</h2><p>Orders with shipping selected will appear here.</p></section>:
   <div className="admin-order-list">{orders.map(order=>{const draft=drafts[order.id]||{carrier:"",tracking_number:"",tracking_url:""};const trackingLink=safeUrl(order.tracking_url);return <article className="admin-order-card" key={order.id}>
    <header><div><span className="admin-order-number">{order.order_number}</span><small>{new Date(order.created_at).toLocaleString("en-NZ",{dateStyle:"medium",timeStyle:"short"})}</small></div><strong>NZ${Number(order.total).toFixed(2)}</strong></header>
    <div className="admin-order-customer"><strong>{order.customer_name}</strong><a href={"mailto:"+order.customer_email}>{order.customer_email}</a></div>
    <div className="admin-order-details"><div><span>DELIVERY ADDRESS</span><strong>{order.shipping_address?Object.values(order.shipping_address).filter(Boolean).join(", "):"Address not recorded"}</strong></div><div><span>PARCEL WEIGHT</span><strong>{Number(order.shipping_weight_grams || 0).toLocaleString("en-NZ")}g{order.shipping_rural?" · Rural":""}</strong></div><div><span>SHIPPING CHARGED</span><strong>NZ${Number(order.shipping_cost || 0).toFixed(2)}</strong></div><div><span>ITEMS SUBTOTAL</span><strong>NZ${Number(order.subtotal || 0).toFixed(2)}</strong></div><div><span>PAYMENT</span><strong>{pretty(order.payment_status)}</strong></div><div><span>ORDER STATUS</span><select value={order.order_status} disabled={busy===order.id} onChange={e=>void updateStatus(order,e.target.value)}>{statuses.map(status=><option key={status} value={status}>{pretty(status)}</option>)}</select></div></div>
    <div className="admin-form admin-shipping-form">
     <label>COURIER / CARRIER<input value={draft.carrier} maxLength={100} placeholder="e.g. NZ Post, Aramex" onChange={e=>change(order.id,"carrier",e.target.value)}/></label>
     <label>TRACKING NUMBER<input value={draft.tracking_number} maxLength={120} placeholder="Enter tracking reference" onChange={e=>change(order.id,"tracking_number",e.target.value)}/></label>
     <label>TRACKING URL<input type="url" value={draft.tracking_url} maxLength={500} placeholder="https://…" onChange={e=>change(order.id,"tracking_url",e.target.value)}/></label>
     <div className="admin-buttons"><button className="button dark-button" disabled={busy===order.id} onClick={()=>void save(order)}>{busy===order.id?"Saving…":"Save dispatch details"}</button>{trackingLink&&<a className="button outline-button" href={trackingLink} target="_blank" rel="noopener noreferrer">Open tracking ↗</a>}</div>
    </div>
   </article>;})}</div>}
  <p className="admin-hint">Shipping is calculated at checkout from product weights, a 150g packaging allowance, the configured weight bands and any rural surcharge. Courier labels and pickups are still booked separately.</p>
 </main>;
}
