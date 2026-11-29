# Walk Away Baccarat

Static site for [walkawaybaccarat.com](https://walkawaybaccarat.com). Plain HTML, CSS, and JavaScript. The trip calculator deals an 8-deck shoe in the browser.

```bash
python3 -m http.server 8765
node tools/verify-sim.cjs --quick
node tools/check-try.cjs
```

Edit payment links, the book URL, and the contact mailbox in `js/config.js`. The homepage and `/lab/` waitlist posts to FormSubmit at `hello@walkawaybaccarat.com`.

- TODO: replace `book.url` with the live Amazon listing.
- Optional: set `stripe.walk71Url` to the monthly link plus `?prefilled_promo_code=WALK71` if the Stripe promotion code should be prefilled.
