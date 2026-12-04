"use client";

import { useMemo, useState } from "react";

const products = [
  { id: 1, name: "The Sunday Knit", category: "Knitwear", price: 28, size: "M", condition: "Very good", image: "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=900&q=85" },
  { id: 2, name: "Soft Structure Blazer", category: "Outerwear", price: 45, size: "S", condition: "Excellent", image: "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85" },
  { id: 3, name: "Everyday Linen Shirt", category: "Tops", price: 22, size: "M", condition: "Very good", image: "https://images.unsplash.com/photo-1598554747436-c9293d6a588f?auto=format&fit=crop&w=900&q=85" },
  { id: 4, name: "The Occasion Dress", category: "Dresses", price: 38, size: "S", condition: "Excellent", image: "https://images.unsplash.com/photo-1539008835657-9e8e9680c956?auto=format&fit=crop&w=900&q=85" },
];

export default function Home() {
  const [saved, setSaved] = useState<number[]>([]);
  const [filter, setFilter] = useState("All pieces");
  const [notice, setNotice] = useState("");
  const visible = useMemo(() => filter === "All pieces" ? products : products.filter(p => p.category === filter), [filter]);
  const add = (id: number) => { setSaved(c => c.includes(id) ? c : [...c, id]); setNotice("Find saved to your shortlist"); window.setTimeout(() => setNotice(""), 1800); };

  return <main>
    <div className="announcement">PRE-LOVED, RE-LOVED · A more thoughtful way to find your next favourite</div>
    <header className="header">
      <a className="brand-logo" href="#home"><img src="/fate-and-found/logo.svg" alt="Fate & Found — Op Shopping, Swap Shop System"/></a>
      <nav aria-label="Main navigation"><a href="#shop">Shop</a><a href="#collections">Collections</a><a href="#about">Our story</a><a href="#lookbook">Lookbook</a><a href="#contact">Contact</a></nav>
      <button className="bag" onClick={() => setNotice(saved.length ? `${saved.length} pre-loved find(s) saved` : "Save a find you love to see it here.")}>Saved ({saved.length})</button>
    </header>
    <section className="hero" id="home">
      <div className="hero-copy"><p className="eyebrow">GOOD STYLE DESERVES ANOTHER CHAPTER</p><h1>Good things<br/><em>find their way.</em></h1><p className="hero-intro">A thoughtful collection of pre-loved pieces, ready for their next story. Discover one-off finds and give beautiful clothing a new life.</p><a className="button button-dark" href="#shop">Explore pre-loved <span>↗</span></a></div>
      <div className="hero-image"><div className="hero-caption">PRE-LOVED PIECES. NEW STORIES. <span>01 / 04</span></div></div>
    </section>
    <section className="ticker"><span>PRE-LOVED FINDS</span><i>✳</i><span>THOUGHTFUL SWAPS</span><i>✳</i><span>LESS WASTE, MORE STYLE</span><i>✳</i><span>PRE-LOVED FINDS</span></section>
    <section className="section shop-section" id="shop">
      <div className="section-heading"><div><p className="eyebrow">ONE-OFF FINDS, READY FOR A NEW HOME</p><h2>Find your <em>next favourite.</em></h2></div><a className="text-link" href="#contact">How to shop ↗</a></div>
      <div className="filters">{["All pieces","Knitwear","Outerwear","Tops","Dresses"].map(f => <button key={f} className={filter===f?"active":""} onClick={()=>setFilter(f)}>{f}</button>)}</div>
      <div className="products">{visible.map(p => <article className="product" key={p.id}><div className="product-image"><img src={p.image} alt={p.name}/><span className="tag">PRE-LOVED · {p.condition.toUpperCase()}</span><button className="quick-add" onClick={()=>add(p.id)}>♡ Save this find</button></div><div className="product-meta"><div><h3>{p.name}</h3><p>{p.category} · Size {p.size}</p></div><strong>${p.price.toFixed(2)}</strong></div></article>)}</div>
      <p className="stock-note">Every piece is individually listed. Pre-loved items are one of a kind, so availability can change.</p>
    </section>
    <section className="collections" id="collections"><div className="collection-photo"></div><div className="collection-copy"><p className="eyebrow">THE FATE & FOUND SWAP SHOP</p><h2>Bring. Swap.<br/><em>Love.</em></h2><p>Have clothing you no longer wear? Bring your pre-loved pieces, exchange items fairly through our swap system, and find something new to love.</p><a className="button button-outline" href="#contact">How swapping works ↗</a></div></section>
    <section className="about section" id="about"><p className="eyebrow">A NOTE FROM US</p><h2>Good clothes deserve<br/><em>another life.</em></h2><p>Fate & Found is about the joy of finding something special while keeping clothing in circulation. We bring together pre-loved fashion, thoughtful op shopping and a community swap system — because style can be personal, affordable and more sustainable.</p><a className="text-link" href="#contact">Get in touch ↗</a></section>
    <section className="lookbook" id="lookbook"><div className="lookbook-image"></div><div className="lookbook-copy"><p className="eyebrow">THE PRE-LOVED STYLE JOURNAL</p><h2>Wear it<br/><em>your way.</em></h2><p>Ideas for styling the pieces you find and making them your own.</p><a className="button button-dark" href="#shop">Explore the finds ↗</a></div></section>
    <section className="newsletter"><p className="eyebrow">LETTERS FROM FATE & FOUND</p><h2>Good finds, <em>in your inbox.</em></h2><p>New arrivals, swap updates and little notes from our community.</p><form onSubmit={e=>{e.preventDefault();setNotice("Thank you for joining our list.");}}><input type="email" placeholder="Your email address" aria-label="Your email address" required/><button type="submit">Keep me posted ↗</button></form></section>
    <footer id="contact"><div className="footer-top"><a className="brand-logo footer-logo" href="#home"><img src="/logo.svg" alt="Fate & Found"/></a><p>Bring what you no longer wear.<br/>Find something to love again.</p><div className="footer-links"><a href="#shop">Browse pre-loved</a><a href="#collections">How swapping works</a><a href="mailto:hello@fateandfound.com">Email us</a><a href="#contact">Instagram ↗</a></div></div><div className="footer-bottom"><span>© 2026 FATE & FOUND</span><span>PRE-LOVED · RE-LOVED</span><a href="#home">BACK TO TOP ↑</a></div></footer>
    {notice && <div className="toast" role="status">{notice}</div>}
  </main>;
}