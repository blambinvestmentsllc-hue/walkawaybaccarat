/* Walk Away Baccarat — public site config.
   Change payment and book links here. js/cta.js copies them onto every
   [data-cta] control. Do not add real-money casino links. */
window.WAB_CONFIG = {
  brand: "Walk Away Baccarat",
  siteUrl: "https://walkawaybaccarat.com",
  trialCode: "WALK71",
  contactEmail: "hello@walkawaybaccarat.com",
  /* Free demo length. The heads-up fires 50 hands before this, the paywall at the end. */
  freeHands: 1000,
  /* Live sign-in host. No trailing slash. The demo still runs if this host is down. */
  auth: {
    api: "https://api.walkawaybaccarat.com"
  },
  /* Paste the Google web client id here. Leave it empty and the Google button stays hidden. */
  GOOGLE_CLIENT_ID: "",
  stripe: {
    monthlyUrl: "https://buy.stripe.com/cNieV6aQda793Hfgh2bjW06",
    lifetimeUrl: "https://buy.stripe.com/fZudR2e2pcfhelT4ykbjW05",
    /* WALK71 is typed on the monthly Stripe checkout ("Add promotion code").
       To prefill it later, set walk71Url to monthlyUrl + "?prefilled_promo_code=WALK71". */
    walk71Url: "https://buy.stripe.com/cNieV6aQda793Hfgh2bjW06",
    monthlyPrice: "$4.99/month",
    lifetimePrice: "$29.99 lifetime"
  },
  /* English pages read bookUrl. Spanish pages read bookUrlEs. */
  bookUrl: "https://www.amazon.com/dp/B0HVN41YV9",
  bookUrlEs: "https://www.amazon.com/dp/B0HVMTF8FG",
  book: {
    title: "Walk Away Baccarat",
    subtitle: "The Honest Strategy and Bankroll Playbook for Your Vegas or Macau Trip",
    release: "December 2026",
    url: "https://www.amazon.com/dp/B0HVN41YV9"
  },
  /* Homepage and /lab/ waitlist. /try/ has no form. */
  waitlist: {
    action: "https://formsubmit.co/hello@walkawaybaccarat.com",
    subject: "Walk Away Baccarat waitlist signup",
    template: "table",
    captcha: "false",
    next: "https://walkawaybaccarat.com/thanks/"
  }
};
