"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";

type ToolLink={label:string;description:string;href:string;tag?:string};
type Sector={title:string;eyebrow:string;description:string;tools:ToolLink[]};
const sectors:Record<string,Sector>={
 "website-management":{title:"Website Management",eyebrow:"ONLINE STORE",description:"Everything used to manage the Fate & Found website and online customer experience.",tools:[
  {label:"Products & Inventory",description:"Add clothing, edit product details, photos, prices and availability.",href:"/admin/products/"},
  {label:"Online Orders",description:"Review customer purchases and update order fulfilment.",href:"/admin/orders/"},
  {label:"Customers",description:"View customer information and account records.",href:"/admin/customers/"},
  {label:"Product Reviews",description:"Review and manage customer feedback.",href:"/admin/reviews/"},
  {label:"Shopping Guides",description:"Manage size and clothing-condition guides.",href:"/admin/guides/"},
  {label:"Homepage & Theme",description:"Manage homepage appearance, themes and music.",href:"/admin/experience/"},
  {label:"Customer Newsletter",description:"Manage subscribers and new-arrival emails.",href:"/admin/newsletter/"},
  {label:"Style Archive",description:"Manage campaigns and editorial content.",href:"/admin/style-archive/"},
  {label:"Website Enquiries",description:"Review customer messages submitted through the website.",href:"/admin/enquiries/"},
  {label:"EmailJS",description:"Manage the email templates used by the website.",href:"https://dashboard.emailjs.com/admin",tag:"External"}
 ]},
 "in-store-management":{title:"In-store Management",eyebrow:"PHYSICAL STORE",description:"Tools for the physical side of the business, including stock preparation and in-person operations.",tools:[
  {label:"Clothing Intake",description:"Record incoming clothing and prepare pieces for sale.",href:"/admin/intake/"},
  {label:"Product & Stock Records",description:"View and update the central clothing inventory.",href:"/admin/products/"},
  {label:"Customer Returns",description:"Manage returns and customer order adjustments.",href:"/admin/returns/"},
  
  {label:"Sellers & Swap Stock",description:"Manage seller accounts and clothing submitted for swaps.",href:"/admin/sellers-swaps/"},
  {label:"Customers",description:"Access customer details and purchase records.",href:"/admin/customers/"}
 ]},
 "finance-tax":{title:"Finance & Tax",eyebrow:"BUSINESS MONEY",description:"A central place for business income, expenses, receipts and financial record-keeping.",tools:[
  {label:"Finance Overview",description:"Review recorded income and business expenses.",href:"/admin/finance/"},
  {label:"Business Expenses & Receipts",description:"Record costs, attach receipts and review expense history.",href:"/admin/finance/"},
  {label:"Income & Paid Orders",description:"Review paid online orders and recorded sales.",href:"/admin/finance/"},
  {label:"Sales & Financial Reports",description:"Review sales trends and business performance.",href:"/admin/analytics/"},
  {label:"GST & Tax Records",description:"GST amounts are recorded with expenses; dedicated tax reports can be added to this area.",href:"/admin/finance/",tag:"Finance records"}
 ]},
 "shipping-fulfilment":{title:"Shipping & Fulfilment",eyebrow:"POSTAGE & DISPATCH",description:"Manage the steps between an order being placed and reaching the customer.",tools:[
  {label:"Shipping Desk",description:"Open shipping and dispatch management.",href:"/admin/shipping/"},
  {label:"Orders to Fulfil",description:"Review orders and their fulfilment status.",href:"/admin/orders/"},
  {label:"Shipping Settings & Rates",description:"Access the current shipping configuration.",href:"/admin/shipping/"}
 ]},
 "sellers-swaps-hub":{title:"Sellers & Swaps",eyebrow:"SELLER PROGRAMME",description:"Manage seller relationships, swap activity and the clothing exchange programme.",tools:[
  {label:"Seller & Swap Management",description:"Review seller accounts and manage swap requests.",href:"/admin/sellers-swaps/"},
  {label:"Clothing Intake",description:"Record clothing received from sellers.",href:"/admin/intake/"},
  {label:"Swap Token System",description:"Token claiming and balance management still need to be implemented; use this area for current seller and swap records.",href:"/admin/sellers-swaps/",tag:"In progress"}
 ]},
 "documents":{title:"Documents & Workspace",eyebrow:"BUSINESS PRODUCTIVITY",description:"Create, organise and collaborate on company documents.",tools:[{label:"Open Workspace",description:"Create and edit business documents, plans, reports and procedures.",href:"/admin/documents/"}]},
 "marketing-hub":{title:"Marketing",eyebrow:"CUSTOMER ENGAGEMENT",description:"Manage customer communications, newsletters and promotional content.",tools:[
  {label:"Customer Newsletter",description:"Manage subscribers and new-arrival email campaigns.",href:"/admin/newsletter/"},
  {label:"Notifications",description:"Review and manage admin notifications.",href:"/admin/notifications/"},
  {label:"Style Archive",description:"Manage campaigns and editorial content.",href:"/admin/style-archive/"}
 ]},
 "reports-hub":{title:"Reports & Analytics",eyebrow:"BUSINESS PERFORMANCE",description:"Review sales activity and the information available to help monitor the business.",tools:[
  {label:"Sales Analytics",description:"Review sales, revenue and performance reports.",href:"/admin/analytics/"},
  {label:"Finance Records",description:"Review recorded income, expenses and receipts.",href:"/admin/finance/"},
  {label:"Orders",description:"Review order volume and fulfilment activity.",href:"/admin/orders/"},
  {label:"Inventory",description:"Review product records and stock availability.",href:"/admin/products/"}
 ]},
 "team-hub":{title:"Team & Administration",eyebrow:"PEOPLE & ACCESS",description:"Manage staff access, account settings and administration tools.",tools:[
  {label:"Team & Access",description:"Manage team members, roles and admin access.",href:"/admin/team/"},
  {label:"My Account & Profile",description:"Manage your admin account and profile.",href:"/admin/account/"},
  {label:"Login History",description:"Review admin login activity.",href:"/admin/login-history/"},
  {label:"Storage & Persistence Audit",description:"Run safe database and private storage read/write/update/delete checks.",href:"/admin/persistence-audit/"},
  {label:"Notifications",description:"Review admin alerts and updates.",href:"/admin/notifications/"},
  {label:"Khatter Messages",description:"Open internal team messages.",href:"/admin/team/?tab=messages"}
 ]},
 "support-hub":{title:"Enquiries & Support",eyebrow:"CUSTOMER SUPPORT",description:"A dedicated place to review customer questions and follow up on outstanding enquiries.",tools:[
  {label:"Customer Enquiries",description:"View and respond to incoming website enquiries.",href:"/admin/enquiries/"},
  {label:"Enquiry Archive",description:"Review enquiries that have been resolved and archived.",href:"/admin/enquiries/archive/"},
  {label:"Customer Records",description:"Find customer details when following up.",href:"/admin/customers/"}
 ]}
};
const nav=[["Quick Access","/admin/","⌂"],["Website Management","/admin/website-management/","◎"],["In-store Management","/admin/in-store-management/","▣"],["Finance & Tax","/admin/finance-tax/","＄"],["Shipping & Fulfilment","/admin/shipping-fulfilment/","↗"],["Sellers & Swaps","/admin/sellers-swaps-hub/","⇄"],["Marketing","/admin/marketing-hub/","✳"],["Documents & Workspace","/admin/documents/","▤"],["Reports & Analytics","/admin/reports-hub/","▥"],["Team & Administration","/admin/team-hub/","♙"],["Enquiries & Support","/admin/support-hub/","✉"]];
export default function SectorLanding({sector}:{sector:string}){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[message,setMessage]=useState("");
 const data=sectors[sector];
 useEffect(()=>{let active=true;(async()=>{try{if(!supabase){setMessage("The admin connection is unavailable.");return;}const {data:session}=await supabase.auth.getSession();if(session.session){const {data:ok,error}=await supabase.rpc("is_fate_found_admin");if(error)throw error;if(ok===true)setAllowed(true);}}catch(error){setMessage(error instanceof Error?error.message:"Could not verify admin access.");}finally{if(active)setReady(true);}})();return()=>{active=false;};},[]);
 if(!data)return <main className="admin-sector-page"><p>Section not found.</p><a href="/admin/">Return to Quick Access</a></main>;
 if(!ready)return <main className="admin-sector-page"><p>Loading section…</p></main>;
 if(!allowed)return <main className="admin-sector-page"><section className="admin-sector-login"><h1>{data.title}</h1><p>{message||"Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/admin/">Go to admin dashboard</a></section></main>;
 return <main className="admin-sector-page">
  <aside className="admin-sector-sidebar"><a className="admin-sector-brand" href="/admin/"><span>F&amp;F</span><strong>Fate &amp; Found</strong></a><p className="admin-sector-sidebar-label">WORKSPACE</p><nav aria-label="Dashboard sectors">{nav.map(([label,href,icon])=><a key={href} href={href} className={href.endsWith("/"+sector+"/")?"active":""}><span>{icon}</span>{label}</a>)}</nav><a className="admin-sector-back" href="/">View storefront ↗</a></aside>
  <section className="admin-sector-main"><header className="admin-sector-top"><span>FATE &amp; FOUND / ADMINISTRATION</span><a href="/admin/">Quick Access</a></header><div className="admin-sector-content"><a className="admin-sector-breadcrumb" href="/admin/">← Back to Quick Access</a><p className="eyebrow">{data.eyebrow}</p><h1>{data.title}</h1><p className="admin-sector-description">{data.description}</p><div className="admin-sector-grid">{data.tools.map((tool,index)=><a className="admin-sector-card" href={tool.href} key={tool.label} target={tool.href.startsWith("https://")?"_blank":undefined} rel={tool.href.startsWith("https://")?"noopener noreferrer":undefined}><span className="admin-sector-card-index">{String(index+1).padStart(2,"0")} {tool.tag?"/ "+tool.tag.toUpperCase():"/ MANAGEMENT"}</span><strong>{tool.label}<b>↗</b></strong><small>{tool.description}</small></a>)}</div><footer className="admin-dashboard-foot">FATE &amp; FOUND · PRIVATE ADMINISTRATION</footer></div></section>
 </main>;
}
