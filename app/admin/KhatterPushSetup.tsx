"use client";

import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";

function decodeKey(value:string):Uint8Array {
  const padding="=".repeat((4-value.length%4)%4);
  const base64=(value+padding).replace(/-/g,"+").replace(/_/g,"/");
  const raw=atob(base64);
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
}

export default function KhatterPushSetup(){
 const [state,setState]=useState<"loading"|"ready"|"enabled"|"denied"|"error">("loading");
 const [message,setMessage]=useState("");
 const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY||"";
 const basePath="/fate-and-found";

 async function subscribe(){
  if(!supabase||!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){
   setState("error");setMessage("This browser does not support push notifications.");return;
  }
  if(!publicKey){setState("error");setMessage("Push notifications need to be configured by the administrator.");return;}
  try{
   const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
   if(permission!=="granted"){setState(permission==="denied"?"denied":"ready");setMessage(permission==="denied"?"Notifications are blocked in browser settings.":"Notification permission was not granted.");return;}
   const registration=await navigator.serviceWorker.register(basePath+"/khatter-sw.js",{scope:basePath+"/"});
   await navigator.serviceWorker.ready;
   let subscription=await registration.pushManager.getSubscription();
   if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(publicKey)});
   const {data:user,error:userError}=await supabase.auth.getUser();
   if(userError||!user.user)throw new Error("Sign in to the admin dashboard first.");
   const {error}=await supabase.from("khatter_push_subscriptions").upsert({
    user_id:user.user.id,endpoint:subscription.endpoint,subscription:subscription.toJSON(),updated_at:new Date().toISOString()
   },{onConflict:"endpoint"});
   if(error)throw error;
   setState("enabled");setMessage("This browser will show Khatter call alerts.");
  }catch(error){setState("error");setMessage(error instanceof Error?error.message:"Could not enable call notifications.");}
 }

 useEffect(()=>{
  if(typeof window==="undefined"||!("Notification" in window))return;
  if(Notification.permission==="denied"){setState("denied");return;}
  if(Notification.permission==="granted"&&publicKey){void subscribe();return;}
  setState("ready");
 },[]);

 if(state==="loading"||state==="enabled")return state==="enabled"?<p className="khatter-push-status" role="status">{message}</p>:null;
 return <div className="khatter-push-setup">
  <button type="button" onClick={()=>void subscribe()} disabled={state==="denied"}>{state==="denied"?"Notifications blocked":"Enable Khatter call alerts"}</button>
  {message&&<small role="status">{message}</small>}
 </div>;
}
