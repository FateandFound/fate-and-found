"use client";
import {useCallback,useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
type Enquiry={id:string;enquiry_type:string;customer_name:string;customer_email:string;message:string;status:"new"|"in_progress"|"resolved";created_at:string};
const label=(s:string)=>s==="in_progress"?"In progress":s.charAt(0).toUpperCase()+s.slice(1);
const dateLabel=(s:string)=>new Intl.DateTimeFormat("en-NZ",{timeZone:"Pacific/Auckland",dateStyle:"medium",timeStyle:"short"}).format(new Date(s));
export default function EnquiriesAdmin(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[items,setItems]=useState<Enquiry[]>([]),[filter,setFilter]=useState("active"),[message,setMessage]=useState(""),[busy,setBusy]=useState("");
 const load=useCallback(async()=>{if(!supabase)return;const {data,error}=await supabase.from("customer_enquiries").select("id,enquiry_type,customer_name,customer_email,message,status,created_at").order("created_at",{ascending:false});if(error)setMessage(error.message);else setItems((data||[]) as Enquiry[]);},[]);
 useEffect(()=>{(async()=>{if(!supabase){setReady(true);return;}const {data}=await supabase.auth.getSession();if(data.session){const {data:ok,error}=await supabase.rpc("is_fate_found_admin");if(error)setMessage(error.message);if(ok===true){setAllowed(true);await load();}}setReady(true);})();},[load]);
 async function updateStatus(item:Enquiry,status:Enquiry["status"]){if(!supabase)return;setBusy(item.id);setMessage("");const {error}=await supabase.from("customer_enquiries").update({status,updated_at:new Date().toISOString()}).eq("id",item.id);if(error)setMessage(error.message);else{setMessage("Enquiry status updated.");await load();}setBusy("");}
 const shown=filter==="active"?items.filter(x=>x.status!=="resolved"):filter==="all"?items:items.filter(x=>x.status==="resolved");
 if(!ready)return <main className="admin-page"><p>Loading enquiries…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>Customer enquiries</h1><p>{message||"Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;
 return <main className="admin-page admin-orders-page"><div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · CUSTOMER ENQUIRIES</span><button className="text-button" onClick={()=>void load()}>Refresh ↻</button></div>
 <div className="admin-page-intro"><p className="eyebrow">CUSTOMER CARE</p><h1>Customer <em>enquiries.</em></h1><p>Every message submitted through the website, kept together in one place.</p></div>
 {message&&<p className="admin-message" role="status">{message}</p>}
 <div className="admin-order-summary"><span>{items.length} total enquiries</span><span>{items.filter(x=>x.status==="new").length} new</span><span>{items.filter(x=>x.status==="in_progress").length} in progress</span><span>{items.filter(x=>x.status==="resolved").length} resolved</span></div>
 <div className="admin-analytics-controls"><label>VIEW ENQUIRIES<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="active">Active enquiries</option><option value="resolved">Archived · Resolved</option><option value="all">All enquiries</option></select></label><span>Resolved enquiries are kept in the archive · New Zealand time</span></div>
 {shown.length===0?<section className="admin-empty-state"><span>F&amp;F</span><h2>{items.length===0?"No enquiries yet.":filter==="active"?"No active enquiries.":"No enquiries in this view."}</h2><p>Resolved enquiries are kept in the archive and can be viewed again at any time.</p></section>:
 <div className="admin-enquiry-list">{shown.map(item=><article className="admin-enquiry-card" key={item.id}>
 <header><div><span className="admin-order-number">{item.enquiry_type}</span><small>Received {dateLabel(item.created_at)}</small></div><span className="admin-enquiry-status">{label(item.status)}</span></header>
 <div className="admin-enquiry-customer"><strong>{item.customer_name}</strong><a href={"mailto:"+item.customer_email}>{item.customer_email}</a></div>
 <div className="admin-enquiry-message">{item.message}</div>
 <div className="admin-enquiry-controls"><label>ENQUIRY STATUS<select value={item.status} disabled={busy===item.id} onChange={e=>void updateStatus(item,e.target.value as Enquiry["status"])}><option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label><a className="text-button" href={"mailto:"+item.customer_email+"?subject="+encodeURIComponent("Re: Fate & Found enquiry — "+item.enquiry_type)}>Reply by email ↗</a></div>
 </article>)}</div>}
 <div className="admin-enquiry-archive-link"><a className="button dark-button" href="/fate-and-found/admin/enquiries/archive/">Enquiry archive.</a></div>
 <p className="admin-dashboard-foot">CUSTOMER CARE · PRIVATE ENQUIRY RECORDS</p></main>;
}
