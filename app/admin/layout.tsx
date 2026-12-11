"use client";
import {useEffect} from "react";
import type {ReactNode} from "react";
import {supabase} from "@/lib/supabase";
import KhatterBubble from "./KhatterBubble";
import KhatterPushSetup from "./KhatterPushSetup";
export default function AdminLayout({children}:{children:ReactNode}){
 useEffect(()=>{
  const client=supabase;if(!client)return;
  let timer:ReturnType<typeof setInterval>|null=null;
  let currentUser="";
  const stop=()=>{if(timer){clearInterval(timer);timer=null;}currentUser="";};
  const start=(userId:string,email:string)=>{
   if(currentUser===userId&&timer)return;
   stop();currentUser=userId;
   const heartbeat=async()=>{
    const {data:latest}=await client.from("admin_login_history").select("id").eq("user_id",userId).order("logged_in_at",{ascending:false}).limit(1).maybeSingle();
    if(latest)await client.from("admin_login_history").update({last_seen_at:new Date().toISOString()}).eq("id",latest.id).eq("user_id",userId);
    else await client.from("admin_login_history").insert({user_id:userId,email,last_seen_at:new Date().toISOString()});
   };
   void heartbeat();timer=setInterval(()=>void heartbeat(),30000);
  };
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
   if(session?.user)start(session.user.id,session.user.email||"");
   else stop();
  });
  void client.auth.getSession().then(({data})=>{if(data.session?.user)start(data.session.user.id,data.session.user.email||"");});
  return()=>{stop();subscription.unsubscribe();};
 },[]);
 return <>{children}<KhatterBubble /><KhatterPushSetup /></>;
}
