# Walk Away Baccarat

Static site for [walkawaybaccarat.com](https://walkawaybaccarat.com). Plain HTML, CSS, and JavaScript. The trip calculator deals an 8-deck shoe in the browser.

```bash
python3 -m http.server 8765
node tools/verify-sim.cjs --quick
node tools/check-try.cjs
```

Edit payment links, the book URL, and the contact mailbox in `js/config.js`. The homepage and `/lab/` waitlist posts to FormSubmit at `hello@walkawaybaccarat.com`.

The playable table is `/play/`. It is play money, saved in `localStorage`, and installable as a PWA. Vegas stays free. A Stripe Checkout return to `/lab/welcome/?session_id=cs_...` sets `localStorage` key `wab-premium` and sends the player back to the table. Narration lines for Speechify’s John Davies voice are in `audio/narration/SCRIPT.md`, with a batch sheet at `audio/narration/lines.csv`. Drop each take in as `audio/narration/<id>.mp3`.

```bash
node tools/check-play.cjs
```

- TODO: replace `book.url` with the live Amazon listing.
- Optional: set `stripe.walk71Url` to the monthly link plus `?prefilled_promo_code=WALK71` if the Stripe promotion code should be prefilled.
- TODO: verify Stripe for real. The table trusts a `cs_` session id in the browser only. A Cloudflare Worker should confirm the Checkout session with Stripe before the premium flag is honored. Until that exists, the unlock is client-side.
