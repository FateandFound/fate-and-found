"use client";
import {FormEvent,useState} from "react";
import {supabase} from "@/lib/supabase";

export default function NewsletterSignup(){
 const [email,setEmail]=useState("");
 const [consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setMessage("");setError(false);
  if(!supabase){setError(true);setMessage("Subscriptions are temporarily unavailable. Please try again later.");return;}
  if(!consent){setError(true);setMessage("Please confirm that you want to receive marketing emails.");return;}
  setBusy(true);
  try{
   const clean=email.trim().toLowerCase();
   const {error:saveError}=await supabase.from("newsletter_subscribers").insert({email:clean,status:"active",consent_at:new Date().toISOString(),source:"website"});
   if(saveError){
    if(saveError.code==="23505"){setMessage("This email address is already subscribed.");setError(false);}
    else throw saveError;
   }else{setEmail("");setConsent(false);setMessage("You're on the list. Look out for notes from Fate & Found.");}
  }catch(e){setError(true);setMessage(e instanceof Error?e.message:"We couldn't save your subscription. Please try again.");}
  finally{setBusy(false);}
 }
 return <section className="newsletter-section" id="newsletter"><p className="eyebrow">A LITTLE NOTE FROM US</p><h2>Good finds are<br/><em>worth sharing.</em></h2><p>Subscribe for new arrivals, restocks, swap shop news and occasional updates from Fate &amp; Found.</p><form className="newsletter-signup-form" onSubmit={submit}><label className="newsletter-email-label"><span>Email address</span><input type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="newsletter-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I agree to receive marketing emails from Fate &amp; Found. I can unsubscribe at any time.</span></label><button className="button outline-button" type="submit" disabled={busy}>{busy?"Subscribing…":"Subscribe for updates ↗"}</button>{message&&<p className="newsletter-form-message" role="status" aria-live="polite" data-error={error}>{message}</p>}</form></section>;
}
