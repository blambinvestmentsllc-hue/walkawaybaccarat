#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "try", "index.html"), "utf8");
const help = fs.readFileSync(path.join(__dirname, "..", "help", "index.html"), "utf8");
const anchors = [
  "leave-ahead",
  "deal",
  "house-edge",
  "streaks",
  "goals",
  "bankroll",
  "flat-banker",
  "martingale",
  "paroli",
  "fibonacci",
  "compare",
  "card",
  "time-cap",
  "plan"
];

let failed = false;
function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    failed = true;
  }
}

anchors.forEach((id) => {
  assert(html.includes('id="' + id + '"'), "missing anchor #" + id);
  assert(html.includes('href="#' + id + '"'), "missing link to #" + id);
});

const cardAt = html.indexOf('id="card"');
const signupAt = html.indexOf('id="signup"');
const bankrollAt = html.indexOf('id="bankroll"');
assert(bankrollAt > 0 && bankrollAt < cardAt, "calculator section should precede the card");
assert(signupAt > cardAt, "Strategy Lab buttons should follow the free practice, including #card");
assert(!/type="email"/i.test(html), "/try/ must not ask for an email");
assert(!/formspree/i.test(html), "/try/ must not include the waitlist");
assert(!/<form/i.test(html), "/try/ must not include a form");
assert(html.includes("WALK71"), "WALK71 should be on /try/");
assert(html.includes('data-cta="walk71"'), "monthly button missing");
assert(html.includes('data-cta="lifetime"'), "lifetime button missing");
assert(html.includes("1-800-GAMBLER"), "helpline missing on /try/");
assert(html.includes("21+"), "21+ missing on /try/");

assert(/mailto:/i.test(help), "/help/ needs a mailto link");
assert(!/<form/i.test(help), "/help/ must not include a form");
assert(help.includes("1-800-GAMBLER"), "helpline missing on /help/");

const home = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const lab = fs.readFileSync(path.join(__dirname, "..", "lab", "index.html"), "utf8");
const action = "https://formsubmit.co/hello@walkawaybaccarat.com";
[home, lab].forEach((page) => {
  assert(page.includes(action), "waitlist action");
  assert(page.includes('name="_subject" value="Walk Away Baccarat waitlist signup"'), "waitlist subject");
  assert(page.includes('name="_template" value="table"'), "waitlist template");
  assert(page.includes('name="_captcha" value="false"'), "waitlist captcha");
  assert(page.includes('name="_next" value="https://walkawaybaccarat.com/thanks/"'), "waitlist next");
  assert(page.includes('name="_honey"'), "waitlist honeypot");
});
assert(!/formspree|YOUR_FORM_ID/i.test(home + lab), "Formspree placeholder still present");
assert(!/formsubmit/i.test(html), "/try/ must not post to FormSubmit");

const thanks = fs.readFileSync(path.join(__dirname, "..", "thanks", "index.html"), "utf8");
assert(!/<form/i.test(thanks), "thanks page must not include a form");

const config = fs.readFileSync(path.join(__dirname, "..", "js", "config.js"), "utf8");
assert(config.includes("https://buy.stripe.com/cNieV6aQda793Hfgh2bjW06"), "monthly Stripe URL");
assert(config.includes("https://buy.stripe.com/fZudR2e2pcfhelT4ykbjW05"), "lifetime Stripe URL");
assert(config.includes(action), "config waitlist action");
assert(!/YOUR_FORM_ID|formspree/i.test(config), "config still mentions Formspree");
assert(fs.readFileSync(path.join(__dirname, "..", "CNAME"), "utf8").trim() === "walkawaybaccarat.com", "CNAME");

if (failed) process.exit(1);
console.log("try page anchors and ungated checks: ok");
