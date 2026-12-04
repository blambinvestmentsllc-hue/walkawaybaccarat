/* Sign-in for Walk Away Baccarat.
   The 1,000-hand demo does not call this. When auth.api is empty, checkout on
   this device still unlocks through the existing local flag. */
(function (global) {
  "use strict";

  var TOKEN_KEY = "wab-session";
  var EMAIL_KEY = "wab-email";
  var ENT_KEY = "wab-entitlement";
  var syncTimer = 0;
  var applying = false;

  function cfg() {
    return global.WAB_CONFIG || {};
  }

  function api() {
    var auth = cfg().auth || {};
    var base = auth.api || "";
    if (!base && global.location) {
      var host = global.location.hostname;
      if (host === "127.0.0.1" || host === "localhost") {
        var q = new URLSearchParams(global.location.search).get("authapi");
        try {
          if (q) global.sessionStorage.setItem("wab-auth-api", q);
          else q = global.sessionStorage.getItem("wab-auth-api") || "";
        } catch (e) { q = q || ""; }
        if (q) base = q;
      }
    }
    base = String(base || "").replace(/\/$/, "");
    if (base && cfg().auth && !cfg().auth.api) cfg().auth.api = base;
    return base;
  }

  function token() {
    try { return global.localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }

  function setToken(value) {
    try {
      if (value) global.localStorage.setItem(TOKEN_KEY, value);
      else global.localStorage.removeItem(TOKEN_KEY);
    } catch (e) { /* private mode */ }
  }

  function writeEntitlement(row) {
    try {
      if (!row) global.localStorage.removeItem(ENT_KEY);
      else global.localStorage.setItem(ENT_KEY, JSON.stringify(row));
    } catch (e) { /* private mode */ }
  }

  function rememberEmail(email) {
    try {
      if (email) global.localStorage.setItem(EMAIL_KEY, email);
      else global.localStorage.removeItem(EMAIL_KEY);
    } catch (e) { /* private mode */ }
  }

  function email() {
    try { return global.localStorage.getItem(EMAIL_KEY) || ""; } catch (e) { return ""; }
  }

  function state() {
    var signed = !!token();
    var premium = false;
    try { premium = !!(global.WabProgress && global.WabProgress.isPremium()); } catch (e) { premium = false; }
    return { email: email(), signedIn: signed, premium: premium, configured: !!api() };
  }

  function stripeBase(kind) {
    var stripe = cfg().stripe || {};
    if (kind === "lifetime") return stripe.lifetimeUrl || "";
    return stripe.monthlyUrl || stripe.walk71Url || "";
  }

  function payLink(kind) {
    var base = stripeBase(kind);
    if (!base) return "#";
    var url;
    try { url = new URL(base); } catch (e) { return base; }
    url.searchParams.set("client_reference_id", kind === "lifetime" ? "lifetime" : "monthly");
    if (kind === "walk71") url.searchParams.set("prefilled_promo_code", cfg().trialCode || "WALK71");
    if (email()) url.searchParams.set("prefilled_email", email());
    return url.toString();
  }

  async function call(path, options) {
    var base = api();
    if (!base) {
      var missing = new Error("unconfigured");
      missing.code = "unconfigured";
      throw missing;
    }
    var opts = options || {};
    opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    if (token()) opts.headers.Authorization = "Bearer " + token();
    opts.credentials = "include";
    var res = await fetch(base + path, opts);
    var data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    data.status = res.status;
    return data;
  }

  function paint() {
    var st = state();
    var nodes = document.querySelectorAll(".js-signin");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = st.signedIn ? "Account" : "Sign in";
      nodes[i].setAttribute("href", "/account/");
    }
  }

  async function refresh() {
    if (!api() || !token()) {
      paint();
      return state();
    }
    try {
      var data = await call("/auth/me", { method: "GET" });
      if (data.status === 401) {
        setToken("");
      } else if (data.status === 200) {
        rememberEmail(data.email || "");
        writeEntitlement({
          checked: true,
          active: !!data.premium,
          email: data.email || "",
          plan: data.plan || "",
          exp: Date.now() + 12 * 60 * 60 * 1000
        });
      }
    } catch (e) { /* keep the local fallback while the server is unreachable */ }
    paint();
    return state();
  }

  function googleClientId() {
    var id = String((cfg().GOOGLE_CLIENT_ID || "")).trim();
    if (!id || id === "GOOGLE_CLIENT_ID") return "";
    return id;
  }

  function rememberSession(data) {
    if (data.token) setToken(data.token);
    rememberEmail(data.email || "");
    writeEntitlement({
      checked: true,
      active: !!data.premium,
      email: data.email || "",
      plan: data.plan || "",
      exp: Date.now() + 12 * 60 * 60 * 1000
    });
    if (data.progress && global.WabProgress) {
      applying = true;
      try { global.WabProgress.save(data.progress); } catch (e) { /* keep going */ }
      applying = false;
    }
    paint();
  }

  function localProgress() {
    try { return global.WabProgress ? global.WabProgress.load() : null; } catch (e) { return null; }
  }

  function authResult(data) {
    if (data.status === 200 && data.token) {
      rememberSession(data);
      return { ok: true, email: data.email, premium: !!data.premium };
    }
    if (data.status === 200 && data.ok) return { ok: true, email: data.email };
    if (data.status === 429) return { ok: false, error: "rate", message: data.message || "Too many tries. Wait a little, then try again." };
    if (data.error === "nopassword") return { ok: false, error: "nopassword", message: data.message || "Use Forgot password to set one." };
    if (data.error === "exists") return { ok: false, error: "exists", message: data.message || "That email already has a password. Sign in." };
    if (data.error === "password") return { ok: false, error: "password", message: data.message || "Use at least 8 characters." };
    if (data.status === 401) return { ok: false, error: "auth", message: data.message || "Wrong email or password" };
    if (data.code === "unconfigured" || data.status === 503) return { ok: false, error: "offline", message: "Sign-in is not connected yet. The free table still works." };
    return { ok: false, error: data.error || "fail", message: data.message || "That did not work. Try again." };
  }

  async function register(address, password) {
    var data = await call("/auth/register", { method: "POST", body: JSON.stringify({ email: address, password: password, progress: localProgress() }) });
    return authResult(data);
  }

  async function login(address, password) {
    var data = await call("/auth/login", { method: "POST", body: JSON.stringify({ email: address, password: password, progress: localProgress() }) });
    return authResult(data);
  }

  async function setPassword(password) {
    var data = await call("/auth/password", { method: "POST", body: JSON.stringify({ password: password }) });
    return authResult(data);
  }

  async function resetStart(address) {
    var data = await call("/auth/reset/start", { method: "POST", body: JSON.stringify({ email: address }) });
    if (data.status === 200) return { ok: true };
    return authResult(data);
  }

  async function resetFinish(address, digits, password) {
    var data = await call("/auth/reset/finish", { method: "POST", body: JSON.stringify({ email: address, code: digits, password: password, progress: localProgress() }) });
    return authResult(data);
  }

  var gisPromise = null;
  var gisReady = false;
  var googleWaiters = [];

  function loadGis() {
    if (gisPromise) return gisPromise;
    gisPromise = new Promise(function (resolve, reject) {
      if (global.google && global.google.accounts && global.google.accounts.id) { resolve(); return; }
      var s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("gis")); };
      document.head.appendChild(s);
    });
    return gisPromise;
  }

  async function google(credential) {
    var local = null;
    try { local = global.WabProgress ? global.WabProgress.load() : null; } catch (e) { local = null; }
    var data = await call("/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential: credential, progress: local })
    });
    if (data.status !== 200 || !data.token) return { ok: false, error: data.error || "google" };
    rememberSession(data);
    return { ok: true, email: data.email, premium: !!data.premium };
  }

  function renderGoogle(el, opts) {
    var id = googleClientId();
    opts = opts || {};
    if (!id || !el) return Promise.resolve(false);
    if (opts.onDone && googleWaiters.indexOf(opts.onDone) < 0) googleWaiters.push(opts.onDone);
    return loadGis().then(function () {
      if (!gisReady) {
        global.google.accounts.id.initialize({
          client_id: id,
          callback: function (resp) {
            if (!resp || !resp.credential) return;
            google(resp.credential).then(function (result) {
              googleWaiters.forEach(function (fn) { try { fn(result); } catch (e) { /* listener */ } });
            });
          },
          auto_select: false,
          cancel_on_tap_outside: true,
          context: "signin",
          itp_support: true
        });
        gisReady = true;
      }
      el.hidden = false;
      global.google.accounts.id.renderButton(el, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "pill",
        width: opts.width || 320,
        logo_alignment: "left"
      });
      if (opts.oneTap) global.google.accounts.id.prompt();
      return true;
    }).catch(function () { return false; });
  }

  async function verify(rawToken) {
    var local = null;
    try { local = global.WabProgress ? global.WabProgress.load() : null; } catch (e) { local = null; }
    var data = await call("/auth/verify", {
      method: "POST",
      body: JSON.stringify({ token: rawToken, progress: local })
    });
    if (data.status !== 200 || !data.token) return { ok: false, error: data.error || "token" };
    setToken(data.token);
    rememberEmail(data.email || "");
    writeEntitlement({
      checked: true,
      active: !!data.premium,
      email: data.email || "",
      plan: data.plan || "",
      exp: Date.now() + 12 * 60 * 60 * 1000
    });
    if (data.progress && global.WabProgress) {
      applying = true;
      try { global.WabProgress.save(data.progress); } catch (e) { /* keep going */ }
      applying = false;
    }
    paint();
    return { ok: true, email: data.email, premium: !!data.premium };
  }

  async function logout() {
    try { await call("/auth/logout", { method: "POST", body: "{}" }); } catch (e) { /* still clear the device */ }
    setToken("");
    writeEntitlement({ checked: true, active: false, exp: Date.now() + 60000 });
    paint();
  }

  async function confirmCheckout(sessionId) {
    if (!api()) return { ok: false, fallback: true, pending: true };
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 12000) : 0;
    try {
      var data = await call("/billing/session?session_id=" + encodeURIComponent(sessionId), {
        method: "GET",
        signal: ctrl ? ctrl.signal : undefined
      });
      clearTimeout(timer);
      if (data.status === 402 || data.status === 400) return { ok: false, definitive: true };
      if (!data.status || data.status >= 500) return { ok: false, fallback: true, pending: true };
      if (data.status === 200 && data.premium) {
        if (data.token) setToken(data.token);
        rememberEmail(data.email || email());
        writeEntitlement({
          checked: true,
          active: true,
          email: data.email || "",
          plan: data.plan || "",
          exp: Date.now() + 12 * 60 * 60 * 1000
        });
        return { ok: true, email: data.email, plan: data.plan, premium: true };
      }
      if (data.status === 200) {
        var paidState = data.payment_status || "";
        if (!paidState || paidState === "unpaid" || data.pending) return { ok: false, pending: true, fallback: true };
        return { ok: false, definitive: true };
      }
      return { ok: false, fallback: true, pending: true };
    } catch (e) {
      clearTimeout(timer);
      return { ok: false, fallback: true, pending: true };
    }
  }

  function onSave(progress) {
    if (applying || !api() || !token()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () {
      call("/progress", { method: "PUT", body: JSON.stringify({ progress: progress }) }).catch(function () {});
    }, 1200);
  }

  var ready = refresh();
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint);
    else paint();
  }

  global.WabAuth = {
    ready: ready,
    state: state,
    register: register,
    login: login,
    setPassword: setPassword,
    resetStart: resetStart,
    resetFinish: resetFinish,
    google: google,
    googleClientId: googleClientId,
    renderGoogle: renderGoogle,
    verify: verify,
    logout: logout,
    payLink: payLink,
    confirmCheckout: confirmCheckout,
    onSave: onSave,
    refresh: refresh
  };
})(typeof window !== "undefined" ? window : globalThis);
