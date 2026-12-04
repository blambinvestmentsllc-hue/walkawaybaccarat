/* Google sign-in, email codes, and Stripe entitlement for Walk Away Baccarat.
   Secrets stay in the Worker environment. This file has none. */

var CODE_TTL = 10 * 60;
var RESET_TTL = 15 * 60;
var PBKDF2_ITERS = 100000;
var SESSION_TTL = 30 * 24 * 60 * 60;
var CODE_ATTEMPTS = 5;
var jwksCache = { keys: null, at: 0 };
var ENTITLEMENT_KEYS = ["wallet", "xp", "demoHands", "demoWarned", "mastery", "stats", "achievements", "trip", "nights", "allTimePeak"];

function json(env, request, status, body, extra) {
  var headers = corsHeaders(request, env);
  headers["Content-Type"] = "application/json";
  if (extra) Object.keys(extra).forEach(function (k) { headers[k] = extra[k]; });
  return new Response(JSON.stringify(body), { status: status, headers: headers });
}

function corsHeaders(request, env) {
  var origin = request.headers.get("Origin") || "";
  var allowed = String(env.ALLOWED_ORIGINS || "https://walkawaybaccarat.com,https://www.walkawaybaccarat.com")
    .split(",").map(function (s) { return s.trim(); }).filter(Boolean);
  var headers = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store",
    "Vary": "Origin"
  };
  if (allowed.indexOf(origin) !== -1) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}

function sessionCookie(token, maxAge) {
  return "wab_session=" + (token || "") + "; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=" + maxAge;
}

function cookieValue(request, name) {
  var raw = request.headers.get("Cookie") || "";
  var parts = raw.split(";");
  var prefix = name + "=";
  for (var i = 0; i < parts.length; i++) {
    var bit = parts[i].trim();
    if (bit.indexOf(prefix) === 0) return decodeURIComponent(bit.slice(prefix.length));
  }
  return "";
}

