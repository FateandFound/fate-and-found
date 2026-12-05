"use client";
import {useCallback,useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
type Request={id:string;request_number:string;order_id:string;order_item_id:string|null;customer_name:string;customer_email:string;reason:string;customer_details:string;status:string;admin_notes:string|null;created_at:string;orders:{order_number:string;total:number;payment_status:string}|null;order_items:{product_name:string}|null};
type Draft={status:string;admin_notes:string};
const statuses=["new","reviewing","approved","declined","returned","refunded"];
const pretty=(value:string)=>value.split("_").map(x=>x.charAt(0).toUpperCase()+x.slice(1)).join(" ");
export default function ReturnsAdmin(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[requests,setRequests]=useState<Request[]>([]),[filter,setFilter]=useState("new"),[drafts,setDrafts]=useState<Record<string,Draft>>({}),[busy,setBusy]=useState(""),[message,setMessage]=useState("");
 const load=useCallback(async()=>{if(!supabase)return;const {data,error}=await supabase.from("return_requests").select("id,request_number,order_id,order_item_id,customer_name,customer_email,reason,customer_details,status,admin_notes,created_at,orders(order_number,total,payment_status),order_items(product_name)").order("created_at",{ascending:false});if(error){setMessage(error.message);return;}const rows=(data||[]) as unknown as Request[];setRequests(rows);setDrafts(Object.fromEntries(rows.map(row=>[row.id,{status:row.status,admin_notes:row.admin_notes||""}])));},[]);
 useEffect(()=>{(async()=>{if(!supabase){setReady(true);return;}const {data}=await supabase.auth.getSession();if(data.session){const {data:ok,error}=await supabase.rpc("is_fate_found_admin");if(error)setMessage(error.message);if(ok===true){setAllowed(true);await load();}}setReady(true);})();},[load]);
 function change(id:string,key:keyof Draft,value:string){setDrafts(current=>({...current,[id]:{...current[id],[key]:value}}));}
 async function save(row:Request){if(!supabase)return;const draft=drafts[row.id];if(!draft)return;setBusy(row.id);setMessage("");const {error}=await supabase.from("return_requests").update({status:draft.status,admin_notes:draft.admin_notes.trim()||null,updated_at:new Date().toISOString()}).eq("id",row.id);if(error)setMessage(error.message);else{setMessage("Return request updated.");await load();}setBusy("");}
 const shown=filter==="all"?requests:requests.filter(row=>row.status===filter);
 if(!ready)return <main className="admin-page"><p>Loading returns manager…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>Returns &amp; refunds</h1><p>{message||"Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;
 return <main className="admin-page admin-orders-page"><div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · CUSTOMER CARE</span><button className="text-button" onClick={()=>void load()}>Refresh ↻</button></div>
 <div className="admin-page-intro"><p className="eyebrow">CUSTOMER CARE</p><h1>Returns <em>&amp; refunds.</em></h1><p>Review customer requests, record decisions and keep a clear internal history.</p></div>
 {message&&<p className="admin-message" role="status">{message}</p>}
 <div className="admin-review-summary"><span>{requests.length} total requests</span><span>{requests.filter(x=>x.status==="new").length} new</span><span>{requests.filter(x=>["approved","returned","refunded"].includes(x.status)).length} approved / in progress</span></div>
 <div className="admin-analytics-controls"><label>SHOW REQUESTS<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="new">New</option><option value="reviewing">Reviewing</option><option value="approved">Approved</option><option value="declined">Declined</option><option value="returned">Returned</option><option value="refunded">Refunded</option><option value="all">All requests</option></select></label><span>Status changes are administrative records only; refunds are not processed by this page.</span></div>
 {shown.length===0?<section className="admin-empty-state"><span>F&amp;F</span><h2>No requests in this view.</h2><p>Customer requests submitted through the returns page will appear here.</p></section>:
 <div className="admin-review-list">{shown.map(row=>{const draft=drafts[row.id]||{status:row.status,admin_notes:row.admin_notes||""};return <article className="admin-review-card" key={row.id}>
 <header><div><span className="admin-order-number">{row.request_number}</span><small>{new Date(row.created_at).toLocaleString("en-NZ",{dateStyle:"medium",timeStyle:"short"})}</small></div><strong>{row.orders?.order_number||"Order"}</strong></header>
 <div className="admin-order-customer"><strong>{row.customer_name}</strong><a href={"mailto:"+row.customer_email}>{row.customer_email}</a></div>
 <div className="admin-order-details"><div><span>ITEM</span><strong>{row.order_items?.product_name||"Whole order / not specified"}</strong></div><div><span>ORDER TOTAL</span><strong>NZ${Number(row.orders?.total||0).toFixed(2)}</strong></div><div><span>REASON</span><strong>{pretty(row.reason)}</strong></div></div>
 <p>{row.customer_details}</p><div className="admin-form returns-admin-form">
 <label>REQUEST STATUS<select value={draft.status} onChange={e=>change(row.id,"status",e.target.value)}>{statuses.map(status=><option key={status} value={status}>{pretty(status)}</option>)}</select></label>
 <label>INTERNAL NOTES<textarea rows={3} maxLength={3000} value={draft.admin_notes} onChange={e=>change(row.id,"admin_notes",e.target.value)} placeholder="Record review notes or agreed next steps."/></label>
 <button className="button dark-button" disabled={busy===row.id} onClick={()=>void save(row)}>{busy===row.id?"Saving…":"Save request update"}</button></div></article>;})}</div>}
 <p className="admin-hint">This manager records return decisions and notes. It does not approve requests automatically, issue refunds, or send customer emails.</p></main>;
}
