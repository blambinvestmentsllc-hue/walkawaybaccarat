#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error("FAIL:", msg);
  }
}

function req(url, opts) {
  return new Request(url, opts);
}

(async function () {
  const core = await import("../worker/src/auth-core.js");
  const kv = core.memoryKv();
  const mailbox = [];
  const env = {
    AUTH_KV: kv,
    SESSION_SECRET: "test-session-secret",
    STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
    SITE_URL: "http://127.0.0.1:8766",
    ALLOWED_ORIGINS: "http://127.0.0.1:8766,https://walkawaybaccarat.com,https://www.walkawaybaccarat.com",
    MAILER: async function (msg) { mailbox.push(msg); }
  };

  const banned = /sk_live_|rk_live_|whsec_[A-Za-z0-9]{8,}|re_[A-Za-z0-9]{8,}/;
  ["worker/src/auth-core.js", "worker/src/index.js", "worker/wrangler.toml", "js/auth.js", "js/config.js"].forEach(function (rel) {
    const text = fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
    assert(!banned.test(text), "no live secrets in " + rel);
  });

  const local = {
    wallet: 640,
    xp: 40,
    demoHands: 12,
    stats: { hands: 12 },
    mastery: { "flat-banker": { sessions: 2, walks: 1, quiz: false, challenge: false, tiers: { bronze: false } } }
  };
  let res = await core.handle(req("http://auth.test/auth/register", {
    method: "POST",
    headers: { Origin: "http://127.0.0.1:8766", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "Buyer@Example.com", password: "short" })
  }), env);
  assert(res.status === 400, "a short password is rejected");
  res = await core.handle(req("http://auth.test/auth/register", {
    method: "POST",
    headers: { Origin: "http://127.0.0.1:8766", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "Buyer@Example.com", password: "correct-horse", progress: local })
  }), env);
  assert(res.headers.get("Access-Control-Allow-Origin") === "http://127.0.0.1:8766", "cors allows the site");
  assert(res.headers.get("Access-Control-Allow-Credentials") === "true", "cors allows credentials");
  const verified = await res.json();
  assert(res.status === 200 && verified.token && verified.token.indexOf(".") > 0, "register sets a session");
  assert(verified.progress.demoHands === 12 && verified.progress.wallet === 640, "first sign-in keeps local progress");
  const cookie = res.headers.get("Set-Cookie") || "";
  assert(cookie.indexOf("HttpOnly") !== -1 && cookie.indexOf("Secure") !== -1 && cookie.indexOf("SameSite=None") !== -1, "session cookie is cross-site");
  res = await core.handle(req("http://auth.test/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "buyer@example.com", password: "wrong-password" })
  }), env);
  const bad = await res.json();
  assert(res.status === 401 && bad.message === "Wrong email or password", "a wrong password is generic");
  res = await core.handle(req("http://auth.test/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "buyer@example.com", password: "correct-horse" })
  }), env);
  assert(res.status === 200, "the right password signs in");

  const auth = { Authorization: "Bearer " + verified.token, Origin: "https://walkawaybaccarat.com" };
  res = await core.handle(req("http://auth.test/auth/me", { headers: auth }), env);
  const me = await res.json();
  assert(res.status === 200 && me.email === "buyer@example.com" && me.premium === false, "session reads the account");

  res = await core.handle(req("http://auth.test/progress", {
    method: "PUT",
    headers: Object.assign({ "Content-Type": "application/json" }, auth),
    body: JSON.stringify({
      progress: {
        wallet: 700,
        demoHands: 20,
        stats: { hands: 20 },
        mastery: { "flat-banker": { sessions: 5, walks: 1, quiz: true, tiers: { bronze: true } } }
      }
    })
  }), env);
  const synced = await res.json();
  assert(synced.progress.demoHands === 20, "hand count moves forward");
  assert(synced.progress.mastery["flat-banker"].tiers.bronze === true, "badge is kept");
  assert(synced.progress.mastery["flat-banker"].walks === 1, "walk count is kept");

  const tampered = verified.token.slice(0, -4) + "abcd";
  res = await core.handle(req("http://auth.test/auth/me", { headers: { Authorization: "Bearer " + tampered } }), env);
  assert(res.status === 401, "a bad signature is rejected");

  const secret = env.STRIPE_WEBHOOK_SECRET;
  async function postEvent(event, signature) {
    const payload = JSON.stringify(event);
    const t = Math.floor(Date.now() / 1000);
    const sig = signature || ("t=" + t + ",v1=" + await core.hmacHex(secret, t + "." + payload));
    return core.handle(req("http://auth.test/stripe/webhook", {
      method: "POST",
      headers: { "Stripe-Signature": sig, "Content-Type": "application/json" },
      body: payload
    }), env);
  }

  res = await postEvent({ id: "evt_bad", type: "checkout.session.completed", data: { object: {} } }, "t=1,v1=nope");
  assert(res.status === 400, "unsigned webhook is rejected");

  res = await postEvent({
    id: "evt_life",
    type: "checkout.session.completed",
    data: { object: {
      id: "cs_test_life",
      status: "complete",
      mode: "payment",
      payment_status: "paid",
      client_reference_id: "lifetime",
      customer: "cus_life",
      customer_details: { email: "buyer@example.com" }
    } }
  });
  assert(res.status === 200, "lifetime webhook accepted");
  res = await core.handle(req("http://auth.test/auth/me", { headers: auth }), env);
  let now = await res.json();
  assert(now.premium === true && now.plan === "lifetime", "lifetime is active");

  res = await postEvent({
    id: "evt_sub_dead",
    type: "customer.subscription.deleted",
    data: { object: { id: "sub_old", customer: "cus_life", status: "canceled" } }
  });
  assert(res.status === 200, "subscription delete accepted");
  res = await core.handle(req("http://auth.test/auth/me", { headers: auth }), env);
  now = await res.json();
  assert(now.premium === true && now.plan === "lifetime", "a canceled subscription does not remove lifetime");

  const trial = core.recordFromSession({
    status: "complete",
    mode: "subscription",
    payment_status: "no_payment_required",
    client_reference_id: "monthly",
    customer: "cus_trial",
    subscription: "sub_trial",
    customer_details: { email: "trial@example.com" }
  });
  assert(trial && trial.plan === "monthly" && trial.status === "active", "WALK71 zero-dollar checkout still unlocks the month");

  res = await postEvent({
    id: "evt_trial",
    type: "checkout.session.completed",
    data: { object: {
      status: "complete",
      mode: "subscription",
      payment_status: "no_payment_required",
      client_reference_id: "monthly",
      customer: "cus_trial",
      subscription: "sub_trial",
      customer_details: { email: "trial@example.com" }
    } }
  });
  assert(res.status === 200, "trial webhook accepted");

  res = await postEvent({
    id: "evt_cancel",
    type: "customer.subscription.deleted",
    data: { object: { id: "sub_trial", customer: "cus_trial", status: "canceled" } }
  });
  assert(res.status === 200, "monthly cancel accepted");

  const merged = core.mergeProgress(
    { demoHands: 4, wallet: 500, stats: { hands: 4 }, mastery: { flat: { sessions: 1, walks: 0, tiers: {} } } },
    { demoHands: 9, wallet: 800, stats: { hands: 9 }, mastery: { flat: { sessions: 5, walks: 3, quiz: true, tiers: { bronze: true, silver: true } } } }
  );
  assert(merged.demoHands === 9 && merged.wallet === 800, "the device with more hands keeps its bankroll");
  assert(merged.mastery.flat.tiers.silver === true && merged.mastery.flat.walks === 3, "badges merge");
  const nights = core.mergeProgress(
    { stats: { hands: 1 }, nights: [{ id: "same", at: 2, net: 10, hands: 4, ending: "goal", strategy: "flat-banker" }] },
    { stats: { hands: 2 }, nights: [{ id: "same", at: 2, net: 10, hands: 4, ending: "goal", strategy: "flat-banker" }, { id: "new", at: 3, net: -5, hands: 6, ending: "quit", strategy: "free" }] }
  );
  assert(nights.nights.length === 2 && nights.nights[0].id === "new", "nights merge by id without double-counting");

  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  jwk.kid = "test-key";
  jwk.alg = "RS256";
  jwk.use = "sig";
  function b64url(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let bin = "";
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }
  function jwtPart(obj) { return b64url(new TextEncoder().encode(JSON.stringify(obj))); }
  const gHeader = jwtPart({ alg: "RS256", kid: "test-key", typ: "JWT" });
  const gPayload = jwtPart({
    iss: "https://accounts.google.com",
    aud: "test-client.apps.googleusercontent.com",
    exp: Math.floor(Date.now() / 1000) + 600,
    email: "GoogleUser@Example.com",
    email_verified: true,
    sub: "sub-1"
  });
  const gSig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(gHeader + "." + gPayload));
  const googleJwt = gHeader + "." + gPayload + "." + b64url(gSig);
  const prevFetch = global.fetch;
  global.fetch = async function (url, opts) {
    const href = String(url);
    if (href.indexOf("googleapis.com/oauth2/v3/certs") !== -1) {
      return new Response(JSON.stringify({ keys: [jwk] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (href.indexOf("api.stripe.com/v1/checkout/sessions/") !== -1) {
      return new Response(JSON.stringify({
        id: "cs_test_newpayer1",
        status: "complete",
        mode: "subscription",
        payment_status: "no_payment_required",
        client_reference_id: "monthly",
        customer: "cus_new",
        customer_details: { email: "newpayer@example.com" }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return prevFetch(url, opts);
  };
  const gEnv = Object.assign({}, env, { GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com" });
  res = await core.handle(req("http://auth.test/auth/google", {
    method: "POST",
    headers: { Origin: "https://walkawaybaccarat.com", "Content-Type": "application/json" },
    body: JSON.stringify({ credential: googleJwt })
  }), gEnv);
  const goog = await res.json();
  assert(res.status === 200 && goog.email === "googleuser@example.com" && goog.token, "a verified Google id token signs in");
  assert((res.headers.get("Set-Cookie") || "").indexOf("SameSite=None") !== -1, "google sets the cross-site cookie");

  env.STRIPE_SECRET_KEY = "sk_test_placeholder";
  res = await core.handle(req("http://auth.test/billing/session?session_id=cs_test_newpayer1", {
    headers: { Origin: "https://walkawaybaccarat.com" }
  }), env);
  const bill = await res.json();
  assert(res.status === 200 && bill.premium === true && bill.email === "newpayer@example.com" && bill.token, "a paid checkout creates the member and the session");
  assert((res.headers.get("Set-Cookie") || "").indexOf("SameSite=None") !== -1, "checkout sets the session cookie");
  delete env.STRIPE_SECRET_KEY;
  global.fetch = prevFetch;

  res = await core.handle(req("http://auth.test/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "newpayer@example.com", password: "another-password" })
  }), env);
  const claimed = await res.json();
  assert(res.status === 409 && claimed.error === "nopassword" && /Forgot password/.test(claimed.message), "a checkout email sets a password from the reset flow");
  res = await core.handle(req("http://auth.test/auth/reset/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "nobody@example.com" })
  }), env);
  assert(res.status === 200 && mailbox.length === 0, "an unknown reset still answers 200");
  res = await core.handle(req("http://auth.test/auth/reset/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "newpayer@example.com" })
  }), env);
  assert(res.status === 200 && mailbox.length === 1 && /reset code: \d{6}/.test(mailbox[0].text), "a reset code is mailed");
  res = await core.handle(req("http://auth.test/auth/reset/finish", {
    method: "POST",
    headers: { Origin: "https://www.walkawaybaccarat.com", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "newpayer@example.com", code: mailbox[0].code, password: "fresh-password" })
  }), env);
  assert(res.status === 200 && (res.headers.get("Set-Cookie") || "").indexOf("SameSite=None") !== -1, "reset sets the password and the cookie");
  assert(res.headers.get("Access-Control-Allow-Origin") === "https://www.walkawaybaccarat.com", "cors allows www");
  for (let i = 0; i < 10; i++) {
    await core.handle(req("http://auth.test/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.9" },
      body: JSON.stringify({ email: "locked@example.com", password: "wrong-password" })
    }), env);
  }
  res = await core.handle(req("http://auth.test/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.9" },
    body: JSON.stringify({ email: "locked@example.com", password: "wrong-password" })
  }), env);
  assert(res.status === 429, "login is rate limited");

  const bare = Object.assign({}, env, { STRIPE_WEBHOOK_SECRET: "" });
  res = await core.handle(req("http://auth.test/stripe/webhook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}"
  }), bare);
  assert(res.status === 503, "webhook stays closed until the signing secret exists");

  if (failed) {
    console.error(failed + " failed");
    process.exit(1);
  }
  console.log("auth, password, and stripe entitlement: ok");
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
