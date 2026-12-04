# Walk Away Baccarat

Static site for [walkawaybaccarat.com](https://walkawaybaccarat.com). Plain HTML, CSS, and JavaScript. The trip calculator deals an 8-deck shoe in the browser.

```bash
python3 -m http.server 8765
node tools/verify-sim.cjs --quick
node tools/check-try.cjs
```

Edit payment links, the book URL, and the contact mailbox in `js/config.js`. The homepage and `/lab/` waitlist posts to FormSubmit at `hello@walkawaybaccarat.com`.

The table is `/play/`. It is play money, saved in `localStorage`, and installable as a PWA. Free play is the default: bet however you like. A book strategy (Flat bet, Martingale, Paroli, Fibonacci, 1-3-2-6, D'Alembert, the round, or the walk-away rules) is optional, and the badges are for following it. The free demo is `freeHands` in `js/config.js` (1,000 hands, a heads-up at 950). Every strategy stays open. The only paywall is continued play after those hands. The full game — continued play, the other rooms, every strategy, badges, coach, autoplay, and cosmetics — unlocks when a Stripe Checkout return lands on `/lab/welcome/?session_id=cs_...`, which sets `localStorage` key `wab-premium` and sends the player back to the table. Narration lines for Speechify’s John Davies voice are in `audio/narration/SCRIPT.md`, with a batch sheet at `audio/narration/lines.csv`. Drop each take in as `audio/narration/<id>.mp3`.

Restore a purchase by emailing hello@walkawaybaccarat.com from the address on the Stripe receipt. The table has a Restore purchase link.

```bash
node tools/check-play.cjs
```

- TODO: replace `book.url` with the live Amazon listing.
- Optional: set `stripe.walk71Url` to the monthly link plus `?prefilled_promo_code=WALK71` if the Stripe promotion code should be prefilled.
- TODO: verify Stripe for real. The table trusts a `cs_` session id in the browser only. A Cloudflare Worker should confirm the Checkout session with Stripe before the premium flag is honored, and the same worker should answer Restore purchase instead of the mailto. Until that exists, the unlock is client-side and restores go to hello@walkawaybaccarat.com.
