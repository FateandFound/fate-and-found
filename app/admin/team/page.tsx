"use client";
import {useCallback,useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";

type Member={email:string;display_name:string;role:"owner"|"employee";is_active:boolean;invited_at:string};
export default function TeamAccessPage(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[members,setMembers]=useState<Member[]>([]);
 const [email,setEmail]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!supabase)return;
  const {data,error}=await supabase.from("team_members").select("email,display_name,role,is_active,invited_at").order("role").order("email");
  if(error){setError(error.message);return;}
  setMembers((data||[]) as Member[]);
 },[]);
 useEffect(()=>{(async()=>{
  if(!supabase){setReady(true);return;}
  const {data}=await supabase.auth.getSession();
  if(data.session){
   const {data:admin}=await supabase.rpc("is_fate_found_admin");
   if(admin===true){setAllowed(true);await load();}
  }
  setReady(true);
 })();},[load]);
 async function invite(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(!supabase)return;
  setBusy(true);setMessage("");setError("");
  const {data,error}=await supabase.functions.invoke("manage-team-access",{body:{action:"invite",email}});
  if(error)setError(error.message);
  else if(data?.error)setError(data.error);
  else{setMessage(data?.message||"Employee invitation processed.");setEmail("");await load();}
  setBusy(false);
 }
 async function remove(emailToRemove:string){
  if(!supabase||!window.confirm("Remove this employee's Fate & Found dashboard access?"))return;
  setBusy(true);setMessage("");setError("");
  const {data,error}=await supabase.functions.invoke("manage-team-access",{body:{action:"remove",email:emailToRemove}});
  if(error)setError(error.message);
  else if(data?.error)setError(data.error);
  else{setMessage(data?.message||"Employee access removed.");await load();}
  setBusy(false);
 }
 if(!ready)return <main className="admin-page"><p>Loading team access…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>Team &amp; Access</h1><p>Sign in through an authorised admin account to view this page.</p><a className="button dark-button" href="/fate-and-found/admin/">Go to dashboard</a></section></main>;
 return <main className="admin-page admin-orders-page">
  <div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · TEAM ACCESS</span></div>
  <div className="admin-page-intro"><p className="eyebrow">PRIVATE WORKSPACE</p><h1>Team &amp; <em>access.</em></h1><p>Manage who can sign in to the Fate &amp; Found administration dashboard.</p></div>
  {message&&<p className="admin-message" role="status">{message}</p>}{error&&<p className="admin-message" role="alert">{error}</p>}
  <section className="admin-dashboard-shortcuts">
   <div className="admin-section-heading"><p className="eyebrow">OWNER ACCOUNTS</p><h2>Full access</h2></div>
   <p>These three accounts have Owner-level dashboard access. Owner accounts are protected from removal in this page.</p>
   <div className="admin-enquiry-list">{members.filter(m=>m.role==="owner").map(m=><article className="admin-enquiry-card" key={m.email}><header><strong>{m.display_name}</strong><span className="admin-enquiry-status">OWNER</span></header><p>{m.email}</p></article>)}</div>
  </section>
  <section className="admin-dashboard-shortcuts">
   <div className="admin-section-heading"><p className="eyebrow">EMPLOYEE ACCOUNTS</p><h2>Invite an employee</h2></div>
   <p>Employees receive their own login. Their account can be removed here when they no longer need access.</p>
   <form onSubmit={invite} className="admin-enquiry-controls"><label>EMPLOYEE EMAIL ADDRESS<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="employee@example.com"/></label><button className="button dark-button" disabled={busy}>{busy?"Please wait…":"Send invitation"}</button></form>
   <div className="admin-enquiry-list">{members.filter(m=>m.role==="employee").map(m=><article className="admin-enquiry-card" key={m.email}><header><div><strong>{m.email}</strong><small>{m.is_active?"Dashboard access active":"Access inactive"}</small></div><button className="text-button" type="button" disabled={busy} onClick={()=>void remove(m.email)}>Remove access</button></header></article>)}</div>
   {members.filter(m=>m.role==="employee").length===0&&<p>No employee accounts have been added.</p>}
  </section>
  <p className="admin-dashboard-foot">ACCOUNT SECURITY · INDIVIDUAL LOGINS · PRIVATE ADMINISTRATION</p>
 </main>;
}
