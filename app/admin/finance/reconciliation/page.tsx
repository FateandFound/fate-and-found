"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {supabase} from "@/lib/supabase";

type Order={id:string;order_number:string;total:number;created_at:string;payment_status:string};
type InStorePayment={id:string;amount:number;description:string;created_at:string;payment_status:string;reference:string|null};
type Expense={id:string;expense_date:string;supplier:string;category:string;description:string;amount:number;gst_amount:number|null};
type Income={id:string;income_date:string;source:string;category:string;description:string;amount:number;gst_amount:number|null};
type Payout={id:string;payout_date:string;stripe_payout_id:string;gross_amount:number;fees_amount:number;net_amount:number;bank_reference:string|null;reconciliation_status:string;notes:string|null};
type Refund={id:string;stripe_refund_id:string;refund_date:string;order_id:string|null;order_number:string|null;amount:number;reason:string|null;status:string;source:string;notes:string|null};
type Document={id:string;document_date:string;document_type:string;title:string;supplier:string|null;reference:string|null;amount:number|null;gst_amount:number|null};
type Settings={financial_year_start_month:number};
const money=(n:number)=>new Intl.NumberFormat("en-NZ",{style:"currency",currency:"NZD"}).format(Number(n||0));
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Pacific/Auckland",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const cell=(v:unknown)=>'"'+String(v??"").replace(/"/g,'""')+'"';
function csvDownload(name:string,rows:Record<string,unknown>[]){if(!rows.length)return;const keys=Object.keys(rows[0]);const body=[keys.map(cell).join(","),...rows.map(r=>keys.map(k=>cell(r[k])).join(","))].join("\r\n");const url=URL.createObjectURL(new Blob(["\uFEFF"+body],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
function parseCsv(text:string):string[][]{
 const rows:string[][]=[];let row:string[]=[];let field="";let quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'&&text[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}else if(ch==='"')quoted=true;else if(ch===","){row.push(field);field="";}else if(ch==="\n"){row.push(field.replace(/\r$/,""));if(row.some(v=>v.trim()))rows.push(row);row=[];field="";}else field+=ch;}
 row.push(field.replace(/\r$/,""));if(row.some(v=>v.trim()))rows.push(row);if(quoted)throw new Error("The CSV contains an unclosed quoted field.");return rows;
}
function parseMoney(v:string){const n=Number(v.trim());if(!Number.isFinite(n)||n<=0)throw new Error("Every imported amount must be a positive NZD amount.");return Math.round(n*100)/100;}
function validDate(v:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v+"T00:00:00Z")))throw new Error("Dates must use YYYY-MM-DD.");return v;}
function template(name:string,headers:string[]){csvDownload(name,[Object.fromEntries(headers.map(h=>[h,h]))]);}
export default function FinanceReconciliation(){
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [orders,setOrders]=useState<Order[]>([]),[inStorePayments,setInStorePayments]=useState<InStorePayment[]>([]),[expenses,setExpenses]=useState<Expense[]>([]),[income,setIncome]=useState<Income[]>([]),[payouts,setPayouts]=useState<Payout[]>([]),[refunds,setRefunds]=useState<Refund[]>([]),[documents,setDocuments]=useState<Document[]>([]);
 const [fyMonth,setFyMonth]=useState(4),[start,setStart]=useState(""),[end,setEnd]=useState(today());
 const load=useCallback(async()=>{
  if(!supabase)return;
  const [o,ip,e,i,p,r,d,s]=await Promise.all([
   supabase.from("orders").select("id,order_number,total,created_at,payment_status").in("payment_status",["paid","refunded"]).order("created_at",{ascending:false}).limit(5000),
   supabase.from("finance_in_store_payments").select("id,amount,description,created_at,payment_status,reference").eq("payment_status","paid").order("created_at",{ascending:false}).limit(5000),
   supabase.from("finance_expenses").select("id,expense_date,supplier,category,description,amount,gst_amount").order("expense_date",{ascending:false}).limit(5000),
   supabase.from("finance_income").select("id,income_date,source,category,description,amount,gst_amount").order("income_date",{ascending:false}).limit(5000),
   supabase.from("finance_stripe_payouts").select("*").order("payout_date",{ascending:false}).limit(5000),
   supabase.from("finance_refund_adjustments").select("*").order("refund_date",{ascending:false}).limit(5000),
   supabase.from("finance_documents").select("id,document_date,document_type,title,supplier,reference,amount,gst_amount").order("document_date",{ascending:false}).limit(5000),
   supabase.from("finance_settings").select("financial_year_start_month").eq("id",1).maybeSingle()
  ]);
  const errors=[o.error,ip.error,e.error,i.error,p.error,r.error,d.error,s.error].filter(Boolean);
  if(errors.length)throw new Error(errors.map(x=>x?.message).join(" · "));
  setOrders((o.data||[]) as Order[]);setInStorePayments((ip.data||[]) as InStorePayment[]);setExpenses((e.data||[]) as Expense[]);setIncome((i.data||[]) as Income[]);setPayouts((p.data||[]) as Payout[]);setRefunds((r.data||[]) as Refund[]);setDocuments((d.data||[]) as Document[]);
  const month=Number(s.data?.financial_year_start_month||4);setFyMonth(month);
  const now=new Date();let y=now.getFullYear();if(now.getMonth()+1<month)y--;const fyStart=y+"-"+String(month).padStart(2,"0")+"-01";setStart(current=>current||fyStart);
 },[]);
 useEffect(()=>{(async()=>{if(!supabase){setReady(true);return;}const {data}=await supabase.auth.getSession();if(data.session){const {data:ok,error}=await supabase.rpc("is_fate_found_admin");if(error)setMessage(error.message);if(ok===true){setAllowed(true);try{await load();}catch(e){setMessage(e instanceof Error?e.message:"Could not load finance records.");}}}setReady(true);})();},[load]);
 const inRange=(d:string)=>d>=start&&d<=end;
 const periodOrders=orders.filter(x=>inRange(x.created_at.slice(0,10)));
 const periodInStore=inStorePayments.filter(x=>inRange(x.created_at.slice(0,10)));
 const periodExpenses=expenses.filter(x=>inRange(x.expense_date));
 const periodIncome=income.filter(x=>inRange(x.income_date));
 const periodRefunds=refunds.filter(x=>x.status==="succeeded"&&inRange(x.refund_date));
 const onlineGross=periodOrders.reduce((s,x)=>s+Number(x.total),0);
 const inStoreGross=periodInStore.reduce((s,x)=>s+Number(x.amount),0);
 const refundTotal=periodRefunds.reduce((s,x)=>s+Number(x.amount),0);
 const manualTotal=periodIncome.reduce((s,x)=>s+Number(x.amount),0);
 const expenseTotal=periodExpenses.reduce((s,x)=>s+Number(x.amount),0);
 const netSales=onlineGross+inStoreGross+manualTotal-refundTotal;
 const filteredPayouts=payouts.filter(x=>inRange(x.payout_date));
 const reportRows=useMemo(()=>[
  ...periodOrders.map(x=>({date:x.created_at.slice(0,10),record_type:"Website order",reference:x.order_number,description:"Paid website order",income:Number(x.total),expense:0,gst_amount:"Not separately recorded"})),
  ...periodInStore.map(x=>({date:x.created_at.slice(0,10),record_type:"In-store QR payment",reference:x.reference||x.id,description:x.description,income:Number(x.amount),expense:0,gst_amount:"Not separately recorded"})),
  ...periodIncome.map(x=>({date:x.income_date,record_type:"Manual income",reference:x.id,description:x.description,income:Number(x.amount),expense:0,gst_amount:x.gst_amount??"Not entered"})),
  ...periodRefunds.map(x=>({date:x.refund_date,record_type:"Refund adjustment",reference:x.stripe_refund_id,description:x.reason||"Stripe refund",income:0,expense:Number(x.amount),gst_amount:"Check GST treatment"})),
  ...periodExpenses.map(x=>({date:x.expense_date,record_type:"Business expense",reference:x.id,description:x.description,income:0,expense:Number(x.amount),gst_amount:x.gst_amount??"Not entered"})),
  ...filteredPayouts.map(x=>({date:x.payout_date,record_type:"Stripe payout settlement",reference:x.stripe_payout_id,description:"Gross "+money(Number(x.gross_amount))+"; fees "+money(Number(x.fees_amount))+"; net "+money(Number(x.net_amount))+"; bank status "+x.reconciliation_status,income:0,expense:0,gst_amount:"Not a separate sale"})),
  ...documents.filter(x=>inRange(x.document_date)).map(x=>({date:x.document_date,record_type:"Supporting document",reference:x.reference||x.id,description:x.title+(x.supplier?" · "+x.supplier:"")+" · "+x.document_type,income:0,expense:0,gst_amount:x.gst_amount??"Not entered"}))
 ].sort((a,b)=>a.date.localeCompare(b.date)),[periodOrders,periodInStore,periodIncome,periodRefunds,periodExpenses,filteredPayouts,documents,start,end]);
 async function importPayouts(file:File){
  if(!supabase)return;setBusy(true);setMessage("");
  try{const rows=parseCsv(await file.text());const headers=rows.shift()?.map(x=>x.trim().toLowerCase())||[];const required=["payout_id","payout_date","gross_amount","fees_amount","net_amount","bank_reference","notes"];if(required.some(h=>!headers.includes(h)))throw new Error("Payout CSV headers do not match the Fate & Found template. Download the template first.");
   const records=rows.map(row=>{const v=Object.fromEntries(headers.map((h,i)=>[h,row[i]||""]));const gross=parseMoney(v.gross_amount),fees=Number(v.fees_amount||0),net=parseMoney(v.net_amount);if(!v.payout_id?.trim())throw new Error("Every payout needs a payout_id.");if(!Number.isFinite(fees)||fees<0||Math.round((gross-fees)*100)!==Math.round(net*100))throw new Error("A payout does not balance: gross minus fees must equal net.");return {stripe_payout_id:v.payout_id.trim(),payout_date:validDate(v.payout_date),gross_amount:gross,fees_amount:Math.round(fees*100)/100,net_amount:net,bank_reference:v.bank_reference||null,notes:v.notes||"Imported from Stripe CSV",reconciliation_status:"unmatched"};});
   if(!records.length)throw new Error("The CSV contains no payout rows.");const {data:user}=await supabase.auth.getUser();if(!user.user)throw new Error("Admin session expired.");const payload=records.map(x=>({...x,created_by:user.user!.id,updated_at:new Date().toISOString()}));const {error}=await supabase.from("finance_stripe_payouts").upsert(payload,{onConflict:"stripe_payout_id",ignoreDuplicates:true});if(error)throw error;setMessage("Payout import completed. Existing payout IDs were skipped to preserve their reconciliation status. Check the payout register and match new records against the bank.");await load();
  }catch(e){setMessage(e instanceof Error?e.message:"Payout import failed.");}finally{setBusy(false);}
 }
 async function importRefunds(file:File){
  if(!supabase)return;setBusy(true);setMessage("");
  try{const rows=parseCsv(await file.text());const headers=rows.shift()?.map(x=>x.trim().toLowerCase())||[];const required=["refund_id","refund_date","amount","order_number","reason","notes"];if(required.some(h=>!headers.includes(h)))throw new Error("Refund CSV headers do not match the Fate & Found template. Download the template first.");
   const orderMap=new Map(orders.map(x=>[x.order_number.toLowerCase(),x.id]));
   const records=rows.map(row=>{const v=Object.fromEntries(headers.map((h,i)=>[h,row[i]||""]));if(!v.refund_id?.trim())throw new Error("Every refund needs a refund_id.");const orderNumber=v.order_number.trim();return {stripe_refund_id:v.refund_id.trim(),refund_date:validDate(v.refund_date),amount:parseMoney(v.amount),order_number:orderNumber||null,order_id:orderMap.get(orderNumber.toLowerCase())||null,reason:v.reason||null,notes:v.notes||"Imported from Stripe refund CSV",currency:"NZD",source:"stripe_csv",status:"succeeded"};});
   if(!records.length)throw new Error("The CSV contains no refund rows.");const {data:user}=await supabase.auth.getUser();if(!user.user)throw new Error("Admin session expired.");const payload=records.map(x=>({...x,created_by:user.user!.id,updated_at:new Date().toISOString()}));const {error}=await supabase.from("finance_refund_adjustments").upsert(payload,{onConflict:"stripe_refund_id"});if(error)throw error;setMessage("Imported or updated "+records.length+" refund adjustments. Check order matches and GST treatment before relying on the report.");await load();
  }catch(e){setMessage(e instanceof Error?e.message:"Refund import failed.");}finally{setBusy(false);}
 }
 function exportAll(){csvDownload("fate-and-found-accountant-report-"+start+"-to-"+end+".csv",reportRows);}
 if(!ready)return <main className="admin-page"><p>Loading Finance &amp; Tax reconciliation…</p></main>;
 if(!allowed)return <main className="admin-page"><section className="admin-login"><h1>Finance reconciliation</h1><p>{message||"Sign in through the main admin dashboard first."}</p><a className="button dark-button" href="/fate-and-found/admin/">Go to admin dashboard</a></section></main>;
 return <main className="admin-page admin-orders-page">
  <div className="admin-top"><a href="/fate-and-found/admin/finance/">← Finance &amp; Tax</a><span>FATE &amp; FOUND · FINANCIAL CONTROL</span><button className="text-button" onClick={()=>void load()}>Refresh ↻</button></div>
  <div className="admin-page-intro"><p className="eyebrow">ACCOUNTANT PREPARATION</p><h1>Reconciliation <em>&amp; reports.</em></h1><p>Import Stripe settlement and refund CSVs, reconcile payout records and export a date-bounded bookkeeping report.</p></div>
  {message&&<p className="admin-message" role="status">{message}</p>}
  <section className="admin-editor"><div className="admin-heading"><div><p className="eyebrow">REPORT PERIOD</p><h2>Financial year reporting</h2></div></div><div className="admin-form"><div className="admin-form-row"><label>From<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>To<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label></div><p className="admin-hint">Financial year starts in month {fyMonth}. The date range can be changed for an accountant-requested period.</p><div className="admin-review-summary"><span>Website orders {money(onlineGross)}</span><span>In-store QR sales {money(inStoreGross)}</span><span>Manual income {money(manualTotal)}</span><span>Refunds {money(refundTotal)}</span><span>Expenses {money(expenseTotal)}</span><strong>Net operating result {money(netSales-expenseTotal)}</strong></div><button className="button dark-button" onClick={exportAll} disabled={!reportRows.length}>Export combined accountant CSV</button><div className="finance-row-actions"><button className="text-button" onClick={()=>csvDownload("fate-found-payouts.csv",filteredPayouts as unknown as Record<string,unknown>[])}>Export payouts</button><button className="text-button" onClick={()=>csvDownload("fate-found-refunds.csv",periodRefunds as unknown as Record<string,unknown>[])}>Export refunds</button><button className="text-button" onClick={()=>csvDownload("fate-found-expenses.csv",periodExpenses as unknown as Record<string,unknown>[])}>Export expenses</button><button className="text-button" onClick={()=>csvDownload("fate-found-income.csv",periodIncome as unknown as Record<string,unknown>[])}>Export income</button><button className="text-button" onClick={()=>csvDownload("fate-found-in-store-payments.csv",periodInStore as unknown as Record<string,unknown>[])}>Export in-store QR payments</button><button className="text-button" onClick={()=>csvDownload("fate-found-documents.csv",documents.filter(x=>inRange(x.document_date)) as unknown as Record<string,unknown>[])}>Export document register</button></div></div></section>
  <section className="admin-editor"><div className="admin-heading"><div><p className="eyebrow">STRIPE PAYOUT IMPORT</p><h2>Import payout CSV</h2></div></div><p className="admin-hint">Export payout data from Stripe, then arrange it using the template headers below. Import is idempotent by Stripe payout ID; existing matching records are skipped so their reconciliation status is preserved. Every imported payout starts as unmatched and must be checked against the bank statement.</p><button className="button outline-button" onClick={()=>template("fate-found-payout-import-template.csv",["payout_id","payout_date","gross_amount","fees_amount","net_amount","bank_reference","notes"])}>Download payout CSV template</button><label>Choose payout CSV<input type="file" accept=".csv,text/csv" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void importPayouts(f);e.currentTarget.value="";}}/></label></section>
  <section className="admin-editor"><div className="admin-heading"><div><p className="eyebrow">REFUND RECONCILIATION</p><h2>Import Stripe refund CSV</h2></div></div><p className="admin-hint">Import actual refunds from Stripe using the template. Refund IDs prevent duplicates. Successful refunds are included in reports; pending or failed refunds are kept for reference but excluded from revenue deductions. Order numbers are matched where possible. This records refunds only and does not issue a refund or change an order's payment status.</p><button className="button outline-button" onClick={()=>template("fate-found-refund-import-template.csv",["refund_id","refund_date","amount","order_number","reason","notes"])}>Download refund CSV template</button><label>Choose refund CSV<input type="file" accept=".csv,text/csv" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void importRefunds(f);e.currentTarget.value="";}}/></label><div className="finance-record-list">{refunds.slice(0,30).map(x=><article key={x.id}><div><strong>{x.stripe_refund_id} · {money(Number(x.amount))}</strong><small>{x.refund_date} · {x.order_number||"No order match"} · {x.reason||"Reason not entered"} · {x.status}</small></div></article>)}</div></section>
  <section className="admin-analytics-panel"><div className="admin-analytics-heading"><div><p className="eyebrow">PAYOUT REGISTER</p><h2>Imported and recorded payouts</h2></div><span>{payouts.length} total</span></div>{payouts.slice(0,50).map(x=><article className="finance-record-list" key={x.id}><div><strong>{x.stripe_payout_id} · {money(Number(x.net_amount))}</strong><small>{x.payout_date} · gross {money(Number(x.gross_amount))} · fees {money(Number(x.fees_amount))}</small></div><span>{x.reconciliation_status}</span></article>)}</section>
  <p className="admin-hint">Important: the import uses the exact Fate &amp; Found CSV template rather than guessing Stripe's changing export column names or units. Convert Stripe export amounts into NZD dollars before import. This report is a bookkeeping export, not an IRD tax return or audited statement. Verify GST treatment, foreign currency and completeness with your accountant.</p>
 </main>;
}