function bytesToB64url(bytes) {
  var bin = "";
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function randomToken() {
  var bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToB64url(bytes);
}

function hex(buf) {
  var bytes = new Uint8Array(buf);
  var out = "";
  for (var i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

async function sha256hex(text) {
  var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return hex(buf);
}

async function hmacHex(secret, message) {
  var key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  var sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return hex(sig);
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  var out = 0;
  for (var i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

function normalizeEmail(value) {
  var email = String(value || "").trim().toLowerCase();
  if (email.length < 5 || email.length > 200) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "";
  return email;
}

function num(v) {
  var n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function sanitizeProgress(input) {
  var src = input && typeof input === "object" ? input : {};
  var out = {};
  ENTITLEMENT_KEYS.forEach(function (k) {
    if (src[k] != null) out[k] = src[k];
  });
  out.wallet = Math.max(0, Math.round(num(out.wallet || 500)));
  out.xp = Math.max(0, Math.round(num(out.xp)));
  out.demoHands = Math.max(0, Math.round(num(out.demoHands)));
  out.demoWarned = !!out.demoWarned;
  out.stats = out.stats && typeof out.stats === "object" ? out.stats : {};
  out.mastery = out.mastery && typeof out.mastery === "object" ? out.mastery : {};
  out.achievements = out.achievements && typeof out.achievements === "object" ? out.achievements : {};
  if (out.trip && typeof out.trip === "object") {
    out.trip = {
      date: String(out.trip.date || ""),
      bankroll: Math.max(0, Math.round(num(out.trip.bankroll))),
      unit: Math.max(0, Math.round(num(out.trip.unit))),
      strategy: String(out.trip.strategy || ""),
      goalPct: num(out.trip.goalPct) || 10,
      stopPct: num(out.trip.stopPct) || 50,
      perDay: Math.max(1, Math.min(2, Math.round(num(out.trip.perDay) || 1))),
      created: num(out.trip.created),
      updated: num(out.trip.updated)
    };
  } else delete out.trip;
  out.allTimePeak = Math.round(num(out.allTimePeak));
  out.nights = mergeNights(Array.isArray(src.nights) ? src.nights : [], []);
  return out;
}

function sanitizeNight(n) {
  if (!n || typeof n !== "object") return null;
  var id = String(n.id || "");
  if (!id) return null;
  var ending = n.ending === "goal" || n.ending === "stop" ? n.ending : "quit";
  return {
    id: id.slice(0, 40),
    at: num(n.at),
    net: Math.round(num(n.net)),
    hands: Math.max(0, Math.round(num(n.hands))),
    bestStreak: Math.max(0, Math.round(num(n.bestStreak))),
    biggestWin: Math.max(0, Math.round(num(n.biggestWin))),
    ending: ending,
    strategy: String(n.strategy || "").slice(0, 40)
  };
}

function mergeNights(a, b) {
  var map = {};
  (a || []).concat(b || []).forEach(function (n) {
    var row = sanitizeNight(n);
    if (!row) return;
    map[row.id] = row;
  });
  return Object.keys(map).map(function (k) { return map[k]; }).sort(function (x, y) { return y.at - x.at; }).slice(0, 200);
}

function mergeTrip(a, b) {
  if (!a || !a.date) return b && b.date ? b : null;
  if (!b || !b.date) return a;
  return num(a.updated) >= num(b.updated) ? a : b;
}

function mergeMastery(a, b) {
  var ids = {};
  Object.keys(a || {}).concat(Object.keys(b || {})).forEach(function (id) { ids[id] = true; });
  var out = {};
  Object.keys(ids).forEach(function (id) {
    var x = (a && a[id]) || {};
    var y = (b && b[id]) || {};
    var tiers = Object.assign({}, x.tiers || {}, y.tiers || {});
    Object.keys(tiers).forEach(function (t) { tiers[t] = !!(x.tiers && x.tiers[t]) || !!(y.tiers && y.tiers[t]); });
    out[id] = {
      sessions: Math.max(num(x.sessions), num(y.sessions)),
      walks: Math.max(num(x.walks), num(y.walks)),
      quiz: !!(x.quiz || y.quiz),
      challenge: !!(x.challenge || y.challenge),
      tiers: tiers
    };
  });
  return out;
}

function mergeStats(a, b) {
  var out = {};
  Object.keys(a || {}).concat(Object.keys(b || {})).forEach(function (k) {
    var x = a ? a[k] : 0;
    var y = b ? b[k] : 0;
    out[k] = typeof x === "number" || typeof y === "number" ? Math.max(num(x), num(y)) : (y == null ? x : y);
  });
  return out;
}

/* First sign-in unions the phone with the account. Later, the device that
   has played more hands keeps its bankroll. Badges and hand counts never shrink. */
function mergeProgress(server, local) {
  var s = server ? sanitizeProgress(server) : null;
  var l = local ? sanitizeProgress(local) : null;
  if (!s) return l || sanitizeProgress({});
  if (!l) return s;
  var localAhead = num(l.stats && l.stats.hands) > num(s.stats && s.stats.hands);
  return sanitizeProgress({
    wallet: localAhead || !server ? l.wallet : s.wallet,
    xp: Math.max(s.xp, l.xp),
    demoHands: Math.max(s.demoHands, l.demoHands),
    demoWarned: s.demoWarned || l.demoWarned,
    mastery: mergeMastery(s.mastery, l.mastery),
    stats: mergeStats(s.stats, l.stats),
    achievements: Object.assign({}, s.achievements, l.achievements),
    trip: mergeTrip(s.trip, l.trip),
    nights: mergeNights(s.nights, l.nights),
    allTimePeak: Math.max(num(s.allTimePeak), num(l.allTimePeak))
  });
}

function protectLifetime(current, next) {
  if (current && current.plan === "lifetime" && current.status === "active" && next.plan !== "lifetime") return current;
  return next;
}

function planFromSession(session) {
  var ref = session && session.client_reference_id;
  if (ref === "lifetime" || ref === "monthly") return ref;
  if (session && session.mode === "subscription") return "monthly";
  if (session && session.mode === "payment") return "lifetime";
  return "";
}

function sessionGrants(session) {
  if (!session) return false;
  var plan = planFromSession(session);
  if (!plan) return false;
  if (session.status && session.status !== "complete") return false;
  if (plan === "monthly") return session.payment_status === "paid" || session.payment_status === "no_payment_required";
  return session.payment_status === "paid";
}

function recordFromSession(session) {
  var email = normalizeEmail((session.customer_details && session.customer_details.email) || session.customer_email);
  var plan = planFromSession(session);
  if (!email || !plan || !sessionGrants(session)) return null;
  return {
    email: email,
    plan: plan,
    status: "active",
    customerId: session.customer || "",
    subscriptionId: session.subscription || "",
    updated: Date.now()
  };
}

async function verifyStripeSignature(secret, payload, header, nowMs) {
  if (!secret || !header || !payload) return false;
  var t = "";
  var v1 = [];
  String(header).split(",").forEach(function (part) {
    var i = part.indexOf("=");
    if (i < 1) return;
    var key = part.slice(0, i).trim();
    var val = part.slice(i + 1).trim();
    if (key === "t") t = val;
    if (key === "v1") v1.push(val);
  });
  if (!t || !v1.length) return false;
  var age = Math.abs((nowMs == null ? Date.now() : nowMs) / 1000 - Number(t));
  if (!Number.isFinite(age) || age > 300) return false;
  var expected = await hmacHex(secret, t + "." + payload);
  return v1.some(function (sig) { return safeEqual(sig, expected); });
}

function kvApi(env) {
  var binding = env.AUTH_KV;
  return {
    get: function (key) { return binding.get(key); },
    put: function (key, value, ttl) {
      return ttl ? binding.put(key, value, { expirationTtl: ttl }) : binding.put(key, value);
    },
    del: function (key) { return binding.delete(key); }
  };
}

async function readPaid(kv, email) {
  var raw = await kv.get("paid:" + email);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

async function writePaid(kv, record) {
  await kv.put("paid:" + record.email, JSON.stringify(record));
  if (record.customerId) await kv.put("cust:" + record.customerId, record.email);
}

function isActive(record) {
  return !!(record && record.status === "active" && (record.plan === "lifetime" || record.plan === "monthly"));
}

async function openSessionToken(env, token) {
  var i = String(token || "").lastIndexOf(".");
  if (i < 10 || !env.SESSION_SECRET) return "";
  var sid = token.slice(0, i);
  var sig = token.slice(i + 1);
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(sid)) return "";
  var expected = await hmacHex(env.SESSION_SECRET, sid);
  if (!safeEqual(sig, expected)) return "";
  return sid;
}

async function sessionUser(request, env, kv) {
  var header = request.headers.get("Authorization") || "";
  var match = /^Bearer\s+(\S+)$/.exec(header);
  var presented = match ? match[1] : cookieValue(request, "wab_session");
  if (!presented) return null;
  var sid = await openSessionToken(env, presented);
  if (!sid) return null;
  var raw = await kv.get("sess:" + sid);
  if (!raw) return null;
  try {
    var data = JSON.parse(raw);
    if (!data.email || !data.exp || data.exp < Date.now()) return null;
    return { token: sid, email: data.email };
  } catch (e) { return null; }
}

async function sendCode(env, email, code, kind) {
  var text = "Your Walk Away Baccarat " + (kind || "code") + ": " + code;
  if (typeof env.MAILER === "function") return env.MAILER({ email: email, code: code, text: text });
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    var err = new Error("unconfigured");
    err.code = "unconfigured";
    throw err;
  }
  var res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [email],
      subject: "Your Walk Away Baccarat code",
      text: text
    })
  });
  if (!res.ok) {
    var err2 = new Error("mail");
    err2.code = "mail";
    throw err2;
  }
}

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
}

