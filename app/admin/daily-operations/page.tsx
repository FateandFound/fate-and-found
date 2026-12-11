"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";

export default function DailyOperationsPage(){
 const [ready,setReady]=useState(false);
 const [allowed,setAllowed]=useState(false);
 const [message,setMessage]=useState("");
 useEffect(()=>{
  let active=true;
  (async()=>{
   if(!supabase){if(active){setMessage("Supabase is not configured.");setReady(true);}return;}
   try{
    const {data}=await supabase.auth.getSession();
    if(data.session){
     const {data:ok,error}=await supabase.rpc("is_fate_found_admin");
     if(error)throw error;
     if(active)setAllowed(ok===true);
    }
   }catch(error){if(active)setMessage(error instanceof Error?error.message:"Could not verify admin access.");}
   finally{if(active)setReady(true);}
  })();
  return()=>{active=false;};
 },[]);
 if(!ready)return <main className="admin-page"><p>Loading Daily Operations…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>Daily Operations Overview</h1><p>{message||"Sign in through the main admin dashboard to continue."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;
 return <main className="admin-page admin-orders-page">
  <div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · DAILY OPERATIONS</span></div>
  <div className="admin-page-intro"><p className="eyebrow">PRIVATE ADMINISTRATION</p><h1>Daily Operations <em>Overview.</em></h1></div>
 </main>;
}
