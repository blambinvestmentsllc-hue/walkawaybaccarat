# Sign-in worker

This Worker sends the magic link, checks Stripe, and stores paid status plus saved play. The static site keeps working with no Worker: the 1,000-hand demo needs no account, and a checkout session stored on the device still unlocks the table until `auth.api` in `js/config.js` is set.

Secrets are Worker secrets. Do not put them in this folder or in git.

## What you create

1. A Cloudflare account.
2. A Resend account, with a domain you control verified for sending.
3. In the Stripe Dashboard, for the same account as the existing Payment Links:
   - A restricted key that can read Checkout Sessions and Customers.
   - A webhook endpoint, after the Worker has a URL.
   - The success URL on both Payment Links.

## Deploy

```sh
cd worker
npx wrangler kv namespace create AUTH_KV
```

Paste the printed id into `wrangler.toml` where it says `REPLACE_WITH_KV_NAMESPACE_ID`.

```sh
npx wrangler secret put SESSION_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put MAIL_FROM
npx wrangler deploy
```

`SESSION_SECRET` is a long random string. `MAIL_FROM` looks like `Walk Away Baccarat <login@yourdomain.com>` and must use the domain Resend verified.

Then set `auth.api` in `js/config.js` to the Worker URL, with no trailing slash, and ship the site again.

## Stripe

Success URL for both Payment Links:

`https://walkawaybaccarat.com/lab/welcome/?session_id={CHECKOUT_SESSION_ID}`

Webhook URL:

`https://YOUR-WORKER.workers.dev/stripe/webhook`

Events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `customer.subscription.updated`
- `customer.subscription.deleted`

The site adds `client_reference_id` of `monthly` or `lifetime`, and `prefilled_email` when the player is signed in. `prefilled_promo_code=WALK71` is added on the free-month link. A subscription checkout with no payment due still counts as an active month.

Restricted key permissions: Checkout Sessions Read, Customers Read.

Use a test-mode key and a test-mode webhook secret while you are testing. Live mode needs its own key, endpoint, and secret.