async function rateOk(kv, bucket, limit, ttl) {
  var key = "rate:" + bucket;
  var raw = await kv.get(key);
  var count = raw ? Number(raw) : 0;
  if (count >= (limit || 5)) return false;
  await kv.put(key, String(count + 1), ttl || 3600);
  return true;
}

function b64(bytes) {
  var bin = "";
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64bytes(text) {
  var bin = atob(text);
  var out = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pbkdf2(password, salt, iterations) {
  var key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  var bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    hash: "SHA-256",
    salt: salt,
    iterations: iterations || PBKDF2_ITERS
  }, key, 256);
  return new Uint8Array(bits);
}

async function hashPassword(password) {
  var salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  var hash = await pbkdf2(password, salt, PBKDF2_ITERS);
  return { salt: b64(salt), hash: b64(hash), iterations: PBKDF2_ITERS };
}

async function passwordMatches(password, user) {
  var salt = user && user.salt ? b64bytes(user.salt) : new Uint8Array(16);
  if (!(user && user.salt)) salt[0] = 7;
  var computed = b64(await pbkdf2(password, salt, (user && user.iterations) || PBKDF2_ITERS));
  var expected = user && user.hash && user.hash.length === computed.length ? user.hash : computed.slice(0, -1) + (computed.slice(-1) === "A" ? "B" : "A");
  var match = safeEqual(computed, expected);
  return !!(user && user.hash && user.salt) && match;
}

