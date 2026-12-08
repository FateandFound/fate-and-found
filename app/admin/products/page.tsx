"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase, supabaseConfigError } from "@/lib/supabase";

type Product = {
  id: string; name: string; description: string | null; price: number;
  category: string; brand: string | null; size: string | null; condition: string;
  images: string[]; weight_grams: number; stock_status: "available" | "reserved" | "sold"; is_published: boolean;
};
const categories = ["Tops", "Bottoms", "Dresses", "Knitwear", "Outerwear", "Shoes", "Accessories"];
const conditions = ["New", "Excellent", "Very Good", "Good", "Fair"];
const emptyForm = { name:"", description:"", price:"", category:"Tops", brand:"", size:"", weight_grams:"500", condition:"Good", stock_status:"available" as Product["stock_status"], is_published:false };

function getImageMimeType(file:File):string|null {
  // Use the extension because Safari can report an empty MIME type for WebP.
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (["image/jpeg","image/png","image/webp"].includes(file.type)) return file.type;
  return null;
}

export default function AdminPage() {
  const [sessionReady,setSessionReady] = useState(false);
  const [signedIn,setSignedIn] = useState(false);
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [recoverySent,setRecoverySent] = useState(false);
  const [products,setProducts] = useState<Product[]>([]);
  const [form,setForm] = useState(emptyForm);
  const [editingId,setEditingId] = useState<string|null>(null);
  const [files,setFiles] = useState<File[]>([]);
  const [existingImages,setExistingImages] = useState<string[]>([]);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");

  useEffect(() => {
    if (!supabase) { setMessage(supabaseConfigError || "Supabase is not configured. Check the website connection settings."); setSessionReady(true); return; }
    supabase.auth.getSession().then(async ({data}) => {
      if (data.session) await verifyAdminAccess();
      else setSignedIn(false);
      setSessionReady(true);
    }).catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Could not restore your admin session. Refresh and try again.");
      setSessionReady(true);
    });
    const {data: listener} = supabase.auth.onAuthStateChange((_event,session) => {
      // Defer Supabase RPC work until after the auth callback releases its internal lock.
      window.setTimeout(() => {
        if (session) void verifyAdminAccess();
        else { setSignedIn(false); setProducts([]); }
      }, 0);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function verifyAdminAccess() {
    if (!supabase) return false;
    try {
      const {data, error} = await supabase.rpc("is_fate_found_admin");
      if (error) throw error;
      const allowed = data === true;
      setSignedIn(allowed);
      if (allowed) {
        setMessage("");
        await loadProducts();
      } else {
        setProducts([]);
        setMessage("This account is signed in but is not authorised to manage Fate & Found.");
      }
      return allowed;
    } catch (error) {
      setSignedIn(false);
      setProducts([]);
      const detail = error instanceof Error ? error.message : "Unknown permission-check error";
      setMessage(`Admin permission check failed: ${detail}`);
      return false;
    }
  }

  async function loadProducts() {
    if (!supabase) return;
    const {data,error} = await supabase.from("products").select("*").order("created_at",{ascending:false});
    if (error) setMessage(error.message); else setProducts((data || []) as Product[]);
  }

  async function signIn(event:FormEvent) {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const {error} = await supabase.auth.signInWithPassword({email,password});
    if (error) {
      setMessage(error.message);
    } else {
      setPassword("");
      await verifyAdminAccess();
    }
    setBusy(false);
  }

  async function sendRecovery() {
    if (!supabase) return;
    const recoveryEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) {
      setMessage("Enter your full admin email address first.");
      return;
    }
    setBusy(true);
    setMessage("");
    const redirectTo = `${window.location.origin}/fate-and-found/reset-password/`;
    try {
      const {error} = await supabase.auth.resetPasswordForEmail(recoveryEmail,{redirectTo});
      if (error) setMessage(error.message);
      else {
        setRecoverySent(true);
        setMessage("Password reset email requested. Check your inbox and spam folder.");
      }
    } catch {
      setMessage("Could not request a reset email. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut(); setSignedIn(false); setProducts([]); setMessage("You have signed out.");
  }

  function resetForm() {
    setEditingId(null); setForm(emptyForm); setFiles([]); setExistingImages([]);
  }

  function editProduct(p:Product) {
    setEditingId(p.id);
    setForm({name:p.name,description:p.description || "",price:String(p.price),category:p.category,brand:p.brand || "",size:p.size || "",weight_grams:String(p.weight_grams || 500),condition:p.condition === "Like New" ? "Excellent" : p.condition,stock_status:p.stock_status,is_published:p.is_published});
    setExistingImages(p.images || []); setFiles([]);
    window.scrollTo({top:0,behavior:"smooth"});
  }

  async function saveProduct(event:FormEvent) {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    try {
      const imageUrls = [...existingImages];
      for (const file of files) {
        const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]+/g,"-");
        const path = crypto.randomUUID() + "-" + safeName;
        const contentType = getImageMimeType(file);
        if (!contentType) throw new Error("Unsupported image format. Use JPG, PNG or WebP.");
        const {error:uploadError} = await supabase.storage.from("product-images").upload(path,file,{contentType,upsert:false});
        if (uploadError) throw new Error("Photo upload failed (" + file.name + "): " + uploadError.message);
        imageUrls.push(supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl);
      }
      const payload = {name:form.name.trim(),description:form.description.trim(),price:Number(form.price),category:form.category,brand:form.brand.trim() || null,size:form.size.trim() || null,weight_grams:Math.max(1,Math.round(Number(form.weight_grams)||500)),condition:form.condition,images:imageUrls,stock_status:form.stock_status,is_published:form.is_published};
      const result = editingId ? await supabase.from("products").update(payload).eq("id",editingId) : await supabase.from("products").insert(payload);
      if (result.error) throw result.error;
      setMessage(editingId ? "Product updated." : "Product added.");
      resetForm(); await loadProducts();
    } catch (error) {
      const detail = error instanceof Error ? error.message : (typeof error === "object" && error !== null && "message" in error ? String((error as {message:unknown}).message) : String(error));
      setMessage("Could not save this product: " + detail);
    } finally { setBusy(false); }
  }

  async function deleteProduct(id:string) {
    if (!supabase || !window.confirm("Delete this product?")) return;
    const {error} = await supabase.from("products").delete().eq("id",id);
    setMessage(error ? error.message : "Product deleted.");
    if (!error) await loadProducts();
  }

  if (!sessionReady) return <main className="admin-page"><p>Loading admin…</p></main>;
  if (!supabase) return <main className="admin-page"><section className="admin-login"><h1>Admin setup</h1><p>{supabaseConfigError || message}</p></section></main>;

  return <main className="admin-page">
    <div className="admin-top"><a href="/fate-and-found/admin/">← Dashboard</a><span>FATE &amp; FOUND · PRODUCTS</span></div>
    {!signedIn ? <section className="admin-login">
      <p className="eyebrow">PRIVATE STORE MANAGEMENT</p><h1>Fate &amp; Found <em>admin.</em></h1><p>Sign in to manage products and photos.</p>
      {!recoverySent ? <><form onSubmit={signIn}><label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label><label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} /></label><button type="submit" className="button dark-button" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></form><button type="button" className="text-button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); void sendRecovery(); }} disabled={busy}>{busy ? "Please wait…" : "Forgot password? Send reset email"}</button></> : <p className="admin-hint">A reset email has been requested for {email}. Use the newest email you receive.</p>}
      {message && <p className="admin-message">{message}</p>}
    </section> : <div className="admin-content">
      <section className="admin-editor">
        <div className="admin-heading"><div><p className="eyebrow">YOUR STORE, YOUR COLLECTION</p><h1>{editingId ? "Edit a piece" : "Add a new piece"}</h1></div><div className="admin-heading-actions"><a className="button outline-button" href="/fate-and-found/admin/">Dashboard</a><a className="button outline-button" href="/fate-and-found/admin/style-archive/">The Style Archive ↗</a><a className="button outline-button" href="/fate-and-found/admin/experience/">Homepage &amp; Theme ↗</a><button className="text-button" onClick={signOut}>Sign out</button></div></div>
        {message && <p className="admin-message" role="status">{message}</p>}
        <form className="admin-form" onSubmit={saveProduct}>
          <label>Product name<input required maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
          <div className="admin-form-row"><label>Price (NZD)<input type="number" min="0" step="0.01" required value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/></label><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.map(x=><option key={x}>{x}</option>)}</select></label></div>
          <div className="admin-form-row"><label>Size<input value={form.size} onChange={e=>setForm({...form,size:e.target.value})} placeholder="e.g. 10 / M"/></label><label>Brand<input value={form.brand} onChange={e=>setForm({...form,brand:e.target.value})}/></label></div><label>Shipping weight (grams)<input type="number" min="1" max="20000" step="1" required value={form.weight_grams} onChange={e=>setForm({...form,weight_grams:e.target.value})}/><small>Enter the approximate weight of this item. A 150g packaging allowance is added to each parcel.</small></label>
          <div className="admin-form-row"><label>Condition<select value={form.condition} onChange={e=>setForm({...form,condition:e.target.value})}>{conditions.map(x=><option key={x}>{x}</option>)}</select></label><label>Stock status<select value={form.stock_status} onChange={e=>setForm({...form,stock_status:e.target.value as Product["stock_status"]})}><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option></select></label></div>
          <label>Description<textarea rows={4} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
          <label>Product photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{const selected=Array.from(e.target.files || []);if(selected.some(f=>!getImageMimeType(f)||f.size>10*1024*1024)){setMessage("Use JPG, PNG or WebP images, up to 10 MB each.");e.target.value="";return;}setFiles(selected);}}/><small>JPG, PNG or WebP · up to 10 MB each. Select multiple photos.</small></label>
          {existingImages.length>0 && <div className="admin-thumbs">{existingImages.map((url,i)=><div key={url}><img src={url} alt={"Product photo "+(i+1)}/><button type="button" onClick={()=>setExistingImages(v=>v.filter(x=>x!==url))}>Remove</button></div>)}</div>}
          {files.length>0 && <p className="admin-hint">{files.length} new photo(s) selected.</p>}
          <label className="admin-check"><input type="checkbox" checked={form.is_published} onChange={e=>setForm({...form,is_published:e.target.checked})}/> Publish this product on the public shop</label>
          <div className="admin-buttons"><button className="button dark-button" disabled={busy}>{busy ? "Saving…" : editingId ? "Save changes" : "Add product"}</button><button type="button" className="button outline-button" onClick={resetForm}>Clear form</button></div>
        </form>
      </section>
      <section className="admin-inventory"><div className="admin-heading"><div><p className="eyebrow">INVENTORY</p><h2>Your products ({products.length})</h2></div><button className="text-button" onClick={loadProducts}>Refresh ↻</button></div>
        {products.length===0 ? <p className="admin-hint">No products yet. Add your first piece above.</p> : <div className="admin-product-list">{products.map(p=><article className="admin-product" key={p.id}><div className="admin-product-image">{p.images?.[0]&&<img src={p.images[0]} alt=""/>}</div><div className="admin-product-info"><strong>{p.name}</strong><span>${Number(p.price).toFixed(2)} · {p.size || "No size"} · {p.weight_grams || 500}g · {p.stock_status}</span><small>{p.is_published ? "Published" : "Draft"}</small></div><button onClick={()=>editProduct(p)}>Edit</button><button onClick={()=>void deleteProduct(p.id)}>Delete</button></article>)}</div>}
      </section>
    </div>}
  </main>;
}
