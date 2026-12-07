"use client";
import {useEffect,useState} from "react";
import {supabase,supabaseConfigError} from "@/lib/supabase";

const primaryLinks=[
 {label:"Overview",href:"/fate-and-found/admin/",icon:"⌂"},
 {label:"Orders",href:"/fate-and-found/admin/orders/",icon:"▤"},
 {label:"Products",href:"/fate-and-found/admin/products/",icon:"◇"},
 {label:"Customers",href:"/fate-and-found/admin/customers/",icon:"♙"},
 {label:"Khatter",href:"/fate-and-found/admin/team/?tab=messages",icon:"▰"}
];
const operationsLinks=[
 {label:"Sellers & swaps",href:"/fate-and-found/admin/sellers-swaps/",note:"Seller accounts and clothing swaps"},
 {label:"Shipping & dispatch",href:"/fate-and-found/admin/shipping/",note:"Prepare and track deliveries"},
 {label:"Reviews",href:"/fate-and-found/admin/reviews/",note:"Customer feedback"},
 {label:"Enquiries",href:"/fate-and-found/admin/enquiries/",note:"Customer messages and follow-up"},
 {label:"Customer newsletter",href:"/fate-and-found/admin/newsletter/",note:"Subscribers and new-arrival emails"},
 {label:"Notifications",href:"/fate-and-found/admin/notifications/",note:"Alerts and daily updates"}
];
const moreLinks=[
 {label:"Sales analytics",href:"/fate-and-found/admin/analytics/",note:"Performance and reporting"},
 {label:"Clothing intake",href:"/fate-and-found/admin/intake/",note:"Incoming stock and preparation"},
 {label:"Returns & refunds",href:"/fate-and-found/admin/returns/",note:"Customer care"},
 {label:"Style Archive",href:"/fate-and-found/admin/style-archive/",note:"Campaigns and editorial"},
 {label:"Shopping guides",href:"/fate-and-found/admin/guides/",note:"Size and condition guides"},
 {label:"Homepage & theme",href:"/fate-and-found/admin/experience/",note:"Website appearance and music"},
 {label:"Team & Access",href:"/fate-and-found/admin/team/",note:"Manage owners and employee logins"},
 {label:"EmailJS",href:"https://dashboard.emailjs.com/admin",note:"Manage enquiry email templates",external:true}
];