async function readUser(kv, email) {
  var raw = await kv.get("user:" + email);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

async function writeUser(kv, email, patch) {
  var cur = (await readUser(kv, email)) || { email: email };
  Object.keys(patch || {}).forEach(function (k) { cur[k] = patch[k]; });
  cur.email = email;
  await kv.put("user:" + email, JSON.stringify(cur));
  return cur;
}

function passwordOk(password) {
  return typeof password === "string" && password.length >= 8;
}

function siteBase(env) {
  return String(env.SITE_URL || "https://walkawaybaccarat.com").replace(/\/$/, "");
}

async function createSession(env, kv, email) {
  if (!env.SESSION_SECRET) {
    var err = new Error("unconfigured");
    err.code = "unconfigured";
    throw err;
  }
  var sid = randomToken();
  var data = { email: email, exp: Date.now() + SESSION_TTL * 1000 };
  await kv.put("sess:" + sid, JSON.stringify(data), SESSION_TTL);
  var sig = await hmacHex(env.SESSION_SECRET, sid);
  return sid + "." + sig;
}

async function publicUser(kv, email) {
  var paid = await readPaid(kv, email);
  return { email: email, premium: isActive(paid), plan: paid ? paid.plan : "", status: paid ? paid.status : "" };
}

async function handle(request, env) {
  var url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });
  var kv = kvApi(env);
  try {
    if (url.pathname === "/health" && request.method === "GET") {
      return json(env, request, 200, {
        ok: true,
        mail: !!(env.RESEND_API_KEY && env.MAIL_FROM) || typeof env.MAILER === "function",
        stripe: !!env.STRIPE_SECRET_KEY,
        webhook: !!env.STRIPE_WEBHOOK_SECRET
      });
    }
    if (url.pathname === "/auth/register" && request.method === "POST") return registerAuth(request, env, kv);
    if (url.pathname === "/auth/login" && request.method === "POST") return loginAuth(request, env, kv);
    if (url.pathname === "/auth/password" && request.method === "POST") return setPassword(request, env, kv);
    if (url.pathname === "/auth/reset/start" && request.method === "POST") return resetStart(request, env, kv);
    if (url.pathname === "/auth/reset/finish" && request.method === "POST") return resetFinish(request, env, kv);
    if (url.pathname === "/auth/google" && request.method === "POST") return googleAuth(request, env, kv);
    if (url.pathname === "/auth/me" && request.method === "GET") return me(request, env, kv);
    if (url.pathname === "/auth/logout" && request.method === "POST") return logout(request, env, kv);
    if (url.pathname === "/billing/session" && request.method === "GET") return billingSession(request, env, kv, url);
    if (url.pathname === "/stripe/webhook" && request.method === "POST") return webhook(request, env, kv);
    if (url.pathname === "/progress" && request.method === "GET") return getProgress(request, env, kv);
    if (url.pathname === "/progress" && request.method === "PUT") return putProgress(request, env, kv);
    /* TODO: global daily-shoe leaderboard. Scores are local until this stores them. */
    if (url.pathname === "/leaderboard/daily" && request.method === "GET") {
      return json(env, request, 501, { error: "leaderboard_pending" });
    }
    return json(env, request, 404, { error: "not-found" });
  } catch (e) {
    if (e && e.code === "unconfigured") return json(env, request, 503, { error: "unconfigured" });
    if (e && e.code === "too-large") return json(env, request, 413, { error: "too-large" });
    return json(env, request, 500, { error: "server" });
  }
}

function sixDigit() {
  var n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, "0");
}

