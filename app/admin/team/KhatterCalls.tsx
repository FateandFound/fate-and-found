"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabase";

type TeamPerson={auth_user_id:string|null;email:string;display_name:string;is_active:boolean};
type CallRow={id:string;caller_id:string;callee_id:string;call_type:"voice"|"video";status:"ringing"|"accepted"|"declined"|"missed"|"ended";created_at:string;answered_at:string|null;ended_at:string|null};
type SignalRow={id:string;call_id:string;from_user_id:string;to_user_id:string;signal_type:"offer"|"answer"|"ice-candidate";payload:RTCSessionDescriptionInit|RTCIceCandidateInit};
const FALLBACK_ICE_SERVERS:RTCIceServer[]=[{urls:"stun:stun.l.google.com:19302"}];

async function getIceServers():Promise<RTCIceServer[]>{
 if(!supabase)return FALLBACK_ICE_SERVERS;
 try{
  const result=await supabase.functions.invoke("khatter-ice-config");
  const servers=result.data?.iceServers;
  if(!result.error&&Array.isArray(servers)&&servers.length)return servers as RTCIceServer[];
 }catch{}
 return FALLBACK_ICE_SERVERS;
}

export default function KhatterCalls({members,uid,request,compact=false}:{members:TeamPerson[];uid:string;request:{targetId:string;kind:"voice"|"video";nonce:number}|null;compact?:boolean}){
 const [calls,setCalls]=useState<CallRow[]>([]);
 const [active,setActive]=useState<CallRow|null>(null);
 const [incoming,setIncoming]=useState<CallRow|null>(null);
 const [personId,setPersonId]=useState("");
 const [kind,setKind]=useState<"voice"|"video">("voice");
 const [statusText,setStatusText]=useState("");
 const [history,setHistory]=useState<CallRow[]>([]);
 const [speakerMuted,setSpeakerMuted]=useState(false);
 const [micMuted,setMicMuted]=useState(false);
 const [cameraOff,setCameraOff]=useState(false);
 const [remoteStream,setRemoteStream]=useState<MediaStream|null>(null);
 const [localStream,setLocalStream]=useState<MediaStream|null>(null);
 const [historySearch,setHistorySearch]=useState("");
 const [historyType,setHistoryType]=useState<"all"|"voice"|"video">("all");
 const [historyDirection,setHistoryDirection]=useState<"all"|"incoming"|"outgoing">("all");
 const pc=useRef<RTCPeerConnection|null>(null);
 const local=useRef<MediaStream|null>(null);
 const remote=useRef<MediaStream|null>(null);
 const activeRef=useRef<CallRow|null>(null);
 const processed=useRef<Set<string>>(new Set());
 const pendingIce=useRef<RTCIceCandidateInit[]>([]);
 const audioRef=useRef<HTMLAudioElement|null>(null);
 const videoRef=useRef<HTMLVideoElement|null>(null);
 const localVideoRef=useRef<HTMLVideoElement|null>(null);

 const personName=(id:string)=>members.find(m=>m.auth_user_id===id)?.display_name||members.find(m=>m.auth_user_id===id)?.email||"Team member";
 const refreshHistory=useCallback(async()=>{
  if(!supabase||!uid)return;
  const rows:CallRow[]=[];let offset=0;const pageSize=1000;
  while(true){
   const r=await supabase.from("team_calls").select("id,caller_id,callee_id,call_type,status,created_at,answered_at,ended_at").or(`caller_id.eq.${uid},callee_id.eq.${uid}`).order("created_at",{ascending:false}).range(offset,offset+pageSize-1);
   if(r.error){setStatusText("Could not load call history: "+r.error.message);return;}
   const batch=(r.data||[]) as CallRow[];rows.push(...batch);if(batch.length<pageSize)break;offset+=pageSize;
  }
  setHistory(rows);
 },[uid]);

 const stopMedia=useCallback(()=>{
  if(pc.current){pc.current.onicecandidate=null;pc.current.ontrack=null;pc.current.close();pc.current=null;}
  if(local.current){local.current.getTracks().forEach(t=>t.stop());local.current=null;}
  remote.current=null;pendingIce.current=[];setLocalStream(null);setRemoteStream(null);setMicMuted(false);setCameraOff(false);setSpeakerMuted(false);
 },[]);
 const clearActive=useCallback(()=>{
  stopMedia();activeRef.current=null;setActive(null);setIncoming(null);setStatusText("");
 },[stopMedia]);

 const sendSignal=useCallback(async(call:CallRow,to:string,type:SignalRow["signal_type"],payload:RTCSessionDescriptionInit|RTCIceCandidateInit)=>{
  if(!supabase)return;
  const r=await supabase.from("team_call_signals").insert({call_id:call.id,from_user_id:uid,to_user_id:to,signal_type:type,payload});
  if(r.error){setStatusText("Call connection error: "+r.error.message);throw r.error;}
 },[uid]);

 const makePeer=useCallback((call:CallRow,peerId:string,stream:MediaStream,iceServers:RTCIceServer[])=>{
  const connection=new RTCPeerConnection({iceServers,iceTransportPolicy:"all"});
  pc.current=connection;
  stream.getTracks().forEach(track=>connection.addTrack(track,stream));
  connection.ontrack=(event)=>{
   const incomingStream=event.streams[0]||new MediaStream([event.track]);
   remote.current=incomingStream;setRemoteStream(incomingStream);
  };
  connection.onicecandidate=(event)=>{
   if(event.candidate)void sendSignal(call,peerId,"ice-candidate",event.candidate.toJSON());
  };
  connection.onconnectionstatechange=()=>{
   if(connection.connectionState==="connected")setStatusText("Connected");
   if(connection.connectionState==="failed")setStatusText("Connection failed. Check your network and try again.");
   if(connection.connectionState==="disconnected")setStatusText("Reconnecting…");
  };
  return connection;
 },[sendSignal]);

 const applySignal=useCallback(async(call:CallRow,signal:SignalRow)=>{
  if(signal.from_user_id===uid||signal.to_user_id!==uid||processed.current.has(signal.id))return;
  const connection=pc.current;
  // Do not mark a signal as processed until a peer connection exists.
  // The offer/ICE can arrive just before the browser finishes opening the microphone.
  if(!connection)return;
  processed.current.add(signal.id);
  try{
   if(signal.signal_type==="offer"&&call.callee_id===uid){
    await connection.setRemoteDescription(new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit));
    for(const candidate of pendingIce.current.splice(0))await connection.addIceCandidate(new RTCIceCandidate(candidate));
    const answer=await connection.createAnswer();await connection.setLocalDescription(answer);
    await sendSignal(call,call.caller_id,"answer",answer);
    await supabase?.from("team_calls").update({status:"accepted",answered_at:new Date().toISOString()}).eq("id",call.id);
   }else if(signal.signal_type==="answer"&&call.caller_id===uid){
    await connection.setRemoteDescription(new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit));
    for(const candidate of pendingIce.current.splice(0))await connection.addIceCandidate(new RTCIceCandidate(candidate));
   }else if(signal.signal_type==="ice-candidate"){
    const candidate=signal.payload as RTCIceCandidateInit;
    if(connection.remoteDescription)await connection.addIceCandidate(new RTCIceCandidate(candidate));
    else pendingIce.current.push(candidate);
   }
  }catch(e){setStatusText(e instanceof Error?"Call setup error: "+e.message:"Could not establish the call connection.");}
 },[uid,sendSignal]);

 useEffect(()=>{
  if(!supabase||!uid)return;
  const client=supabase;
  let live=true;
  const load=async()=>{
   const r=await client.from("team_calls").select("id,caller_id,callee_id,call_type,status,created_at,answered_at,ended_at").or(`caller_id.eq.${uid},callee_id.eq.${uid}`).order("created_at",{ascending:false}).limit(50);
   if(!live||r.error)return;
   const rows=(r.data||[]) as CallRow[];setCalls(rows);
   const ringing=rows.find(c=>c.callee_id===uid&&c.status==="ringing");
   setIncoming(previous=>ringing&&!activeRef.current?ringing:previous&&rows.some(row=>row.id===previous.id&&row.status==="ringing")?previous:null);
   const current=activeRef.current;
   if(current){const latest=rows.find(row=>row.id===current.id);if(latest&&["ended","declined","missed"].includes(latest.status)){clearActive();setStatusText("The other participant ended the call.");}}
  };
  void load();void refreshHistory();
  const channel=client.channel("khatter-calls-"+uid)
   .on("postgres_changes",{event:"*",schema:"public",table:"team_calls"},()=>{void load();void refreshHistory();})
   .subscribe();
  const timer=window.setInterval(()=>void load(),5000);
  return()=>{live=false;window.clearInterval(timer);void client.removeChannel(channel);};
 },[uid,clearActive,refreshHistory]);

 useEffect(()=>{
  if(!active||!supabase)return;
  const client=supabase;
  let live=true;
  const fetchSignals=async()=>{
   const r=await client.from("team_call_signals").select("id,call_id,from_user_id,to_user_id,signal_type,payload").eq("call_id",active.id).eq("to_user_id",uid).order("created_at");
   if(!live||r.error)return;
   for(const signal of (r.data||[]) as SignalRow[])await applySignal(active,signal);
  };
  void fetchSignals();
  const channel=client.channel("khatter-call-signals-"+active.id)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"team_call_signals",filter:"call_id=eq."+active.id},()=>{void fetchSignals();})
   .subscribe();
  const timer=window.setInterval(()=>void fetchSignals(),1800);
  return()=>{live=false;window.clearInterval(timer);void client.removeChannel(channel);};
 },[active?.id,uid,applySignal]);

 useEffect(()=>{let live=true;const play=async(el:HTMLMediaElement|null,stream:MediaStream|null)=>{if(!el||!stream)return;el.srcObject=stream;try{await el.play();}catch{if(live)setStatusText("Call connected. If you cannot hear audio, select Enable audio.");}};if(remoteStream){void play(audioRef.current,remoteStream);void play(videoRef.current,remoteStream);}if(localStream)void play(localVideoRef.current,localStream);return()=>{live=false;};},[remoteStream,localStream,active?.call_type]);

 useEffect(()=>()=>{stopMedia();},[stopMedia]);

 async function startCall(targetId=personId,callKind=kind){
  if(!supabase||!targetId||targetId===uid)return;
  const target=members.find(m=>m.auth_user_id===targetId&&m.is_active);
  if(!target){setStatusText("Choose an active team member.");return;}
  setStatusText("Requesting microphone and camera permission…");
  try{
   const iceServers=await getIceServers();
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:callKind==="video"});
   local.current=stream;setLocalStream(stream);
   const row=await supabase.from("team_calls").insert({caller_id:uid,callee_id:targetId,call_type:callKind,status:"ringing"}).select("id,caller_id,callee_id,call_type,status,created_at,answered_at,ended_at").single();
   if(row.error)throw row.error;
   const call=row.data as CallRow;activeRef.current=call;setActive(call);setIncoming(null);setStatusText("Calling "+personName(targetId)+"…");
   // Push delivery is best-effort: the in-dashboard call continues if push is unavailable.
   void supabase.functions.invoke("send-khatter-push",{body:{callId:call.id}});
   const connection=makePeer(call,targetId,stream,iceServers);
   const offer=await connection.createOffer();await connection.setLocalDescription(offer);
   await sendSignal(call,targetId,"offer",offer);
   await refreshHistory();
  }catch(e){
   stopMedia();setStatusText(e instanceof Error?e.message:"Unable to start the call. Check camera and microphone permissions.");
  }
 }

 useEffect(()=>{if(!request)return;setPersonId(request.targetId);setKind(request.kind);void startCall(request.targetId,request.kind);},[request]);

 async function acceptCall(){
  if(!supabase||!incoming)return;
  const call=incoming;setStatusText("Connecting…");
  try{
   const iceServers=await getIceServers();
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:call.call_type==="video"});
   local.current=stream;setLocalStream(stream);activeRef.current=call;setActive(call);setIncoming(null);
   makePeer(call,call.caller_id,stream,iceServers);
   // The caller's offer is picked up by the active-call signalling listener.
   setStatusText("Joining call…");
  }catch(e){setStatusText(e instanceof Error?e.message:"Camera or microphone permission was not granted.");}
 }

 useEffect(()=>{
  if(!incoming||active)return;
  const params=new URLSearchParams(window.location.search);
  const acceptId=params.get("acceptCall");
  const declineId=params.get("declineCall");
  if(acceptId!==incoming.id&&declineId!==incoming.id)return;
  params.delete("acceptCall");params.delete("declineCall");
  const query=params.toString();
  window.history.replaceState({}, "", window.location.pathname+(query?"?"+query:"")+window.location.hash);
  if(acceptId===incoming.id)void acceptCall();
  else if(supabase){
   void supabase.from("team_calls").update({status:"declined",ended_at:new Date().toISOString()}).eq("id",incoming.id);
   setIncoming(null);
  }
 },[incoming?.id,active?.id]);

 async function declineCall(){
  if(!supabase||!incoming)return;
  await supabase.from("team_calls").update({status:"declined",ended_at:new Date().toISOString()}).eq("id",incoming.id);
  setIncoming(null);await refreshHistory();
 }
 async function endCall(){
  if(supabase&&active)await supabase.from("team_calls").update({status:"ended",ended_at:new Date().toISOString()}).eq("id",active.id);
  clearActive();await refreshHistory();
 }
 function toggleMic(){const next=!micMuted;local.current?.getAudioTracks().forEach(t=>t.enabled=!next);setMicMuted(next);}
 function toggleCamera(){const next=!cameraOff;local.current?.getVideoTracks().forEach(t=>t.enabled=!next);setCameraOff(next);}
 function toggleSpeaker(){const next=!speakerMuted;if(audioRef.current)audioRef.current.muted=next;if(videoRef.current)videoRef.current.muted=true;setSpeakerMuted(next);}
 const filteredHistory=history.filter(call=>{
  const otherId=call.caller_id===uid?call.callee_id:call.caller_id;
  const otherName=personName(otherId).toLowerCase();
  const matchesSearch=!historySearch||otherName.includes(historySearch.toLowerCase())||call.status.includes(historySearch.toLowerCase());
  const matchesType=historyType==="all"||call.call_type===historyType;
  const matchesDirection=historyDirection==="all"||(historyDirection==="outgoing"?call.caller_id===uid:call.callee_id===uid);
  return matchesSearch&&matchesType&&matchesDirection;
 });
 const callDuration=(call:CallRow)=>{
  if(!call.answered_at)return "Not answered";
  const end=call.ended_at?new Date(call.ended_at).getTime():Date.now();
  const seconds=Math.max(0,Math.floor((end-new Date(call.answered_at).getTime())/1000));
  return `${Math.floor(seconds/60)}m ${seconds%60}s`;
 };

 if(compact)return <section className="khatter-call-compact" aria-live="polite" style={{display:incoming||active||statusText?"block":"none"}}>
  {incoming&&!active&&<div role="alertdialog" aria-label="Incoming Khatter call"><strong>Incoming {incoming.call_type} call</strong><p>{personName(incoming.caller_id)} is calling you.</p><div><button type="button" className="button dark-button" onClick={()=>void acceptCall()}>Accept</button><button type="button" className="text-button" onClick={()=>void declineCall()}>Decline</button></div></div>}
  {active&&<div role="region" aria-label="Active Khatter call"><div><strong>{active.call_type==="video"?"Video call":"Voice call"}</strong><p>{personName(active.caller_id===uid?active.callee_id:active.caller_id)} · {statusText||active.status}</p><button type="button" className="button dark-button" onClick={()=>void endCall()}>End call</button></div>{active.call_type==="video"&&<div className="khatter-call-compact-video"><video ref={videoRef} autoPlay muted playsInline/><video ref={localVideoRef} autoPlay muted playsInline/></div>}<audio ref={audioRef} autoPlay playsInline style={{display:"none"}}/><div><button type="button" className="text-button" onClick={()=>{const el=audioRef.current;if(el){el.muted=false;if(videoRef.current)videoRef.current.muted=true;void el.play().then(()=>setStatusText("Audio enabled")).catch(()=>setStatusText("Allow audio playback in your browser, then try again."));}}}>Enable audio</button><button type="button" className="text-button" onClick={toggleMic}>{micMuted?"Unmute microphone":"Mute microphone"}</button>{active.call_type==="video"&&<button type="button" className="text-button" onClick={toggleCamera}>{cameraOff?"Turn camera on":"Turn camera off"}</button>}<button type="button" className="text-button" onClick={toggleSpeaker}>{speakerMuted?"Unmute speaker":"Mute speaker"}</button></div></div>}
  {statusText&&!active&&!incoming&&<p role="status">{statusText}</p>}
 </section>;
 return <section id="khatter-calling" className="admin-dashboard-shortcuts" style={{marginTop:22,scrollMarginTop:24}}>
  <div className="admin-section-heading"><p className="eyebrow">KHATTER · CALLING</p><h2>Voice &amp; video calls</h2><p>Call another active team member from Khatter. Your browser will ask for microphone or camera permission.</p></div>
  <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"end"}}>
   <label style={{display:"grid",gap:6,flex:"1 1 220px"}}>Team member<select value={personId} onChange={e=>setPersonId(e.target.value)} style={{padding:12,border:"1px solid #ddd",borderRadius:8,background:"white"}}><option value="">Choose a team member</option>{members.filter(m=>m.is_active&&m.auth_user_id&&m.auth_user_id!==uid).map(m=><option key={m.auth_user_id!} value={m.auth_user_id!}>{m.display_name} · {m.email}</option>)}</select></label>
   <label style={{display:"grid",gap:6}}>Call type<select value={kind} onChange={e=>setKind(e.target.value as "voice"|"video")} style={{padding:12,border:"1px solid #ddd",borderRadius:8,background:"white"}}><option value="voice">Voice</option><option value="video">Video</option></select></label>
   <button type="button" className="button dark-button" disabled={!personId||!!active||!!incoming} onClick={()=>void startCall()}>Start call</button>
  </div>
  {statusText&&<p role="status" style={{marginTop:12}}>{statusText}</p>}
  {incoming&&!active&&<div role="dialog" aria-modal="true" style={{marginTop:16,padding:18,border:"1px solid #d8d0c8",borderRadius:12,background:"#faf7f3"}}><strong>Incoming {incoming.call_type} call</strong><p>{personName(incoming.caller_id)} is calling you.</p><div style={{display:"flex",gap:10}}><button type="button" className="button dark-button" onClick={()=>void acceptCall()}>Accept</button><button type="button" className="text-button" onClick={()=>void declineCall()}>Decline</button></div></div>}
  {active&&<div style={{marginTop:16,padding:16,border:"1px solid #ded8d2",borderRadius:12,background:"#f8f6f3"}}>
   <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center"}}><div><strong>{active.call_type==="video"?"Video call":"Voice call"}</strong><p style={{margin:"4px 0"}}>{personName(active.caller_id===uid?active.callee_id:active.caller_id)} · {statusText||active.status}</p></div><button type="button" className="button dark-button" onClick={()=>void endCall()}>End call</button></div>
   {active.call_type==="video"&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,marginTop:12}}><video ref={videoRef} autoPlay muted playsInline style={{width:"100%",minHeight:150,background:"#242424",borderRadius:10}}/><video ref={localVideoRef} autoPlay muted playsInline style={{width:"100%",minHeight:150,background:"#242424",borderRadius:10}}/></div>}
   <audio ref={audioRef} autoPlay playsInline style={{display:"none"}}/>
   <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}><button type="button" className="text-button" onClick={()=>{const el=audioRef.current;if(el){el.muted=false;if(videoRef.current)videoRef.current.muted=true;void el.play().then(()=>setStatusText("Audio enabled")).catch(()=>setStatusText("Allow audio playback in your browser, then try again."));}}}>Enable audio</button><button type="button" className="text-button" onClick={toggleMic}>{micMuted?"Unmute microphone":"Mute microphone"}</button>{active.call_type==="video"&&<button type="button" className="text-button" onClick={toggleCamera}>{cameraOff?"Turn camera on":"Turn camera off"}</button>}<button type="button" className="text-button" onClick={toggleSpeaker}>{speakerMuted?"Unmute speaker":"Mute speaker"}</button></div>
  </div>}
  <div style={{marginTop:24,borderTop:"1px solid #e8e3de",paddingTop:18}}>
   <div className="admin-section-heading"><p className="eyebrow">COMPLETE RECORD</p><h2>Call history</h2><p>{history.length} recorded calls across your incoming and outgoing voice and video calls.</p></div>
   <div style={{display:"flex",gap:10,flexWrap:"wrap",margin:"12px 0"}}>
    <input aria-label="Search call history" value={historySearch} onChange={e=>setHistorySearch(e.target.value)} placeholder="Search team member or status…" style={{flex:"1 1 220px",minWidth:0,padding:11,border:"1px solid #ddd",borderRadius:8}}/>
    <select aria-label="Filter call type" value={historyType} onChange={e=>setHistoryType(e.target.value as "all"|"voice"|"video")} style={{padding:11,border:"1px solid #ddd",borderRadius:8,background:"white"}}><option value="all">All call types</option><option value="voice">Voice calls</option><option value="video">Video calls</option></select>
    <select aria-label="Filter call direction" value={historyDirection} onChange={e=>setHistoryDirection(e.target.value as "all"|"incoming"|"outgoing")} style={{padding:11,border:"1px solid #ddd",borderRadius:8,background:"white"}}><option value="all">Incoming &amp; outgoing</option><option value="incoming">Incoming</option><option value="outgoing">Outgoing</option></select>
   </div>
   <div style={{display:"grid",gap:0}}>
    {filteredHistory.length?filteredHistory.map(call=><article key={call.id} style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:8,padding:"12px 0",borderBottom:"1px solid #eee"}}>
     <div><strong>{call.caller_id===uid?"Outgoing":"Incoming"} {call.call_type==="video"?"video call":"voice call"}</strong><p style={{margin:"4px 0"}}>{personName(call.caller_id===uid?call.callee_id:call.caller_id)} · {call.status}</p><small>{new Date(call.created_at).toLocaleString("en-NZ")} · Duration: {callDuration(call)}</small></div>
     <small style={{textAlign:"right"}}>{call.status==="missed"?"Missed":call.status==="declined"?"Declined":call.status==="ringing"?"Unanswered":call.status==="ended"?"Ended":"Accepted"}</small>
    </article>):<p>{history.length?"No calls match those filters.":"No calls have been recorded yet."}</p>}
   </div>
  </div>
 </section>;
}
