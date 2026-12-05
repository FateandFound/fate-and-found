"use client";
import {FormEvent,useState} from "react";
import {supabase} from "@/lib/supabase";
export default function ReturnsPage(){
 const [form,setForm]=useState({order_number:"",customer_email:"",reason:"not_as_described",details:""});
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[requestNumber,setRequestNumber]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!supabase){setMessage("The request service is unavailable. Please contact us directly.");return;}
  setBusy(true);setMessage("");setRequestNumber("");
  try{const {data,error}=await supabase.rpc("submit_return_request",{p_order_number:form.order_number.trim(),p_customer_email:form.customer_email.trim(),p_order_item_id:null,p_reason:form.reason,p_customer_details:form.details.trim()});if(error)throw error;
   setRequestNumber(String(data||""));setMessage("Your request has been received. Our team will review it and contact you using your order email.");setForm({order_number:"",customer_email:"",reason:"not_as_described",details:""});
  }catch(error){setMessage(error instanceof Error?error.message:"We could not submit your request. Please check your details and try again.");}finally{setBusy(false);}
 }
 return <main className="site-shell returns-page"><div className="announcement">FATE &amp; FOUND <span>✳</span> CUSTOMER CARE</div>
 <header className="site-header"><a className="logo-link" href="/fate-and-found/"><img src="/fate-and-found/logo.svg" alt="Fate &amp; Found"/></a><nav aria-label="Returns navigation"><a href="/fate-and-found/">Back to shop</a><a href="/fate-and-found/bag/">Shopping bag</a></nav></header>
 <section className="returns-hero"><p className="eyebrow">HERE TO HELP</p><h1>Returns &amp; <em>refund requests.</em></h1><p>If something is not right with your order, send us the details below. Submitting a request does not automatically approve a return or issue a refund. We will review it and contact you.</p></section>
 <section className="returns-content"><div className="returns-policy-note"><h2>Before you submit</h2><p>Please use the order number and email address associated with your purchase. Include clear details about the item and the issue. If an item arrived damaged or not as described, explain what happened.</p><p>We will assess each request individually and explain the next steps. Your rights under New Zealand consumer law are not limited by this request process.</p></div>
 <form className="admin-form returns-form" onSubmit={submit}><h2>Start a request</h2>
 <label>ORDER NUMBER<input required minLength={5} maxLength={40} value={form.order_number} onChange={e=>setForm({...form,order_number:e.target.value})} placeholder="e.g. FF-YYMMDD-XXXXXX"/></label>
 <label>ORDER EMAIL<input required type="email" maxLength={254} value={form.customer_email} onChange={e=>setForm({...form,customer_email:e.target.value})} placeholder="Email used at checkout"/></label>
 <label>REASON FOR REQUEST<select value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}><option value="not_as_described">Item not as described</option><option value="damaged">Item arrived damaged</option><option value="wrong_item">Wrong item received</option><option value="change_of_mind">Change of mind</option><option value="other">Other</option></select></label>
 <label>PLEASE EXPLAIN<textarea required minLength={10} maxLength={2000} rows={6} value={form.details} onChange={e=>setForm({...form,details:e.target.value})} placeholder="Tell us which item is involved and what has happened."/></label>
 <button className="button dark-button" disabled={busy}>{busy?"Submitting…":"Submit return request ↗"}</button>{message&&<p className="admin-message" role="status">{message}{requestNumber&&<strong className="returns-reference">Reference: {requestNumber}</strong>}</p>}</form></section>
 <footer className="site-footer"><div className="footer-main"><a href="/fate-and-found/"><img src="/fate-and-found/logo.svg" alt="Fate &amp; Found"/></a><p>Pre-loved pieces.<br/>New stories.</p><nav className="footer-nav"><a href="/fate-and-found/">Shop</a><a href="/fate-and-found/admin/">Admin</a></nav></div><div className="footer-legal"><span>FATE &amp; FOUND</span><span>THOUGHTFUL FINDS · COMMUNITY · STYLE WITH PURPOSE</span></div></footer></main>;
}