export default function AdminDashboard(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[signedIn,setSignedIn]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[showPassword,setShowPassword]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [pinPassed,setPinPassed]=useState(false),[pinCode,setPinCode]=useState(""),[pinBusy,setPinBusy]=useState(false);
 const [stats,setStats]=useState({products:0,available:0,orders:0,active:0});
 const [sidebarCollapsed,setSidebarCollapsed]=useState(false);
 const [operationsOpen,setOperationsOpen]=useState(false);
 const [moreOpen,setMoreOpen]=useState(false);
 const [greeting,setGreeting]=useState("Good morning");
 const [activePeople,setActivePeople]=useState<{user_id:string;email:string;display_name:string;avatar_url:string|null;avatar_shape:string;last_seen_at:string}[]>([]);
 useEffect(()=>{const updateGreeting=()=>{const hour=Number(new Intl.DateTimeFormat("en-NZ",{timeZone:"Pacific/Auckland",hour:"2-digit",hourCycle:"h23"}).format(new Date()));setGreeting(hour>=5&&hour<12?"Good morning":hour>=12&&hour<18?"Good afternoon":"Good evening");};updateGreeting();const timer=window.setInterval(updateGreeting,60000);return()=>window.clearInterval(timer);},[]);
 useEffect(()=>{try{setPinPassed(sessionStorage.getItem("ff-admin-pin-verified")==="true");}catch{}},[]);
 useEffect(()=>{try{setSidebarCollapsed(localStorage.getItem("ff-admin-sidebar-collapsed")==="true");setOperationsOpen(localStorage.getItem("ff-admin-operations-open")==="true");setMoreOpen(localStorage.getItem("ff-admin-more-open")==="true");}catch{}},[]);
 function toggleSidebar(){setSidebarCollapsed(value=>{const next=!value;try{localStorage.setItem("ff-admin-sidebar-collapsed",String(next));}catch{}return next;});}
 function toggleOperations(open:boolean){setOperationsOpen(open);try{localStorage.setItem("ff-admin-operations-open",String(open));}catch{}}
 function toggleMore(open:boolean){setMoreOpen(open);try{localStorage.setItem("ff-admin-more-open",String(open));}catch{}}
 async function loadStats(){if(!supabase)return;const [p,o]=await Promise.all([supabase.from("products").select("id,stock_status",{count:"exact"}),supabase.from("orders").select("id,order_status",{count:"exact"})]);if(p.error)throw p.error;if(o.error)throw o.error;setStats({products:p.count||0,available:(p.data||[]).filter(x=>x.stock_status==="available").length,orders:o.count||0,active:(o.data||[]).filter(x=>!["completed","cancelled"].includes(x.order_status)).length});}
 async function loadActivePeople(){const client=supabase;if(!client)return;const cutoff=Date.now()-120000;const [{data:logins,error},{data:members},{data:profiles}] = await Promise.all([client.from("admin_login_history").select("user_id,email,last_seen_at").not("last_seen_at","is",null).order("last_seen_at",{ascending:false}).limit(50),client.from("team_members").select("email,display_name,auth_user_id"),client.from("team_member_profiles").select("user_id,display_name,avatar_path,avatar_shape")]);if(error)return;const names=new Map((members||[]).map(m=>[m.auth_user_id,{name:m.display_name,email:m.email}]));const profileMap=new Map((profiles||[]).map(p=>[p.user_id,p]));const latest=new Map<string,any>();for(const row of logins||[]){if(row.last_seen_at&&new Date(row.last_seen_at).getTime()>cutoff&&!latest.has(row.user_id))latest.set(row.user_id,row);}const people=await Promise.all(Array.from(latest.values()).map(async row=>{const profile=profileMap.get(row.user_id);let avatar_url:string|null=null;if(profile?.avatar_path){const signed=await client.storage.from("team-avatars").createSignedUrl(profile.avatar_path,3600);avatar_url=signed.data?.signedUrl||null;}return {user_id:row.user_id,email:row.email,display_name:profile?.display_name||names.get(row.user_id)?.name||row.email,avatar_url,avatar_shape:profile?.avatar_shape||"circle",last_seen_at:row.last_seen_at};}));setActivePeople(people); }
 async function checkAdmin(){if(!supabase)return false;const {data,error}=await supabase.rpc("is_fate_found_admin");if(error)throw error;setAllowed(data===true);if(data===true){await loadStats();await loadActivePeople();}else setMessage("This account is signed in but is not authorised to manage Fate & Found.");return data===true;}
 useEffect(()=>{let live=true;(async()=>{if(!supabase){setMessage(supabaseConfigError||"Supabase is not configured.");setReady(true);return;}try{const {data}=await supabase.auth.getSession();if(data.session){setSignedIn(true);await checkAdmin();}}catch(e){setMessage(e instanceof Error?e.message:"Could not load dashboard.");}finally{if(live)setReady(true);}})();return()=>{live=false;};},[]);
 useEffect(()=>{const client=supabase;if(!client||!signedIn||!allowed)return;let stopped=false;let interval:number|undefined;const heartbeat=async()=>{const {data}=await client.auth.getUser();if(!data.user||stopped)return;const {data:latest}=await client.from("admin_login_history").select("id").eq("user_id",data.user.id).order("logged_in_at",{ascending:false}).limit(1).maybeSingle();if(latest)await client.from("admin_login_history").update({last_seen_at:new Date().toISOString()}).eq("id",latest.id).eq("user_id",data.user.id);if(!stopped)await loadActivePeople();};void heartbeat();interval=window.setInterval(()=>void heartbeat(),30000);return()=>{stopped=true;if(interval)window.clearInterval(interval);};},[signedIn,allowed]);
 async function verifyDashboardPin(event:React.FormEvent<HTMLFormElement>){event.preventDefault();if(!supabase)return;setPinBusy(true);setMessage("");try{const {data,error}=await supabase.functions.invoke("dashboard-pin-verify",{body:{pin:pinCode}});if(error)throw error;if(data?.success!==true)throw new Error(data?.error||"The PIN could not be verified.");try{sessionStorage.setItem("ff-admin-pin-verified","true");}catch{}setPinPassed(true);setPinCode("");setMessage("");}catch(e){setMessage(e instanceof Error?e.message:"The PIN could not be verified.");setPinCode("");}finally{setPinBusy(false);}}
 async function signIn(event:React.FormEvent<HTMLFormElement>){event.preventDefault();if(!supabase)return;setBusy(true);setMessage("");try{const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;setSignedIn(true);setPassword("");const isAdmin=await checkAdmin();if(isAdmin){const {data:userData}=await supabase.auth.getUser();if(userData.user){const {error:loginError}=await supabase.from("admin_login_history").insert({user_id:userData.user.id,email:userData.user.email||email,last_seen_at:new Date().toISOString()});if(loginError)setMessage("Login succeeded, but the login history table needs its Supabase setup completed.");else await loadActivePeople();}}}catch(e){setMessage(e instanceof Error?e.message:"Could not sign in.");}finally{setBusy(false);}}
 async function signOut(){if(supabase){const {data}=await supabase.auth.getUser();if(data.user){const {data:latest}=await supabase.from("admin_login_history").select("id").eq("user_id",data.user.id).order("logged_in_at",{ascending:false}).limit(1).maybeSingle();if(latest)await supabase.from("admin_login_history").update({last_seen_at:null}).eq("id",latest.id).eq("user_id",data.user.id);}await supabase.auth.signOut();}setAllowed(false);setSignedIn(false);setMessage("You have signed out.");}
 if(!ready)return <main className="admin-page"><p>Loading dashboard…</p></main>;
 if(!supabase)return <main className="admin-page"><section className="admin-login"><h1>Admin setup</h1><p>{message}</p></section></main>;
 if(!signedIn||!allowed)return <main className="admin-page"><div className="admin-top"><a href="/fate-and-found/">← Back to shop</a><span>FATE &amp; FOUND · ADMIN</span></div><section className="admin-login"><p className="eyebrow">PRIVATE STORE MANAGEMENT</p><h1>Fate &amp; Found <em>admin.</em></h1>{!pinPassed?<><p>Enter the four-digit dashboard PIN to continue.</p><form onSubmit={verifyDashboardPin}><label>Dashboard PIN<input type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" required value={pinCode} onChange={e=>setPinCode(e.target.value.replace(/\D/g,"").slice(0,4))} aria-label="Four-digit dashboard PIN"/></label><button className="button dark-button" disabled={pinBusy||pinCode.length!==4}>{pinBusy?"Checking…":"Continue"}</button></form></>:<><p>Sign in to manage your store.</p>{!signedIn?<form onSubmit={signIn}><label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<div className="admin-password-field"><input type={showPassword?"text":"password"} required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/><button type="button" className="admin-password-toggle" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword?"Hide password":"Show password"} aria-pressed={showPassword}>{showPassword?"Hide":"Show"}</button></div></label><button className="button dark-button" disabled={busy}>{busy?"Signing in…":"Sign in"}</button></form>:<button className="button outline-button" onClick={signOut}>Sign out</button>}</>}{message&&<p className="admin-message" role="status">{message}</p>}</section></main>;
 return <main className={`admin-page admin-dashboard-page admin-dashboard-wide ${sidebarCollapsed?"admin-sidebar-collapsed":""}`}>
  <aside className="admin-sidebar">
   <details className="admin-sidebar-account"><summary className="admin-sidebar-brand"><span className="admin-sidebar-monogram">F&amp;F</span><span className="admin-sidebar-brand-copy"><strong>Fate &amp; Found</strong><small>PRIVATE ADMINISTRATION</small></span><span className="admin-sidebar-chevron">⌄</span></summary><nav aria-label="Private administration account"><a href="/fate-and-found/admin/account/">My account &amp; profile</a><a href="/fate-and-found/admin/account/#password">Password &amp; security</a></nav></details>
   <div className="admin-sidebar-caption">WORKSPACE</div>
   <nav className="admin-sidebar-nav" aria-label="Main administration">
    {primaryLinks.map(link=><a key={link.label} href={link.href} className={link.label==="Overview"?"is-current":""} title={sidebarCollapsed?link.label:undefined}><span className="admin-sidebar-icon" aria-hidden="true">{link.icon}</span><span className="admin-sidebar-label">{link.label}</span></a>)}
   </nav>
   <div className="admin-sidebar-divider"/>
   <details className="admin-sidebar-more admin-sidebar-operations" open={operationsOpen} onToggle={event=>toggleOperations(event.currentTarget.open)}>
    <summary><span className="admin-sidebar-icon" aria-hidden="true">✳</span><span className="admin-sidebar-label">Store operations</span><span className="admin-sidebar-chevron">⌄</span></summary>
    <nav aria-label="Store operations">{operationsLinks.map(link=><a key={link.label} href={link.href}><span className="admin-sidebar-label">{link.label}</span><small>{link.note}</small></a>)}</nav>
   </details>
   <details className="admin-sidebar-more" open={moreOpen} onToggle={event=>toggleMore(event.currentTarget.open)}>
    <summary><span className="admin-sidebar-icon" aria-hidden="true">＋</span><span className="admin-sidebar-label">More management</span><span className="admin-sidebar-chevron">⌄</span></summary>
    <nav aria-label="More management">{moreLinks.map(link=><a key={link.label} href={link.href} {...("external" in link && link.external?{target:"_blank",rel:"noopener noreferrer"}:{})}><span className="admin-sidebar-label">{link.label}</span><small>{link.note}</small></a>)}</nav>
   </details>
   <div className="admin-sidebar-bottom"><a href="/fate-and-found/admin/login-history/"><span className="admin-sidebar-icon">◷</span><span className="admin-sidebar-label">Login history</span></a><a href="/fate-and-found/" title={sidebarCollapsed?"View storefront":undefined}><span className="admin-sidebar-icon">↗</span><span className="admin-sidebar-label">View storefront</span></a><button type="button" onClick={toggleSidebar}><span className="admin-sidebar-icon">{sidebarCollapsed?"»":"«"}</span><span className="admin-sidebar-label">Collapse sidebar</span></button></div>
  </aside>
  <section className="admin-dashboard-main">
   <header className="admin-dashboard-top"><div><span className="admin-top-kicker">FATE &amp; FOUND</span><span className="admin-top-divider">/</span><span>OVERVIEW</span></div><button className="text-button" onClick={signOut}>Sign out</button></header>
   <div className="admin-dashboard-content">
    <section className="admin-active-now"><div className="admin-active-heading"><p className="eyebrow">TEAM PRESENCE</p><h2>Active now</h2></div><div className="admin-active-people">{activePeople.length?activePeople.map(person=><article key={person.user_id}><span className="admin-avatar"><span className={`admin-avatar-mask admin-avatar-${person.avatar_shape}`}>{person.avatar_url?<img src={person.avatar_url} alt={`${person.display_name} profile`}/>:person.display_name.split(/\s+/).map((v:string)=>v[0]).slice(0,2).join("").toUpperCase()}</span><i aria-label="Online"/></span><strong>{person.display_name}</strong></article>):<p>No team members are currently active.</p>}</div></section>
    <section className="admin-welcome"><div><p className="eyebrow">YOUR STORE AT A GLANCE</p><h1>{greeting}.<br/><em>Here’s your overview.</em></h1><p>Everything you need to run Fate &amp; Found, organised in one workspace.</p></div><div className="admin-welcome-mark">F&amp;F</div></section>
    {message&&<p className="admin-message" role="status">{message}</p>}
    <section className="admin-stat-grid"><article><span>PRODUCTS LISTED</span><strong>{stats.products}</strong><small>{stats.available} currently available</small></article><article><span>TOTAL ORDERS</span><strong>{stats.orders}</strong><small>{stats.active} active orders</small></article><article><span>ORDERS IN PROGRESS</span><strong>{stats.active}</strong><small>Not yet completed or cancelled</small></article></section>
    <section className="admin-dashboard-shortcuts"><div className="admin-section-heading"><p className="eyebrow">QUICK ACCESS</p><h2>Your everyday tools</h2></div><div className="admin-shortcut-grid"><a href="/fate-and-found/admin/orders/"><span>01 / SALES</span><strong>View orders <b>↗</b></strong><small>Check new purchases and fulfilment.</small></a><a href="/fate-and-found/admin/products/"><span>02 / CATALOGUE</span><strong>Manage products <b>↗</b></strong><small>Add pieces and update availability.</small></a><a href="/fate-and-found/admin/notifications/"><span>03 / STORE ACTIVITY</span><strong>Notifications <b>↗</b></strong><small>See alerts and daily updates.</small></a><a href="/fate-and-found/admin/shipping/"><span>04 / DISPATCH</span><strong>Shipping desk <b>↗</b></strong><small>Keep deliveries moving.</small></a></div></section>
    <footer className="admin-dashboard-foot">FATE &amp; FOUND · PRIVATE ADMINISTRATION</footer>
   </div>
  </section>
 </main>;
}