async function openSession(env, request, kv, email, progress) {
  var session = await createSession(env, kv, email);
  var stored = await kv.get("prog:" + email);
  var serverProg = stored ? JSON.parse(stored) : null;
  var merged = mergeProgress(serverProg, progress);
  await kv.put("prog:" + email, JSON.stringify(merged));
  var user = await publicUser(kv, email);
  return json(env, request, 200, {
    token: session,
    email: user.email,
    premium: user.premium,
    plan: user.plan,
    progress: merged
  }, { "Set-Cookie": sessionCookie(session, SESSION_TTL) });
}

async function takeCode(kv, key, email, code) {
  if (!email || !/^\d{6}$/.test(code)) return false;
  var raw = await kv.get(key);
  if (!raw) return false;
  var row;
  try { row = JSON.parse(raw); } catch (e) { return false; }
  if (!row || row.attempts >= CODE_ATTEMPTS || !row.exp || row.exp < Date.now()) {
    await kv.del(key);
    return false;
  }
  var hash = await sha256hex(email + ":" + code);
  if (!safeEqual(hash, row.hash || "")) {
    row.attempts += 1;
    if (row.attempts >= CODE_ATTEMPTS) await kv.del(key);
    else await kv.put(key, JSON.stringify(row), Math.max(60, Math.ceil((row.exp - Date.now()) / 1000)));
    return false;
  }
  await kv.del(key);
  return true;
}

async function registerAuth(request, env, kv) {
  var body = await readJson(request);
  var email = normalizeEmail(body && body.email);
  var password = String(body && body.password || "");
  if (!email) return json(env, request, 400, { error: "email" });
  if (!passwordOk(password)) return json(env, request, 400, { error: "password", message: "Use at least 8 characters." });
  var existing = await readUser(kv, email);
  var paid = await readPaid(kv, email);
  if (existing && existing.hash) return json(env, request, 409, { error: "exists", message: "That email already has a password. Sign in." });
  if (existing || paid) return json(env, request, 409, { error: "nopassword", message: "This email already has a purchase. Use Forgot password to set one." });
  var cred = await hashPassword(password);
  await writeUser(kv, email, cred);
  return openSession(env, request, kv, email, body.progress);
}

async function loginAuth(request, env, kv) {
  var body = await readJson(request);
  var email = normalizeEmail(body && body.email);
  var password = String(body && body.password || "");
  if (!email || !password) return json(env, request, 401, { error: "auth", message: "Wrong email or password" });
  if (!(await rateOk(kv, "login-email:" + email, 10, 15 * 60))) return json(env, request, 429, { error: "rate", message: "Too many tries. Wait a little, then try again." });
  if (!(await rateOk(kv, "login-ip:" + clientIp(request), 10, 15 * 60))) return json(env, request, 429, { error: "rate", message: "Too many tries. Wait a little, then try again." });
  var user = email ? await readUser(kv, email) : null;
  var ok = await passwordMatches(password, user);
  if (!ok) return json(env, request, 401, { error: "auth", message: "Wrong email or password" });
  return openSession(env, request, kv, email, body.progress);
}

async function setPassword(request, env, kv) {
  var session = await sessionUser(request, env, kv);
  if (!session) return json(env, request, 401, { error: "auth" });
  var body = await readJson(request);
  var password = String(body && body.password || "");
  if (!passwordOk(password)) return json(env, request, 400, { error: "password", message: "Use at least 8 characters." });
  var cred = await hashPassword(password);
  await writeUser(kv, session.email, cred);
  return json(env, request, 200, { ok: true, email: session.email });
}

async function resetStart(request, env, kv) {
  var body = await readJson(request);
  var email = normalizeEmail(body && body.email);
  if (email && await rateOk(kv, "reset-email:" + email, 5, 3600) && await rateOk(kv, "reset-ip:" + clientIp(request), 5, 3600)) {
    var known = await readUser(kv, email) || await readPaid(kv, email);
    if (known) {
      var code = sixDigit();
      var hash = await sha256hex(email + ":" + code);
      await kv.put("reset:" + email, JSON.stringify({ hash: hash, attempts: 0, exp: Date.now() + RESET_TTL * 1000 }), RESET_TTL);
      try { await sendCode(env, email, code, "reset code"); } catch (e) { await kv.del("reset:" + email); }
    }
  }
  return json(env, request, 200, { ok: true });
}

