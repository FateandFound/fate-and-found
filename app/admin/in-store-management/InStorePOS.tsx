"use client";

import {useCallback,useEffect,useState,type FormEvent} from "react";
import QRCode from "qrcode";
import {supabase} from "@/lib/supabase";

type Payment={id:string;amount:number;description:string;customer_name:string|null;customer_email:string|null;reference:string|null;payment_status:"pending"|"paid"|"failed"|"expired";created_at:string;paid_at:string|null};
type CreatedPayment={paymentId:string;checkoutUrl:string;amount:number};
const money=(value:number)=>new Intl.NumberFormat("en-NZ",{style:"currency",currency:"NZD"}).format(Number(value||0));

export default function InStorePOS(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [amount,setAmount]=useState("");
 const [description,setDescription]=useState("");
 const [customerName,setCustomerName]=useState("");
 const [customerEmail,setCustomerEmail]=useState("");
 const [reference,setReference]=useState("");
 const [created,setCreated]=useState<CreatedPayment|null>(null);
 const [qr,setQr]=useState("");
 const [payments,setPayments]=useState<Payment[]>([]);
 const load=useCallback(async()=>{
  if(!supabase)return;
  const {data,error}=await supabase.from("finance_in_store_payments").select("id,amount,description,customer_name,customer_email,reference,payment_status,created_at,paid_at").order("created_at",{ascending:false}).limit(100);
  if(error){setMessage(error.message);return;}
  setPayments((data||[]) as Payment[]);
 },[]);
 useEffect(()=>{
  let active=true;
  (async()=>{
   if(!supabase){setMessage("Database connection unavailable.");setReady(true);return;}
   const {data:session}=await supabase.auth.getSession();
   if(session.session){const {data:ok,error}=await supabase.rpc("is_fate_found_admin");if(error)setMessage(error.message);if(ok===true){setAllowed(true);await load();}}
   if(active)setReady(true);
  })();
  return()=>{active=false;};
 },[load]);
 useEffect(()=>{const timer=window.setInterval(()=>{if(allowed)void load();},7000);return()=>window.clearInterval(timer);},[allowed,load]);

 async function createPayment(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!supabase)return;
  const value=Number(amount);
  if(!Number.isFinite(value)||value<0.5||value>10000){setMessage("Enter an amount between NZ$0.50 and NZ$10,000.");return;}
  if(!description.trim()){setMessage("Enter what the customer is paying for.");return;}
  setBusy(true);setMessage("");setCreated(null);setQr("");
  try{
   const {data,error}=await supabase.functions.invoke("create-in-store-payment",{body:{amount:value,description:description.trim(),customerName,customerEmail,reference}});
   if(error)throw new Error(error.message);
   if(!data?.checkoutUrl||!data?.paymentId)throw new Error(data?.error||"Stripe did not return a checkout link.");
   const payment={paymentId:data.paymentId,checkoutUrl:data.checkoutUrl,amount:Number(data.amount)};
   setCreated(payment);
   setQr(await QRCode.toDataURL(data.checkoutUrl,{width:340,margin:2,errorCorrectionLevel:"M"}));
   setMessage("Payment link created. Ask the customer to scan the QR code and complete Stripe Checkout.");
   setAmount("");setDescription("");setCustomerName("");setCustomerEmail("");setReference("");
   await load();
  }catch(error){setMessage(error instanceof Error?error.message:"Could not create payment.");}
  finally{setBusy(false);}
 }

 if(!ready)return <main className="admin-page"><p>Loading in-store payments…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>In-store payments</h1><p>{message||"Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;

 return <main className="admin-page admin-orders-page">
  <div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · IN-STORE</span><button className="text-button" onClick={()=>void load()}>Refresh ↻</button></div>
  <div className="admin-page-intro"><p className="eyebrow">POINT OF SALE</p><h1>In-store <em>QR payments.</em></h1><p>Create a live Stripe Checkout link for an in-person purchase. The customer scans the QR code, pays securely, and the payment status updates here.</p></div>
  {message&&<p className="admin-message" role="status">{message}</p>}
  <section className="admin-editor">
   <div className="admin-heading"><div><p className="eyebrow">NEW PAYMENT</p><h2>Create a QR checkout</h2></div></div>
   <form className="admin-form" onSubmit={createPayment}>
    <div className="admin-form-row"><label>Amount (NZD)<input required type="number" min="0.50" max="10000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/></label><label>Item or sale description<input required maxLength={160} value={description} onChange={e=>setDescription(e.target.value)} placeholder="e.g. In-store clothing purchase"/></label></div>
    <div className="admin-form-row"><label>Customer name (optional)<input maxLength={120} value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder="Customer name"/></label><label>Customer email (optional)<input type="email" maxLength={254} value={customerEmail} onChange={e=>setCustomerEmail(e.target.value)} placeholder="name@example.com"/></label></div>
    <label>Reference (optional)<input maxLength={120} value={reference} onChange={e=>setReference(e.target.value)} placeholder="Till reference or receipt number"/></label>
    <button className="button dark-button" type="submit" disabled={busy}>{busy?"Creating secure checkout…":"Create Stripe payment QR"}</button>
   </form>
  </section>
  {created&&<section className="admin-editor">
   <div className="admin-heading"><div><p className="eyebrow">READY TO SCAN</p><h2>{money(created.amount)} payment</h2></div></div>
   {qr&&<img src={qr} alt="QR code for the Stripe in-store payment" width="340" height="340" style={{display:"block",width:"min(100%,340px)",height:"auto",margin:"12px auto",background:"white",padding:12,borderRadius:12}}/>}
   <p className="admin-hint" style={{textAlign:"center"}}>Customer scans this code with their phone camera and completes payment on Stripe.</p>
   <p style={{textAlign:"center"}}><a href={created.checkoutUrl} target="_blank" rel="noopener noreferrer">Open Stripe checkout link ↗</a></p>
   <p className="admin-hint" style={{textAlign:"center"}}>Payment reference: {created.paymentId}</p>
  </section>}
  <section className="admin-editor">
   <div className="admin-heading"><div><p className="eyebrow">PAYMENT REGISTER</p><h2>Recent in-store payments</h2></div><span>{payments.length} records</span></div>
   <div className="finance-record-list">{payments.map(p=><article key={p.id}><div><strong>{money(Number(p.amount))} · {p.description}</strong><small>{new Date(p.created_at).toLocaleString("en-NZ")} · {p.customer_name||"Walk-in customer"}{p.reference?" · "+p.reference:""}</small></div><span>{p.payment_status}</span></article>)}{!payments.length&&<p>No in-store payments have been created yet.</p>}</div>
  </section>
  <p className="admin-hint">This is a separate in-store payment register. It does not create a website order, reserve online stock, or change the existing online checkout. Stripe processing fees still apply.</p>
 </main>;
}
