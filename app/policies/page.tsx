import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Store policies | Fate & Found",
  description: "Shipping, returns, privacy and store information for Fate & Found.",
};

export default function PoliciesPage() {
  return (
    <main className="site-shell policy-page">
      <header className="policy-header">
        <a href="/fate-and-found/" aria-label="Fate & Found home">FATE &amp; FOUND</a>
        <a href="/fate-and-found/" className="policy-back">Back to the shop ↗</a>
      </header>

      <section className="policy-hero">
        <p className="eyebrow">THE IMPORTANT DETAILS</p>
        <h1>Store <em>policies.</em></h1>
        <p>Clear information about order requests, delivery, returns and the way we handle customer information.</p>
        <p className="policy-status"><strong>Current store status:</strong> Online payment is not active yet. Submitting the checkout form sends an order request only; it does not take payment or complete a purchase. Delivery or collection arrangements and any delivery charge must be agreed before payment.</p>
        <nav className="policy-index" aria-label="Store policy sections">
          <a href="#orders">Orders &amp; payment</a>
          <a href="#shipping">Shipping &amp; collection</a>
          <a href="#returns">Returns &amp; refunds</a>
          <a href="#privacy">Privacy</a>
          <a href="#terms">Terms of use</a>
        </nav>
      </section>

      <div className="policy-content">
        <section id="orders" className="policy-section">
          <p className="eyebrow">01 · BUYING FROM US</p>
          <h2>Orders &amp; payment</h2>
          <p>Fate &amp; Found currently accepts order requests through the website. When you submit the checkout form, the selected one-off items may be reserved while the request is reviewed. The request is not a payment, receipt or confirmation that a sale has been completed.</p>
          <p>We do not currently collect card details or process online payments. Do not send payment details by message. Before any purchase is confirmed, the item availability, final total, payment method and fulfilment arrangements must be confirmed with you.</p>
          <p>All displayed prices are in New Zealand dollars (NZD). For shipped orders, the delivery charge is not included in the item subtotal and must be disclosed and agreed before you decide whether to proceed.</p>
        </section>

        <section id="shipping" className="policy-section">
          <p className="eyebrow">02 · GETTING YOUR ORDER</p>
          <h2>Shipping &amp; collection</h2>
          <p>Shipping and collection options are being finalised. We do not currently publish a fixed delivery fee, courier service, dispatch timeframe or collection address.</p>
          <p>If you submit a shipping request, the delivery cost and estimated timeframe must be provided and agreed before payment. If you request collection, the location and suitable collection time must be agreed privately before the order is confirmed. Please do not travel to a collection point unless it has been confirmed with you.</p>
          <p>We will not describe an order as dispatched until it has actually been handed to the delivery provider. Any tracking details will be supplied when available.</p>
        </section>

        <section id="returns" className="policy-section">
          <p className="eyebrow">03 · PUTTING THINGS RIGHT</p>
          <h2>Returns &amp; refunds</h2>
          <p>Your rights under New Zealand consumer law are not reduced by anything on this page. Where the Consumer Guarantees Act 1993 applies, goods must meet the applicable guarantees, including being of acceptable quality, fit for purpose and matching their description. This applies to second-hand goods sold by a business, taking their age, price, condition and any disclosed faults into account.</p>
          <p>If an item is faulty, damaged, unsafe or materially different from its description, contact us with your order number and details of the issue. Depending on the circumstances and the law, you may be entitled to a repair, replacement or refund.</p>
          <p>We do not currently offer a change-of-mind return promise. A change of mind alone does not usually create an automatic right to a refund under New Zealand law. This does not affect any rights you have when an item does not meet consumer guarantees.</p>
          <p>You can submit a request through our <a href="/fate-and-found/returns/">returns and refunds request page</a>. Submitting a request does not automatically approve a return or issue a refund.</p>
          <p>Read more at <a href="https://www.consumerprotection.govt.nz/general-help/consumer-laws/consumer-guarantees-act" target="_blank" rel="noopener noreferrer">Consumer Protection — Consumer Guarantees Act</a> and <a href="https://www.consumerprotection.govt.nz/general-help/common-consumer-issues/change-of-mind" target="_blank" rel="noopener noreferrer">Consumer Protection — change of mind</a>.</p>
        </section>

        <section id="privacy" className="policy-section">
          <p className="eyebrow">04 · YOUR INFORMATION</p>
          <h2>Privacy</h2>
          <p>We collect only the information needed to operate the website and handle customer requests. Depending on what you do on the site, this may include your name, email address, phone number, delivery address, order details, messages, return-request details and product reviews.</p>
          <p>Order and return information is stored in our website database, which is provided through Supabase. We use it to review order requests, manage stock and fulfilment, respond to customer issues, administer returns and maintain business records. We do not currently process card payments or store card numbers.</p>
          <p>The website may store saved items and shopping-bag selections in your browser so they remain available while you use the site. We do not currently send marketing newsletters or automated customer order emails. The contact form on the homepage is a preview only and does not send your message to an inbox.</p>
          <p>We do not sell customer personal information. Information may be handled by service providers that help operate the website and database, or disclosed where required or permitted by law. We keep information only for as long as it is reasonably needed for the purposes described or to meet legal obligations, and take reasonable steps to protect it.</p>
          <p>Under the Privacy Act 2020, you can ask to access or correct personal information we hold about you. To make a privacy request, contact us through the <a href="https://www.instagram.com/f.atefound/" target="_blank" rel="noopener noreferrer">Fate &amp; Found Instagram account</a> and clearly mark it as a privacy request. We may need to verify your identity before responding.</p>
          <p>For more information about privacy rights, visit the <a href="https://www.privacy.org.nz/" target="_blank" rel="noopener noreferrer">Office of the Privacy Commissioner</a>.</p>
        </section>

        <section id="terms" className="policy-section">
          <p className="eyebrow">05 · USING THE WEBSITE</p>
          <h2>Terms of use</h2>
          <p>Website listings describe individual pre-loved pieces. Please read each item description, condition grade, measurements and any disclosed flaws carefully. Colours can look different across screens. Because most pieces are one-off items, availability can change.</p>
          <p>Submitting an order request does not create a completed purchase. A sale can proceed only after the item, total price, payment method and delivery or collection arrangements have been confirmed with you. We will not ask you to provide card details through a website form or social-media message.</p>
          <p>Nothing in these terms excludes, restricts or modifies any consumer rights that cannot lawfully be excluded. We may update website information as the store develops; the version displayed here applies from the date it is published.</p>
        </section>

        <section className="policy-contact">
          <p className="eyebrow">NEED HELP?</p>
          <h2>Questions about an order?</h2>
          <p>Use the returns request page for an existing order issue, or contact us through our social page for general enquiries.</p>
          <div><a className="button dark-button" href="/fate-and-found/returns/">Returns &amp; refunds ↗</a><a className="button outline-button" href="https://www.instagram.com/f.atefound/" target="_blank" rel="noopener noreferrer">Instagram ↗</a></div>
        </section>
      </div>

      <footer className="policy-footer"><span>FATE &amp; FOUND · PRE-LOVED, RE-LOVED</span><a href="/fate-and-found/">Return to homepage ↑</a></footer>
    </main>
  );
}