async function resetFinish(request, env, kv) {
  var body = await readJson(request);
  var email = normalizeEmail(body && body.email);
  var code = String(body && body.code || "").replace(/\D/g, "");
  var password = String(body && body.password || "");
  if (!passwordOk(password)) return json(env, request, 400, { error: "password", message: "Use at least 8 characters." });
  if (!(await takeCode(kv, "reset:" + email, email, code))) return json(env, request, 400, { error: "code", message: "That code did not match." });
  var cred = await hashPassword(password);
  await writeUser(kv, email, cred);
  return openSession(env, request, kv, email, body.progress);
}

function b64urlToBytes(text) {
  var s = String(text || "").replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  var bin = atob(s);
  var out = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlToJson(text) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(text)));
}

async function googleCerts() {
  var now = Date.now();
  if (jwksCache.keys && now - jwksCache.at < 60 * 60 * 1000) return jwksCache.keys;
  var res = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!res.ok) {
    var err = new Error("jwks");
    err.code = "jwks";
    throw err;
  }
  var body = await res.json();
  jwksCache = { keys: body.keys || [], at: now };
  return jwksCache.keys;
}

async function verifyGoogleCredential(credential, clientId) {
  var parts = String(credential || "").split(".");
  if (parts.length !== 3 || !clientId) return null;
  var header;
  var payload;
  try {
    header = b64urlToJson(parts[0]);
    payload = b64urlToJson(parts[1]);
  } catch (e) { return null; }
  if (!header || header.alg !== "RS256" || !header.kid) return null;
  var keys = await googleCerts();
  var jwk = null;
  var i;
  for (i = 0; i < keys.length; i++) if (keys[i].kid === header.kid) jwk = keys[i];
  if (!jwk) {
    jwksCache.at = 0;
    keys = await googleCerts();
    for (i = 0; i < keys.length; i++) if (keys[i].kid === header.kid) jwk = keys[i];
  }
  if (!jwk) return null;
  var key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  var valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!valid) return null;
  var issOk = payload.iss === "accounts.google.com" || payload.iss === "https://accounts.google.com";
  if (!issOk || payload.aud !== clientId) return null;
  if (!payload.exp || Number(payload.exp) * 1000 < Date.now()) return null;
  if (payload.email_verified !== true && payload.email_verified !== "true") return null;
  var email = normalizeEmail(payload.email);
  if (!email) return null;
  return email;
}

async function googleAuth(request, env, kv) {
  if (!env.GOOGLE_CLIENT_ID) return json(env, request, 503, { error: "unconfigured" });
  var body = await readJson(request);
  var email;
  try {
    email = await verifyGoogleCredential(body && body.credential, env.GOOGLE_CLIENT_ID);
  } catch (e) {
    return json(env, request, 503, { error: "google" });
  }
  if (!email) return json(env, request, 401, { error: "google" });
  return openSession(env, request, kv, email, body.progress);
}

async function me(request, env, kv) {
  var user = await sessionUser(request, env, kv);
  if (!user) return json(env, request, 401, { error: "auth" });
  var pub = await publicUser(kv, user.email);
  var stored = await kv.get("prog:" + user.email);
  return json(env, request, 200, {
    email: pub.email,
    premium: pub.premium,
    plan: pub.plan,
    progress: stored ? JSON.parse(stored) : null
  });
}

