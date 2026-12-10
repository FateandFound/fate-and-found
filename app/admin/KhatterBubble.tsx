"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {usePathname} from "next/navigation";
import {supabase} from "@/lib/supabase";
import KhatterCalls from "./team/KhatterCalls";

type Chat={id:string;title:string;is_group:boolean};
type Msg={id:string;sender_id:string;body:string;created_at:string};
type ReadReceipt={message_id:string;user_id:string;read_at:string};
type Reaction={id:string;message_id:string;user_id:string;reaction:string};
type Position={x:number;y:number};
type TeamPerson={auth_user_id:string|null;email:string;display_name:string;is_active:boolean};

export default function KhatterBubble(){
 const pathname=usePathname();
 const hidden=pathname==="/admin/team"||pathname==="/admin/team/";
 const [uid,setUid]=useState("");
 const [chats,setChats]=useState<Chat[]>([]);
 const [members,setMembers]=useState<TeamPerson[]>([]);
 const [callTargets,setCallTargets]=useState<TeamPerson[]>([]);
 const [callTarget,setCallTarget]=useState("");
 const [callRequest,setCallRequest]=useState<{targetId:string;kind:"voice"|"video";nonce:number}|null>(null);
 const [selected,setSelected]=useState("");
 const [messages,setMessages]=useState<Msg[]>([]);
 const [reads,setReads]=useState<ReadReceipt[]>([]);
 const [reactions,setReactions]=useState<Reaction[]>([]);
 const [draft,setDraft]=useState("");
 const [open,setOpen]=useState(false);
 const [unread,setUnread]=useState(0);
 const [position,setPosition]=useState<Position|null>(null);
 const [incomingCall,setIncomingCall]=useState<{id:string;caller_id:string;call_type:"voice"|"video"}|null>(null);
 const [incomingCaller,setIncomingCaller]=useState("Team member");
 const drag=useRef<{startX:number;startY:number;originX:number;originY:number}|null>(null);
 const moved=useRef(false);
 const panelEnd=useRef<HTMLDivElement|null>(null);

 useEffect(()=>{try{const raw=localStorage.getItem("ff-khatter-bubble-position");if(raw)setPosition(JSON.parse(raw));else setPosition({x:Math.max(8,window.innerWidth-84),y:Math.max(8,window.innerHeight-84)});}catch{setPosition({x:Math.max(8,window.innerWidth-84),y:Math.max(8,window.innerHeight-84)});}},[]);
 useEffect(()=>{if(!supabase)return;let live=true;void supabase.auth.getSession().then(({data})=>{if(live)setUid(data.session?.user.id||"");});const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setUid(s?.user.id||""));return()=>{live=false;subscription.unsubscribe();};},[]);
 useEffect(()=>{if(!supabase||!uid)return;let live=true;void supabase.from("team_members").select("auth_user_id,email,display_name,is_active").eq("is_active",true).not("auth_user_id","is",null).then(({data,error})=>{if(live&&!error)setMembers((data||[]) as TeamPerson[]);});return()=>{live=false;};},[uid]);
 useEffect(()=>{const handler=(event:Event)=>{const detail=(event as CustomEvent<{targetId:string;kind:"voice"|"video"}>).detail;if(detail?.targetId&&detail?.kind)setCallRequest({targetId:detail.targetId,kind:detail.kind,nonce:Date.now()});};window.addEventListener("khatter:start-call",handler);return()=>window.removeEventListener("khatter:start-call",handler);},[]);
 useEffect(()=>{if(!supabase||!selected||!uid){setCallTargets([]);setCallTarget("");return;}let live=true;void supabase.from("team_conversation_members").select("user_id").eq("conversation_id",selected).not("joined_at","is",null).then(({data,error})=>{if(!live||error)return;const ids=(data||[]).map(row=>row.user_id).filter(id=>id!==uid);const people=members.filter(m=>m.auth_user_id&&ids.includes(m.auth_user_id));setCallTargets(people);setCallTarget(people.length===1?people[0].auth_user_id||"":people[0]?.auth_user_id||"");});return()=>{live=false;};},[selected,uid,members]);
 const loadChats=useCallback(async()=>{
  if(!supabase||!uid)return;
  const memberships=await supabase.from("team_conversation_members").select("conversation_id").eq("user_id",uid).not("joined_at","is",null);
  if(memberships.error)return;
  const ids=(memberships.data||[]).map(x=>x.conversation_id);
  if(!ids.length){setChats([]);return;}
  const rows=await supabase.from("team_conversations").select("id,title,is_group").in("id",ids).order("created_at",{ascending:false});
  if(!rows.error)setChats((rows.data||[]) as Chat[]);
 },[uid]);
 useEffect(()=>{void loadChats();if(!uid)return;const timer=window.setInterval(()=>void loadChats(),20000);return()=>window.clearInterval(timer);},[uid,loadChats]);
 useEffect(()=>{
  const client=supabase;if(!client||!uid)return;
  let live=true;
  const checkIncoming=async()=>{
   const result=await client.from("team_calls").select("id,caller_id,call_type").eq("callee_id",uid).eq("status","ringing").order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(!live||result.error)return;
   const row=result.data as {id:string;caller_id:string;call_type:"voice"|"video"}|null;
   setIncomingCall(row);
   if(row){
    const member=await client.from("team_members").select("display_name,email").eq("auth_user_id",row.caller_id).maybeSingle();
    if(live&&!member.error)setIncomingCaller(member.data?.display_name||member.data?.email||"Team member");
   }
  };
  void checkIncoming();
  const channel=client.channel("khatter-dashboard-incoming-"+uid).on("postgres_changes",{event:"*",schema:"public",table:"team_calls",filter:"callee_id=eq."+uid},()=>void checkIncoming()).subscribe();
  const timer=window.setInterval(()=>void checkIncoming(),2500);
  return()=>{live=false;window.clearInterval(timer);void client.removeChannel(channel);};
 },[uid]);
 const refreshMessages=useCallback(async(id:string)=>{
  if(!supabase||!id||!uid)return;
  const r=await supabase.from("team_messages").select("id,sender_id,body,created_at").eq("conversation_id",id).is("deleted_at",null).order("created_at").limit(100);
  if(r.error)return;
  const rows=(r.data||[]) as Msg[];setMessages(rows);
  const ids=rows.map(m=>m.id);
  if(ids.length){
   const [readRows,reactionRows]=await Promise.all([
    supabase.from("team_message_reads").select("message_id,user_id,read_at").in("message_id",ids),
    supabase.from("team_message_reactions").select("id,message_id,user_id,reaction").in("message_id",ids)
   ]);
   if(!readRows.error)setReads((readRows.data||[]) as ReadReceipt[]);
   if(!reactionRows.error)setReactions((reactionRows.data||[]) as Reaction[]);
  }else{setReads([]);setReactions([]);}
  const unreadRows=rows.filter(m=>m.sender_id!==uid);
  if(unreadRows.length){
   const reads=await supabase.from("team_message_reads").select("message_id").eq("user_id",uid).in("message_id",unreadRows.map(m=>m.id));
   const readIds=new Set((reads.data||[]).map(x=>x.message_id));
   const pending=unreadRows.filter(m=>!readIds.has(m.id));
   if(pending.length)await supabase.from("team_message_reads").upsert(pending.map(m=>({message_id:m.id,user_id:uid,read_at:new Date().toISOString()})),{onConflict:"message_id,user_id"});
  }
 },[uid]);
 async function toggleLike(messageId:string){
  if(!supabase||!uid)return;
  const existing=reactions.find(r=>r.message_id===messageId&&r.user_id===uid&&r.reaction==="like");
  if(existing){const result=await supabase.from("team_message_reactions").delete().eq("id",existing.id).eq("user_id",uid);if(!result.error)setReactions(rows=>rows.filter(r=>r.id!==existing.id));}
  else{const result=await supabase.from("team_message_reactions").insert({message_id:messageId,user_id:uid,reaction:"like"}).select("id,message_id,user_id,reaction").single();if(!result.error&&result.data)setReactions(rows=>[...rows,result.data as Reaction]);}
 }
 useEffect(()=>{if(!selected)return;void refreshMessages(selected);const timer=window.setInterval(()=>void refreshMessages(selected),7000);return()=>window.clearInterval(timer);},[selected,refreshMessages]);
 useEffect(()=>{const client=supabase;if(!client||!uid||!chats.length)return;let live=true;const count=async()=>{const ids=chats.map(c=>c.id);const [m,r]=await Promise.all([client.from("team_messages").select("id,sender_id").in("conversation_id",ids).neq("sender_id",uid).is("deleted_at",null),client.from("team_message_reads").select("message_id").eq("user_id",uid)]);if(!live||m.error||r.error)return;const read=new Set((r.data||[]).map(x=>x.message_id));setUnread((m.data||[]).filter(x=>!read.has(x.id)).length);};void count();const timer=window.setInterval(()=>void count(),12000);return()=>{live=false;window.clearInterval(timer);};},[uid,chats]);
 useEffect(()=>{panelEnd.current?.scrollIntoView({behavior:"smooth"});},[messages]);
 function startDrag(e:React.PointerEvent<HTMLButtonElement>){if(!position)return;drag.current={startX:e.clientX,startY:e.clientY,originX:position.x,originY:position.y};moved.current=false;e.currentTarget.setPointerCapture(e.pointerId);}
 function moveDrag(e:React.PointerEvent<HTMLButtonElement>){if(!drag.current)return;const dx=e.clientX-drag.current.startX,dy=e.clientY-drag.current.startY;if(Math.abs(dx)+Math.abs(dy)>5)moved.current=true;const x=Math.max(8,Math.min(window.innerWidth-68,drag.current.originX+dx));const y=Math.max(8,Math.min(window.innerHeight-68,drag.current.originY+dy));setPosition({x,y});}
 function endDrag(){if(drag.current&&position)try{localStorage.setItem("ff-khatter-bubble-position",JSON.stringify(position));}catch{}drag.current=null;}
 async function declineIncomingCall(){
  if(!supabase||!incomingCall)return;
  const call=incomingCall;setIncomingCall(null);
  await supabase.from("team_calls").update({status:"declined",ended_at:new Date().toISOString()}).eq("id",call.id).eq("callee_id",uid).eq("status","ringing");
 }
 async function send(e:React.FormEvent){e.preventDefault();if(!supabase||!selected||!uid||!draft.trim())return;const body=draft.trim();setDraft("");const r=await supabase.from("team_messages").insert({conversation_id:selected,sender_id:uid,body});if(r.error){setDraft(body);return;}await refreshMessages(selected);}
 if(hidden||!uid)return null;
 const bubbleStyle:React.CSSProperties=position?{position:"fixed",left:position.x,top:position.y,right:"auto",bottom:"auto"}:{};
 return <div className="khatter-global-widget" style={bubbleStyle}>
  {incomingCall&&!hidden&&<section role="alertdialog" aria-label="Incoming Khatter call" style={{position:"fixed",zIndex:10000,top:20,left:"50%",transform:"translateX(-50%)",width:"min(420px,calc(100vw - 32px))",padding:20,border:"1px solid #d8d0c8",borderRadius:16,background:"#fff",boxShadow:"0 18px 60px rgba(0,0,0,.22)"}}><p style={{margin:"0 0 6px",fontSize:11,letterSpacing:1.2,fontWeight:700}}>KHATTER · INCOMING CALL</p><strong style={{fontSize:19}}>{incomingCaller}</strong><p style={{margin:"6px 0 16px",color:"#625b55"}}>Incoming {incomingCall.call_type} call</p><div style={{display:"flex",gap:10}}><button type="button" className="button dark-button" style={{flex:1}} onClick={()=>{window.location.href="/fate-and-found/admin/team/?acceptCall="+encodeURIComponent(incomingCall.id);}}>Accept</button><button type="button" className="text-button" style={{flex:1,border:"1px solid #ddd",borderRadius:8}} onClick={()=>void declineIncomingCall()}>Decline</button></div></section>}
  {open&&<section className="khatter-global-panel">
   <header><div><strong>Khatter</strong><small>Team messages</small></div><button type="button" aria-label="Close Khatter" onClick={()=>setOpen(false)}>×</button></header>
   <div className="khatter-global-content">
    <aside>{chats.length===0?<p>No conversations yet.</p>:chats.map(c=><button type="button" className={selected===c.id?"active":""} key={c.id} onClick={()=>setSelected(c.id)}>{c.title||"Conversation"}</button>)}</aside>
    <main>{selected?<><div className="khatter-global-call-controls"><select aria-label="Call team member" value={callTarget} onChange={e=>setCallTarget(e.target.value)}><option value="">Choose a caller</option>{callTargets.map(person=><option key={person.auth_user_id} value={person.auth_user_id||""}>{person.display_name||person.email}</option>)}</select><button type="button" disabled={!callTarget} onClick={()=>setCallRequest({targetId:callTarget,kind:"voice",nonce:Date.now()})} aria-label="Start voice call">Voice call</button><button type="button" disabled={!callTarget} onClick={()=>setCallRequest({targetId:callTarget,kind:"video",nonce:Date.now()})} aria-label="Start video call">Video call</button></div><div className="khatter-global-messages">{messages.map(m=><article className={m.sender_id===uid?"mine":""} key={m.id}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleTimeString("en-NZ",{hour:"2-digit",minute:"2-digit"})}</small><div className="khatter-global-message-actions"><button type="button" className={reactions.some(r=>r.message_id===m.id&&r.user_id===uid&&r.reaction==="like")?"is-active":""} onClick={()=>void toggleLike(m.id)} aria-label="Like message" title="Like message">♥ {reactions.filter(r=>r.message_id===m.id&&r.reaction==="like").length||""}</button>{m.sender_id===uid&&reads.some(r=>r.message_id===m.id&&r.user_id!==uid)&&<span>Seen</span>}</div></article>)}<div ref={panelEnd}/></div><form onSubmit={send}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Message..." aria-label="Message"/><button disabled={!draft.trim()}>Send</button></form></>:<p>Select a conversation to view messages.</p>}</main>
   </div>
   <footer><a href="/fate-and-found/admin/team/">Open full Khatter</a></footer>
  </section>}
  <button type="button" className="khatter-global-bubble" style={position?{}:{}} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onClick={()=>{if(!moved.current)setOpen(v=>!v);moved.current=false;}} aria-label="Open Khatter messages"><span>✉</span>{unread>0&&<b>{unread>99?"99+":unread}</b>}</button>
  <KhatterCalls members={members} uid={uid} request={callRequest} compact />
 </div>;
}
