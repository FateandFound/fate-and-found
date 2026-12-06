"use client";
import {Suspense,useEffect,useState} from "react";
import {useSearchParams} from "next/navigation";
import {supabase} from "@/lib/supabase";

function UnsubscribeContent(){
 const params=useSearchParams();
 const token=params.get("token")||"";
 const [status,setStatus]=useState("processing");
 useEffect(()=>{
  let active=true;
  (async()=>{
   if(!token){if(active)setStatus("invalid");return;}
   if(!supabase){if(active)setStatus("error");return;}
   const {data,error}=await supabase.rpc("unsubscribe_newsletter",{p_token:token});
   if(active)setStatus(error?"error":data===true?"success":"inactive");
  })();
  return()=>{active=false;};
 },[token]);
 return <main className="policy-page"><header className="policy-header"><a href="/fate-and-found/">FATE &amp; FOUND</a><a className="policy-back" href="/fate-and-found/">BACK TO THE SHOP ↗</a></header><section className="policy-hero"><p className="eyebrow">EMAIL PREFERENCES</p><h1>Newsletter <em>preferences.</em></h1>{status==="processing"?<p>Updating your preferences…</p>:status==="success"?<p>You have been unsubscribed from Fate &amp; Found marketing emails. You will no longer receive new-arrival or promotional updates.</p>:status==="inactive"?<p>This email address is already unsubscribed or the link has already been used.</p>:<p>We couldn't update your preferences. Please contact Fate &amp; Found for help.</p>}</section></main>;
}
export default function UnsubscribePage(){return <Suspense fallback={<main className="policy-page"><p>Loading preferences…</p></main>}><UnsubscribeContent/></Suspense>;}