async function logout(request, env, kv) {
  var user = await sessionUser(request, env, kv);
  if (user) await kv.del("sess:" + user.token);
  return json(env, request, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
}

async function getProgress(request, env, kv) {
  var user = await sessionUser(request, env, kv);
  if (!user) return json(env, request, 401, { error: "auth" });
  var stored = await kv.get("prog:" + user.email);
  return json(env, request, 200, { progress: stored ? JSON.parse(stored) : null });
}

async function putProgress(request, env, kv) {
  var user = await sessionUser(request, env, kv);
  if (!user) return json(env, request, 401, { error: "auth" });
  var body = await readJson(request);
  var stored = await kv.get("prog:" + user.email);
  var merged = mergeProgress(stored ? JSON.parse(stored) : null, body && body.progress);
  await kv.put("prog:" + user.email, JSON.stringify(merged));
  return json(env, request, 200, { progress: merged });
}

async function billingSession(request, env, kv, url) {
  var id = url.searchParams.get("session_id") || "";
  if (!/^cs_[A-Za-z0-9_]{6,}$/.test(id)) return json(env, request, 400, { error: "session" });
  if (!env.STRIPE_SECRET_KEY) return json(env, request, 503, { error: "unconfigured" });
  var res = await fetch("https://api.stripe.com/v1/checkout/sessions/" + encodeURIComponent(id), {
    headers: { Authorization: "Bearer " + env.STRIPE_SECRET_KEY }
  });
  if (!res.ok) return json(env, request, 402, { error: "stripe" });
  var session = await res.json();
  var paymentStatus = session.payment_status || "";
  var record = recordFromSession(session);
  if (!record) {
    return json(env, request, 200, {
      ok: true,
      premium: false,
      payment_status: paymentStatus,
      pending: paymentStatus === "unpaid" || paymentStatus === "",
      checkout_status: session.status || ""
    });
  }
  var current = await readPaid(kv, record.email);
  record = protectLifetime(current, record);
  await writePaid(kv, record);
  var active = isActive(record);
  var token = "";
  var extra = null;
  if (active) {
    var prior = await kv.get("prog:" + record.email);
    if (!prior) await kv.put("prog:" + record.email, JSON.stringify(sanitizeProgress({})));
    if (!(await readUser(kv, record.email))) await writeUser(kv, record.email, { email: record.email });
    token = await createSession(env, kv, record.email);
    extra = { "Set-Cookie": sessionCookie(token, SESSION_TTL) };
  }
  return json(env, request, 200, {
    ok: true,
    premium: active,
    email: record.email,
    plan: record.plan,
    payment_status: paymentStatus,
    pending: false,
    token: token
  }, extra);
}

async function webhook(request, env, kv) {
  if (!env.STRIPE_WEBHOOK_SECRET) return json(env, request, 503, { error: "unconfigured" });
  var payload = await request.text();
  var ok = await verifyStripeSignature(env.STRIPE_WEBHOOK_SECRET, payload, request.headers.get("Stripe-Signature") || "", Date.now());
  if (!ok) return json(env, request, 400, { error: "signature" });
  var event;
  try { event = JSON.parse(payload); } catch (e) { return json(env, request, 400, { error: "json" }); }
  if (event.id) {
    var seen = await kv.get("evt:" + event.id);
    if (seen) return json(env, request, 200, { ok: true, duplicate: true });
    await kv.put("evt:" + event.id, "1", 172800);
  }
  await applyEvent(kv, event);
  return json(env, request, 200, { ok: true });
}

async function applyEvent(kv, event) {
  var obj = event.data && event.data.object;
  if (!obj) return;
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    var record = recordFromSession(obj);
    if (!record) return;
    var current = await readPaid(kv, record.email);
    await writePaid(kv, protectLifetime(current, record));
    return;
  }
  if (event.type !== "customer.subscription.updated" && event.type !== "customer.subscription.deleted") return;
  var email = obj.customer ? await kv.get("cust:" + obj.customer) : "";
  if (!email) return;
  var paid = await readPaid(kv, email);
  if (!paid) return;
  if (paid.plan === "lifetime" && paid.status === "active") return;
  var status = event.type === "customer.subscription.deleted" || (obj.status !== "active" && obj.status !== "trialing")
    ? "inactive" : "active";
  paid.status = status;
  paid.plan = "monthly";
  paid.subscriptionId = obj.id || paid.subscriptionId;
  paid.updated = Date.now();
  await writePaid(kv, paid);
}

async function readJson(request) {
  var text = await request.text();
  if (text.length > 100000) {
    var err = new Error("too-large");
    err.code = "too-large";
    throw err;
  }
  if (!text) return {};
  return JSON.parse(text);
}

function memoryKv() {
  var map = new Map();
  return {
    get: async function (key) {
      var row = map.get(key);
      if (!row) return null;
      if (row.exp && row.exp < Date.now()) { map.delete(key); return null; }
      return row.value;
    },
    put: async function (key, value, opts) {
      var ttl = opts && opts.expirationTtl;
      map.set(key, { value: value, exp: ttl ? Date.now() + ttl * 1000 : 0 });
    },
    delete: async function (key) { map.delete(key); }
  };
}

export { handle, mergeProgress, verifyStripeSignature, recordFromSession, applyEvent, memoryKv, hmacHex };

export default {
  async fetch(request, env) {
    return handle(request, env);
  }
};
