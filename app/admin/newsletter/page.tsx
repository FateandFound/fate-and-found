"use client";
import {FormEvent,useCallback,useEffect,useState} from "react";
import emailjs from "@emailjs/browser";
import {supabase} from "@/lib/supabase";

type Subscriber={id:string;email:string;status:"active"|"unsubscribed";created_at:string;consent_at:string;unsubscribe_token:string};
type Campaign={id:string;subject:string;recipient_count:number;sent_count:number;failed_count:number;sent_at:string};
const wait=(ms:number)=>new Promise(resolve=>window.setTimeout(resolve,ms));

export default function NewsletterAdmin(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false);
 const [subscribers,setSubscribers]=useState<Subscriber[]>([]);
 const [campaigns,setCampaigns]=useState<Campaign[]>([]);
 const [subject,setSubject]=useState("New from Fate & Found");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  if(!supabase)return;
  const [s,c]=await Promise.all([
   supabase.from("newsletter_subscribers").select("id,email,status,created_at,consent_at,unsubscribe_token").order("created_at",{ascending:false}),
   supabase.from("newsletter_campaigns").select("id,subject,recipient_count,sent_count,failed_count,sent_at").order("sent_at",{ascending:false}).limit(20)
  ]);
  if(s.error)setNotice(s.error.message);else setSubscribers((s.data||[]) as Subscriber[]);
  if(c.error)setNotice(c.error.message);else setCampaigns((c.data||[]) as Campaign[]);
 },[]);
 useEffect(()=>{(async()=>{if(!supabase){setReady(true);return;}const {data}=await supabase.auth.getSession();if(data.session){const {data:ok}=await supabase.rpc("is_fate_found_admin");if(ok===true){setAllowed(true);await load();}}setReady(true);})();},[load]);
 async function unsubscribe(id:string){if(!supabase||!window.confirm("Unsubscribe this customer from marketing emails?"))return;const {error}=await supabase.from("newsletter_subscribers").update({status:"unsubscribed",unsubscribed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id);setNotice(error?error.message:"Subscriber unsubscribed.");if(!error)await load();}
 async function sendCampaign(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!supabase||busy)return;
  const serviceId=process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID;
  const templateId=process.env.NEXT_PUBLIC_EMAILJS_NEWSLETTER_TEMPLATE_ID;
  const publicKey=process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY;
  if(!serviceId||!templateId||!publicKey){setNotice("EmailJS newsletter template is not configured. Add NEXT_PUBLIC_EMAILJS_NEWSLETTER_TEMPLATE_ID to the GitHub Actions secrets and rebuild the site.");return;}
  const recipients=subscribers.filter(s=>s.status==="active");
  if(!recipients.length){setNotice("There are no active subscribers yet.");return;}
  if(!window.confirm("Send this announcement to "+recipients.length+" opted-in subscriber(s)? This cannot be recalled."))return;
  setBusy(true);setNotice("");let sent=0,failed=0;
  for(let i=0;i<recipients.length;i++){
   const recipient=recipients[i];
   setProgress("Sending "+(i+1)+" of "+recipients.length+" · "+recipient.email);
   const unsubscribeUrl=window.location.origin+"/fate-and-found/newsletter/unsubscribe/?token="+encodeURIComponent(recipient.unsubscribe_token);
   try{
    await emailjs.send(serviceId,templateId,{to_email:recipient.email,customer_email:recipient.email,subject:subject.trim(),message:message.trim(),unsubscribe_url:unsubscribeUrl,customer_name:"there"},{publicKey});
    sent++;
   }catch(e){console.error("Newsletter send failed",recipient.email,e);failed++;}
   if(i<recipients.length-1)await wait(1100);
  }
  const {data:userData}=await supabase.auth.getUser();
  const {error:logError}=await supabase.from("newsletter_campaigns").insert({subject:subject.trim(),message:message.trim(),recipient_count:recipients.length,sent_count:sent,failed_count:failed,sent_by:userData.user?.id||null});
  setNotice("Campaign finished. "+sent+" sent; "+failed+" failed."+(logError?" Campaign history could not be saved: "+logError.message:""));
  setProgress("");setBusy(false);await load();
 }
 const active=subscribers.filter(s=>s.status==="active").length;
 if(!ready)return <main className="admin-page"><p>Loading newsletter manager…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>Newsletter manager</h1><p>Sign in through the main admin dashboard first.</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;
 return <main className="admin-page admin-orders-page"><div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · CUSTOMER NEWSLETTER</span><button className="text-button" onClick={()=>void load()}>Refresh ↻</button></div>
  <div className="admin-page-intro"><p className="eyebrow">CUSTOMER COMMUNICATIONS</p><h1>Newsletter <em>studio.</em></h1><p>Manage opted-in customers and send updates about new arrivals, restocks, swaps and store news.</p></div>
  {notice&&<p className="admin-message" role="status">{notice}</p>}
  <section className="admin-stat-grid newsletter-admin-stats"><article><span>ACTIVE SUBSCRIBERS</span><strong>{active}</strong><small>Customers who can receive marketing emails</small></article><article><span>TOTAL SIGN-UPS</span><strong>{subscribers.length}</strong><small>Including unsubscribed customers</small></article><article><span>CAMPAIGNS SENT</span><strong>{campaigns.length}</strong><small>Recent campaign records</small></article></section>
  <section className="admin-editor newsletter-compose"><div className="admin-heading"><div><p className="eyebrow">SEND AN UPDATE</p><h2>Compose announcement</h2></div></div><form className="admin-form" onSubmit={sendCampaign}><label>Email subject<input required maxLength={160} value={subject} onChange={e=>setSubject(e.target.value)}/></label><label>Message<textarea required minLength={2} maxLength={5000} rows={8} value={message} onChange={e=>setMessage(e.target.value)} placeholder={"Hi there,\n\nWe've added some new pieces to the shop...\n\nTake a look at what's new."}/></label><p className="admin-hint">The EmailJS template controls the visual design. It must set the recipient field to {"{{to_email}}"} and include {"{{customer_name}}"}, {"{{customer_email}}"}, {"{{subject}}"}, {"{{message}}"} and {"{{unsubscribe_url}}"} in the template. Emails are sent one at a time, with a pause between requests.</p><button className="button dark-button" disabled={busy||active===0}>{busy? "Sending…":"Send to "+active+" active subscriber(s)"}</button>{progress&&<p className="admin-hint" role="status">{progress}</p>}</form></section>
  <section className="admin-editor newsletter-subscribers"><div className="admin-heading"><div><p className="eyebrow">SUBSCRIBER LIST</p><h2>Customer subscriptions</h2></div></div>{subscribers.length===0?<p className="admin-hint">No subscribers yet. New sign-ups will appear here.</p>:<div className="newsletter-subscriber-list">{subscribers.map(s=><article key={s.id}><div><strong>{s.email}</strong><small>{s.status==="active"?"Subscribed":"Unsubscribed"} · {new Date(s.created_at).toLocaleDateString("en-NZ")}</small></div>{s.status==="active"&&<button className="text-button" onClick={()=>void unsubscribe(s.id)}>Unsubscribe</button>}</article>)}</div>}</section>
  <section className="admin-editor"><div className="admin-heading"><div><p className="eyebrow">SEND HISTORY</p><h2>Recent announcements</h2></div></div>{campaigns.length===0?<p className="admin-hint">No campaigns have been sent yet.</p>:<div className="newsletter-subscriber-list">{campaigns.map(c=><article key={c.id}><div><strong>{c.subject}</strong><small>{new Date(c.sent_at).toLocaleString("en-NZ")} · {c.sent_count} sent · {c.failed_count} failed</small></div></article>)}</div>}</section>
 </main>;
}
