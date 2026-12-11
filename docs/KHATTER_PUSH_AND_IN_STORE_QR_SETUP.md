# Fate & Found: Khatter push and in-store QR payments

## What this change adds

- Browser push alerts for incoming Khatter voice and video calls, with Accept and Decline notification actions.
- A separate in-store Stripe Checkout session created from the admin QR Payments screen.
- A private in-store payment register updated by the Stripe webhook after verified payment events.
- Paid in-store QR payments included in Finance Overview and the accountant reconciliation export.

The existing website checkout function and website order creation flow are not changed. In-store QR payments do not create website orders or reserve website stock.

## Apply the database migration

Run `supabase/migrations/202612110001_khatter_push_and_in_store_payments.sql` in the Supabase SQL Editor.

## Configure browser push

Generate a VAPID key pair in a trusted terminal:

```bash
npx web-push generate-vapid-keys
```

Set these Supabase Edge Function secrets (use the generated values and a real monitored contact email for the subject):

- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` (format: `mailto:your-monitored-email@example.com`)

Add the matching public key as a GitHub Actions repository secret named `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. The public key is intentionally exposed to the browser; the private key must remain only in Supabase secrets.

Deploy the functions:

```bash
supabase functions deploy send-khatter-push
supabase functions deploy create-in-store-payment
supabase functions deploy stripe-webhook
```

The Supabase project must already have `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` configured for the existing Stripe functions. Do not replace the existing live Stripe keys. The Stripe webhook endpoint must continue listening for the existing Checkout and refund events; no new Stripe event type is required.

After the site is deployed, each admin must sign in and select **Enable Khatter call alerts** in their browser. Browser push permission is per browser/device. Push can alert when the dashboard tab is not open, but accepting a call still requires the browser to open the dashboard and obtain microphone/camera permission. Browser and operating-system notification settings can suppress alerts.

## In-store QR payments

Open Admin → In-store Management → QR Payments. Enter the sale amount and description, optionally add customer details/reference, then create the QR checkout. The customer scans it and pays on Stripe Checkout. The register changes to Paid only after the signed Stripe webhook confirms payment.

Use the Finance Overview and Reconciliation pages to include paid in-store QR sales in reports. Refunds for these in-store sessions are not currently linked to the website-order refund register; reconcile them separately in Stripe until a dedicated in-store refund workflow is added.

## Finance, GST and storage checks

GST registration and GST numbers remain unset until the business confirms its actual IRD registration details. Website order totals and in-store QR totals are included in sales, but GST is not calculated automatically for either channel. The finance GST panel remains a record of manually entered GST fields, not an IRD return.

Supabase Storage usage is account-level live data and cannot be read from the GitHub repository. Check Supabase Dashboard → Settings → Usage (or Billing → Usage) and review the `product-images` bucket size before making any bulk image changes. Do not delete existing product images as a storage optimisation step without checking references first.
