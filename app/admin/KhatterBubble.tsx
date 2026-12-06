"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {usePathname} from "next/navigation";
import {supabase} from "@/lib/supabase";

type Chat={id:string;title:string;is_group:boolean};
type Msg={id:string;sender_id:string;body:string;created_at:string};
type Position={x:number;y:number};

export default function KhatterBubble(){
 const pathname=usePathname();
 const hidden=pathname==="/admin/team"||pathname==="/admin/team/";
 const [uid,setUid]=useState("");
 const [chats,setChats]=useState<Chat[]>([]);
 const [selected,setSelected]=useState("");
 const [messages,setMessages]=useState<Msg[]>([]);
 const [draft,setDraft]=useState("");
 const [open,setOpen]=useState(false);
 const [unread,setUnread]=useState(0);
 const [position,setPosition]=useState<Position|null>(null);
 const drag=useRef<{startX:number;startY:number;originX:number;originY:number}|null>(null);
 const moved=useRef(false);
 const panelEnd=useRef<HTMLDivElement|null>(null);

 useEffect(()=>{try{const raw=localStorage.getItem("ff-khatter-bubble-position");if(raw)setPosition(JSON.parse(raw));else setPosition({x:Math.max(8,window.innerWidth-84),y:Math.max(8,window.innerHeight-84)});}catch{setPosition({x:Math.max(8,window.innerWidth-84),y:Math.max(8,window.innerHeight-84)});}},[]);
 useEffect(()=>{if(!supabase)return;let live=true;void supabase.auth.getSession().then(({data})=>{if(live)setUid(data.session?.user.id||"");});const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setUid(s?.user.id||""));return()=>{live=false;subscription.unsubscribe();};},[]);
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
 const refreshMessages=useCallback(async(id:string)=>{
  if(!supabase||!id||!uid)return;
  const r=await supabase.from("team_messages").select("id,sender_id,body,created_at").eq("conversation_id",id).order("created_at").limit(100);
  if(r.error)return;
  const rows=(r.data||[]) as Msg[];setMessages(rows);
  const unreadRows=rows.filter(m=>m.sender_id!==uid);
  if(unreadRows.length){
   const reads=await supabase.from("team_message_reads").select("message_id").eq("user_id",uid).in("message_id",unreadRows.map(m=>m.id));
   const readIds=new Set((reads.data||[]).map(x=>x.message_id));
   const pending=unreadRows.filter(m=>!readIds.has(m.id));
   if(pending.length)await supabase.from("team_message_reads").upsert(pending.map(m=>({message_id:m.id,user_id:uid,read_at:new Date().toISOString()})),{onConflict:"message_id,user_id"});
  }
 },[uid]);
 useEffect(()=>{if(!selected)return;void refreshMessages(selected);const timer=window.setInterval(()=>void refreshMessages(selected),7000);return()=>window.clearInterval(timer);},[selected,refreshMessages]);
 useEffect(()=>{const client=supabase;if(!client||!uid||!chats.length)return;let live=true;const count=async()=>{const ids=chats.map(c=>c.id);const [m,r]=await Promise.all([client.from("team_messages").select("id,sender_id").in("conversation_id",ids).neq("sender_id",uid).is("deleted_at",null),supabase.from("team_message_reads").select("message_id").eq("user_id",uid)]);if(!live||m.error||r.error)return;const read=new Set((r.data||[]).map(x=>x.message_id));setUnread((m.data||[]).filter(x=>!read.has(x.id)).length);};void count();const timer=window.setInterval(()=>void count(),12000);return()=>{live=false;window.clearInterval(timer);};},[uid,chats]);
 useEffect(()=>{panelEnd.current?.scrollIntoView({behavior:"smooth"});},[messages]);
 function startDrag(e:React.PointerEvent<HTMLButtonElement>){if(!position)return;drag.current={startX:e.clientX,startY:e.clientY,originX:position.x,originY:position.y};moved.current=false;e.currentTarget.setPointerCapture(e.pointerId);}
 function moveDrag(e:React.PointerEvent<HTMLButtonElement>){if(!drag.current)return;const dx=e.clientX-drag.current.startX,dy=e.clientY-drag.current.startY;if(Math.abs(dx)+Math.abs(dy)>5)moved.current=true;const x=Math.max(8,Math.min(window.innerWidth-68,drag.current.originX+dx));const y=Math.max(8,Math.min(window.innerHeight-68,drag.current.originY+dy));setPosition({x,y});}
 function endDrag(){if(drag.current&&position)try{localStorage.setItem("ff-khatter-bubble-position",JSON.stringify(position));}catch{}drag.current=null;}
 async function send(e:React.FormEvent){e.preventDefault();if(!supabase||!selected||!uid||!draft.trim())return;const body=draft.trim();setDraft("");const r=await supabase.from("team_messages").insert({conversation_id:selected,sender_id:uid,body});if(r.error){setDraft(body);return;}await refreshMessages(selected);}
 if(hidden||!uid)return null;
 const bubbleStyle:React.CSSProperties=position?{position:"fixed",left:position.x,top:position.y,right:"auto",bottom:"auto"}:{};
 return <div className="khatter-global-widget" style={bubbleStyle}>
  {open&&<section className="khatter-global-panel">
   <header><div><strong>Khatter</strong><small>Team messages</small></div><button type="button" aria-label="Close Khatter" onClick={()=>setOpen(false)}>×</button></header>
   <div className="khatter-global-content">
    <aside>{chats.length===0?<p>No conversations yet.</p>:chats.map(c=><button type="button" className={selected===c.id?"active":""} key={c.id} onClick={()=>setSelected(c.id)}>{c.title||"Conversation"}</button>)}</aside>
    <main>{selected?<><div className="khatter-global-messages">{messages.map(m=><article className={m.sender_id===uid?"mine":""} key={m.id}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleTimeString("en-NZ",{hour:"2-digit",minute:"2-digit"})}</small></article>)}<div ref={panelEnd}/></div><form onSubmit={send}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Message..." aria-label="Message"/><button disabled={!draft.trim()}>Send</button></form></>:<p>Select a conversation to view messages.</p>}</main>
   </div>
   <footer><a href="/fate-and-found/admin/team/">Open full Khatter</a></footer>
  </section>}
  <button type="button" className="khatter-global-bubble" style={position?{}:{}} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onClick={()=>{if(!moved.current)setOpen(v=>!v);moved.current=false;}} aria-label="Open Khatter messages"><span>✉</span>{unread>0&&<b>{unread>99?"99+":unread}</b>}</button>
 </div>;
}
