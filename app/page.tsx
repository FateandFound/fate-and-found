"use client";

import { useMemo, useState } from "react";

const products = [
  { id: 1, name: "The Sunday Knit", category: "Knitwear", price: 68, size: "S · M · L", tag: "JUST FOUND", image: "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=900&q=85" },
  { id: 2, name: "Soft Structure Blazer", category: "Outerwear", price: 112, size: "XS · S · M", tag: "THE EDIT", image: "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85" },
  { id: 3, name: "Everyday Linen Shirt", category: "Tops", price: 54, size: "S · M · L", tag: "A FOREVER PIECE", image: "https://images.unsplash.com/photo-1598554747436-c9293d6a588f?auto=format&fit=crop&w=900&q=85" },
  { id: 4, name: "The Occasion Dress", category: "Dresses", price: 96, size: "XS · S · M", tag: "RARE FIND", image: "https://images.unsplash.com/photo-1539008835657-9e8e9680c956?auto=format&fit=crop&w=900&q=85" },
];

export default function Home() {
  const [cart, setCart] = useState<number[]>([]);
  const [filter, setFilter] = useState("All pieces");
  const [notice, setNotice] = useState("");
  const visible = useMemo(() => filter === "All pieces" ? products : products.filter(p => p.category === filter), [filter]);
  const add = (id: number) => { setCart(c => [...c, id]); setNotice("Added to your bag"); window.setTimeout(() => setNotice(""), 1800); };
  const total = cart.reduce((sum, id) => sum + (products.find(p => p.id === id)?.price ?? 0), 0);

  return <main>
    <div className="announcement">A little something lovely is on its way · Discover the latest finds</div>
    <header className="header">
      <a className="wordmark" href="#home">FATE <span>&</span> FOUND<small>THOUGHTFULLY FOUND, BEAUTIFULLY WORN</small></a>
      <nav aria-label="Main navigation"><a href="#shop">Shop</a><a href="#collections">Collections</a><a href="#about">Our story</a><a href="#lookbook">Lookbook</a><a href="#contact">Contact</a></nav>
      <button className="bag" onClick={() => setNotice(cart.length ? `Your bag · ${cart.length} item(s) · $${total}` : "Your bag is waiting for something lovely.")}>Bag ({cart.length})</button>
    </header>

    <section className="hero" id="home">
      <div className="hero-copy"><p className="eyebrow">THE ART OF FINDING SOMETHING SPECIAL</p><h1>Good things<br/><em>find their way.</em></h1><p className="hero-intro">A thoughtful collection of pieces to love, wear and keep close. Discover fashion with a past — and a future.</p><a className="button button-dark" href="#shop">Explore the edit <span>↗</span></a></div>
      <div className="hero-image"><div className="hero-caption">A NEW PERSPECTIVE ON GETTING DRESSED <span>01 / 04</span></div></div>
      <div className="hero-stamp">F<br/> &<br/> F</div>
    </section>

    <section className="ticker"><span>FOUND WITH INTENTION</span><i>✳</i><span>WORN WITH LOVE</span><i>✳</i><span>KEPT IN CIRCULATION</span><i>✳</i><span>FOUND WITH INTENTION</span></section>

    <section className="section shop-section" id="shop">
      <div className="section-heading"><div><p className="eyebrow">A CONSIDERED WARDROBE</p><h2>Pieces worth <em>finding.</em></h2></div><a className="text-link" href="#collections">View the collections ↗</a></div>
      <div className="filters">{["All pieces","Knitwear","Outerwear","Tops","Dresses"].map(f => <button key={f} className={filter===f?"active":""} onClick={()=>setFilter(f)}>{f}</button>)}</div>
      <div className="products">{visible.map(p => <article className="product" key={p.id}><div className="product-image"><img src={p.image} alt={p.name}/><span className="tag">{p.tag}</span><button className="quick-add" onClick={()=>add(p.id)}>+ Add to bag</button></div><div className="product-meta"><div><h3>{p.name}</h3><p>{p.category} · {p.size}</p></div><strong>${p.price.toFixed(2)}</strong></div></article>)}</div>
    </section>

    <section className="collections" id="collections"><div className="collection-photo"></div><div className="collection-copy"><p className="eyebrow">THE FATE & FOUND EDIT</p><h2>Not just new.<br/><em>New to you.</em></h2><p>From everyday favourites to the unexpected piece that makes an outfit, explore edits made for individual style and thoughtful wardrobes.</p><a className="button button-outline" href="#shop">Discover the edit ↗</a></div></section>

    <section className="about section" id="about"><p className="eyebrow">A NOTE FROM US</p><h2>Style is personal.<br/><em>Finding it should be, too.</em></h2><p>Fate & Found is built around the joy of discovery: beautiful clothes, considered choices and pieces that deserve another chapter. We believe the best wardrobes are collected over time, one meaningful find at a time.</p><a className="text-link" href="#contact">A little more about us ↗</a></section>

    <section className="lookbook" id="lookbook"><div className="lookbook-image"></div><div className="lookbook-copy"><p className="eyebrow">THE VISUAL JOURNAL · VOL. 01</p><h2>Wear it<br/><em>your way.</em></h2><p>Inspiration for the pieces you find and the stories you make in them.</p><a className="button button-dark" href="#shop">Explore the lookbook ↗</a></div></section>

    <section className="newsletter"><p className="eyebrow">LETTERS FROM FATE & FOUND</p><h2>Good finds, <em>in your inbox.</em></h2><p>First looks, thoughtful edits and little notes from us.</p><form onSubmit={e=>{e.preventDefault();setNotice("Thank you for joining our list.");}}><input type="email" placeholder="Your email address" aria-label="Your email address" required/><button type="submit">Sign me up ↗</button></form></section>

    <footer id="contact"><div className="footer-top"><a className="wordmark footer-mark" href="#home">FATE <span>&</span> FOUND<small>THOUGHTFULLY FOUND, BEAUTIFULLY WORN</small></a><p>Good things find their way.<br/>Make room for them.</p><div className="footer-links"><a href="#shop">Shop</a><a href="#about">Our story</a><a href="mailto:hello@fateandfound.com">Email us</a><a href="#contact">Instagram ↗</a></div></div><div className="footer-bottom"><span>© 2026 FATE & FOUND</span><span>MADE FOR THE LOVE OF FINDING</span><a href="#home">BACK TO TOP ↑</a></div></footer>
    {notice && <div className="toast" role="status">{notice}</div>}
  </main>;
}
