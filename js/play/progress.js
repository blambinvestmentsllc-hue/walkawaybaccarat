/* Career, mastery, daily chips, and local save for Walk Away Baccarat.
   Play money only. A completed checkout stored on this device unlocks
   immediately. A confirmed membership does too. A failed billing check
   never takes that unlock away. */
(function (global) {
  "use strict";

  var E = typeof require !== "undefined" ? require("./engine.js") : global.WabEngine;
  var KEY = "wab-play-v1";
  var pendingGrant = [];
  var PREMIUM_KEY = "wab-premium";
  var CHECKOUT_GRACE = 24 * 60 * 60 * 1000;
  var DAILY_CAP = 1000;

  var ACHIEVEMENTS = [
    { id: "first-deal", name: "First Hand", text: "Deal a hand.", test: function (p) { return p.stats.hands >= 1; } },
    { id: "shoe", name: "Full Shoe", text: "See a shoe through to the cut card.", test: function (p) { return p.stats.shoes >= 1; } },
    { id: "pig", name: "Ka-boink", text: "Pop the streak pig.", test: function (p) { return p.stats.pigPops >= 1; } },
    { id: "dragon", name: "Dragon", text: "Win a Dragon 7.", test: function (p) { return p.stats.dragons >= 1; } },
    { id: "panda", name: "Panda", text: "Win a Panda 8.", test: function (p) { return p.stats.pandas >= 1; } },
    { id: "tie", name: "The Push", text: "Win a Tie bet.", test: function (p) { return p.stats.ties >= 1; } },
    { id: "walker", name: "Walked", text: "Leave at your win goal.", test: function (p) { return p.stats.walks >= 1; } },
    { id: "streak", name: "Five Straight", text: "Win five main bets in a row.", test: function (p) { return p.stats.streakBest >= 5; } },
    { id: "level5", name: "Regular", text: "Reach level 5.", test: function (p) { return levelInfo(p.xp).level >= 5; } },
    { id: "squeeze", name: "The Squeeze", text: "Squeeze a deciding card.", test: function (p) { return p.stats.squeezes >= 1; } },
    { id: "daily3", name: "Three Mornings", text: "Claim the daily chips three times.", test: function (p) { return p.stats.dailies >= 3; } },
    { id: "natural", name: "Natural", text: "Win a natural 8 or 9.", test: function (p) { return p.stats.naturals >= 1; } },
    { id: "master", name: "Mastered", text: "Earn a Master badge.", test: function (p) { return hasMaster(p); } }
  ];

  var COSMETICS = {
    felt: [
      { id: "classic", name: "Vegas Green", free: true },
      { id: "boardwalk", name: "Boardwalk", casino: "atlantic" },
      { id: "marina", name: "Marina", casino: "singapore" },
      { id: "imperial", name: "Imperial", casino: "macau" },
      { id: "salon", name: "Salon", casino: "montecarlo" }
    ],
    back: [
      { id: "burgundy", name: "Burgundy", free: true },
      { id: "goldcrest", name: "Gold Crest", level: 3 },
      { id: "jade", name: "Jade", level: 6 },
      { id: "pearl", name: "Pearl", premium: true }
    ],
    chips: [
      { id: "classic", name: "House", free: true },
      { id: "sunset", name: "Sunset", level: 2 },
      { id: "ivory", name: "Ivory", level: 5 },
      { id: "royal", name: "Royal", premium: true }
    ]
  };

  var CHALLENGES = [
    { id: "walk", name: "Leave on time", text: "Walk away at your win goal." },
    { id: "natural", name: "A natural", text: "Win a natural 8 or 9." },
    { id: "pig", name: "Feed the pig", text: "Get a running count right." },
    { id: "side", name: "A side bet", text: "Win Dragon 7 or Panda 8." },
    { id: "round", name: "Close a round", text: "Finish one winning round on Brad's system." },
    { id: "hands", name: "Twenty clean", text: "Play 20 coach-verified hands." },
    { id: "stop", name: "Honor the stop", text: "Leave when the stop-loss hits." }
  ];

  function todayKey(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }

  function blankMastery() {
    var out = {};
    E.SYSTEMS.forEach(function (s) {
      out[s.id] = { sessions: 0, walks: 0, quiz: false, challenge: false, tiers: {} };
    });
    return out;
  }

  function fresh(store) {
    return {
      v: 1,
      wallet: 500,
      xp: 0,
      pigPopped: 0,
      pigStreak: 0,
      stats: {
        hands: 0, wins: 0, losses: 0, walks: 0, stops: 0, busts: 0,
        dragons: 0, pandas: 0, ties: 0, streakBest: 0, sessions: 0,
        shoes: 0, squeezes: 0, dailies: 0, correctCounts: 0, pigPops: 0, naturals: 0
      },
      achievements: {},
      mastery: blankMastery(),
      daily: { date: todayKey(), claimed: false, granted: 0, challengeDone: false },
      cosmetics: { felt: "classic", back: "burgundy", chips: "classic" },
      settings: { sfx: true, music: true, haptics: true, coach: true, count: false },
      seenWelcome: false,
      lastCasino: "vegas",
      lastSystem: "free",
      demoHands: 0,
      demoWarned: false,
      pigPot: 0,
      demoWheelUsed: false,
      loginStreak: 1,
      lastLogin: "",
      wheelDate: "",
      history: [],
      nights: [],
      allTimePeak: 0,
      live: null
    };
  }

  function memoryStore() {
    var mem = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function (k, v) { mem[k] = String(v); },
      removeItem: function (k) { delete mem[k]; }
    };
  }

  function ls() {
    var box = global.localStorage;
    if (!box) throw new Error("localStorage is not available");
    return box;
  }

  function withStore(store, fn) {
    var prev = global.localStorage;
    if (store) global.localStorage = store;
    try { return fn(); }
    finally { if (store) global.localStorage = prev; }
  }

  function load(store) {
    return withStore(store, function () {
      var p = fresh();
      try {
        var raw = ls().getItem(KEY);
        if (raw) {
          var saved = JSON.parse(raw);
          Object.keys(saved).forEach(function (k) { p[k] = saved[k]; });
          p.stats = Object.assign(fresh().stats, saved.stats || {});
          p.settings = Object.assign(fresh().settings, saved.settings || {});
          p.cosmetics = Object.assign(fresh().cosmetics, saved.cosmetics || {});
          p.mastery = Object.assign(blankMastery(), saved.mastery || {});
          E.SYSTEMS.forEach(function (s) {
            p.mastery[s.id] = Object.assign({ sessions: 0, walks: 0, quiz: false, challenge: false, tiers: {} }, p.mastery[s.id] || {});
          });
          var earned = [];
          E.SYSTEMS.forEach(function (s) {
            if (s.kind === "free") return;
            freshlyEarned(p.mastery[s.id]).forEach(function (tier) {
              earned.push({ systemId: s.id, tier: tier });
            });
          });
          pendingGrant = earned;
          if (earned.length) save(p);
        } else pendingGrant = [];
      } catch (e) { /* keep fresh */ }
      rollDaily(p);
      return p;
    });
  }

  function save(p, store) {
    return withStore(store, function () {
      try { ls().setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode */ }
      if (!store && global.WabAuth && typeof global.WabAuth.onSave === "function") {
        try { global.WabAuth.onSave(p); } catch (e2) { /* sync is best-effort */ }
      }
      return p;
    });
  }

  function authConfigured() {
    var cfg = global.WAB_CONFIG;
    return !!(cfg && cfg.auth && cfg.auth.api);
  }

  function readPremium(store) {
    return withStore(store, function () {
      try {
        var raw = ls().getItem(PREMIUM_KEY);
        if (!raw) return null;
        var o = JSON.parse(raw);
        if (!o || typeof o.sessionId !== "string" || !/^cs_[A-Za-z0-9_]{6,}$/.test(o.sessionId)) return null;
        return o;
      } catch (e) { return null; }
    });
  }

  function legacyPremium() {
    var o = readPremium();
    if (!o) return false;
    if (o.confirmed) return true;
    if (!o.at || Date.now() - Number(o.at) > CHECKOUT_GRACE) return false;
    return true;
  }

  function serverPremium() {
    try {
      var raw = ls().getItem("wab-entitlement");
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.checked) return null;
      if (o.exp && o.exp < Date.now()) return null;
      return !!o.active;
    } catch (e) { return null; }
  }

  function isPremium(store) {
    return withStore(store, function () {
      if (legacyPremium()) return true;
      if (!authConfigured()) return false;
      return serverPremium() === true;
    });
  }

  function grantPremium(sessionId, store) {
    if (!/^cs_[A-Za-z0-9_]{6,}$/.test(sessionId || "")) return false;
    return withStore(store, function () {
      var prev = readPremium();
      var same = prev && prev.sessionId === sessionId && prev.confirmed;
      ls().setItem(PREMIUM_KEY, JSON.stringify({
        sessionId: sessionId,
        at: same ? prev.at : Date.now(),
        source: "stripe-checkout",
        confirmed: !!same
      }));
      return true;
    });
  }

  /* keep: still unlocked. confirm: billing proved the payment. clear: take the local flag away. */
  function settleLocalCheckout(result, store, now) {
    var clock = now || Date.now();
    return withStore(store, function () {
      var o = readPremium();
      if (!o) return "none";
      var answer = result || {};
      if (o.confirmed || serverPremium() === true) {
        if (answer.premium && !o.confirmed) {
          o.confirmed = true;
          ls().setItem(PREMIUM_KEY, JSON.stringify(o));
        } else if (answer.definitive && !o.confirmed && serverPremium() === true) {
          ls().removeItem(PREMIUM_KEY);
        }
        return "keep";
      }
      if (answer.premium) {
        o.confirmed = true;
        ls().setItem(PREMIUM_KEY, JSON.stringify(o));
        return "confirm";
      }
      var expired = !o.at || clock - Number(o.at) > CHECKOUT_GRACE;
      if (answer.definitive || expired) {
        ls().removeItem(PREMIUM_KEY);
        return "clear";
      }
      return "keep";
    });
  }

  function rollDaily(p, date) {
    var key = todayKey(date);
    if (!p.daily || p.daily.date !== key) {
      p.daily = { date: key, claimed: false, granted: 0, challengeDone: false };
    }
  }

  function levelInfo(xp) {
    var level = 1;
    var floor = 0;
    var step = 80;
    var guard = 0;
    while (xp >= floor + step && guard < 200) {
      floor += step;
      level += 1;
      step += 40;
      guard += 1;
    }
    return { level: level, into: xp - floor, next: step, xp: xp };
  }

  function addXp(p, amount) {
    var before = levelInfo(p.xp).level;
    p.xp += amount;
    var after = levelInfo(p.xp);
    return { amount: amount, levelUp: after.level > before, from: before, to: after.level, info: after };
  }

  function hasMaster(p) {
    return E.SYSTEMS.some(function (s) { return p.mastery[s.id] && p.mastery[s.id].tiers.master; });
  }

  function newAchievements(p) {
    var earned = [];
    ACHIEVEMENTS.forEach(function (a) {
      if (!p.achievements[a.id] && a.test(p)) {
        p.achievements[a.id] = Date.now();
        earned.push(a);
      }
    });
    return earned;
  }

  function bump(p, key, n) {
    p.stats[key] = (p.stats[key] || 0) + (n == null ? 1 : n);
    return newAchievements(p);
  }

  function casinoOpen(p, id, store) {
    var c = E.casino(id);
    return !!(c.free || isPremium(store));
  }

  function freeHands() {
    var cfg = typeof window !== "undefined" ? window.WAB_CONFIG : null;
    var n = cfg && cfg.freeHands;
    return n || 1000;
  }

  function strategyOpen(p, id, store) {
    if (id === "free" || id === "flat-banker" || id === "martingale") return true;
    if (id === "walkaway") return false;
    var known = { paroli: 1, fibonacci: 1, "1326": 1, dalembert: 1, oscar: 1, round: 1 };
    if (!known[id]) return false;
    return isPremium(store);
  }

  function systemCoachOpen(p, id, store) {
    var s = E.systemDef(id);
    if (!s || s.kind === "free") return false;
    return strategyOpen(p, id, store);
  }

  function demoOver(p, store) {
    if (isPremium(store)) return false;
    return (p.demoHands || 0) >= freeHands();
  }

  function cosmeticOpen(p, kind, id, store) {
    var list = COSMETICS[kind] || [];
    var item = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) item = list[i];
    if (!item) return false;
    if (item.free) return true;
    if (!isPremium(store)) return false;
    if (item.level && levelInfo(p.xp).level < item.level) return false;
    return true;
  }

  function bonusRoom(p, store) {
    if (isPremium(store)) return Infinity;
    rollDaily(p);
    return Math.max(0, DAILY_CAP - (p.daily.granted || 0));
  }

  function grantBonus(p, amount, kind, store) {
    rollDaily(p);
    var give = amount;
    if (!isPremium(store)) {
      var room = Math.max(0, DAILY_CAP - (p.daily.granted || 0));
      give = Math.min(amount, room);
      if (kind === "refill" && give < 50) give = 50;
    }
    give = Math.max(0, Math.round(give));
    p.daily.granted = (p.daily.granted || 0) + give;
    return give;
  }

  function claimDaily(p, store) {
    rollDaily(p);
    if (p.daily.claimed) return { ok: false, amount: 0 };
    var want = isPremium(store) ? 500 : 100;
    var amount = grantBonus(p, want, "daily", store);
    p.daily.claimed = true;
    p.stats.dailies += 1;
    var xp = addXp(p, 25);
    var achievements = newAchievements(p);
    return { ok: true, amount: amount, xp: xp, achievements: achievements };
  }

  function challengeOf(date) {
    var d = date || new Date();
    var start = new Date(d.getFullYear(), 0, 0);
    var day = Math.floor((d - start) / 86400000);
    return CHALLENGES[((day % CHALLENGES.length) + CHALLENGES.length) % CHALLENGES.length];
  }

  function completeChallenge(p, id, store) {
    rollDaily(p);
    var ch = challengeOf();
    if (p.daily.challengeDone || ch.id !== id) return null;
    p.daily.challengeDone = true;
    var chips = grantBonus(p, isPremium(store) ? 200 : 50, "challenge", store);
    var xp = addXp(p, 40);
    return { challenge: ch, chips: chips, xp: xp };
  }

  function tiersOf(m) {
    return {
      bronze: m.sessions >= 3,
      silver: m.walks >= 2,
      gold: !!m.quiz && m.sessions >= 5,
      master: !!m.challenge
    };
  }

  function freshlyEarned(m) {
    var now = tiersOf(m);
    var earned = [];
    ["bronze", "silver", "gold", "master"].forEach(function (tier) {
      if (now[tier] && !m.tiers[tier]) {
        m.tiers[tier] = true;
        earned.push(tier);
      }
    });
    return earned;
  }

  function recordSession(p, summary, store) {
    var id = summary.systemId;
    var m = p.mastery[id];
    if (!m) {
      m = { sessions: 0, walks: 0, quiz: false, challenge: false, tiers: {} };
      p.mastery[id] = m;
    }
    var misses = typeof summary.offPlan === "number" ? summary.offPlan : (summary.clean ? 0 : 2);
    var disciplined = summary.hands >= 3 && misses <= 1 && (summary.ending === "goal" || summary.ending === "stop");
    var walk = summary.hands >= 3 && misses <= 1 && summary.ending === "goal" && summary.profit > 0;
    if (disciplined) m.sessions += 1;
    if (walk) m.walks += 1;
    if (summary.challenge) m.challenge = true;
    var earned = freshlyEarned(m).map(function (tier) { return { systemId: id, tier: tier }; });
    if (summary.ending === "goal") p.stats.walks += 1;
    if (summary.ending === "stop") p.stats.stops += 1;
    if (summary.ending === "bust") p.stats.busts += 1;
    p.stats.sessions += 1;
    var xpAmt = summary.ending === "goal" ? 100 : summary.ending === "stop" ? 40 : 10;
    earned.forEach(function (b) {
      xpAmt += b.tier === "master" ? 200 : b.tier === "gold" ? 120 : b.tier === "silver" ? 80 : 50;
    });
    var xp = addXp(p, xpAmt);
    var achievements = newAchievements(p);
    p.history.unshift({
      at: Date.now(),
      casinoId: summary.casinoId,
      systemId: id,
      profit: summary.profit,
      hands: summary.hands,
      ending: summary.ending,
      disciplined: !!disciplined,
      badges: earned.map(function (b) { return b.tier; }),
      owned: ["bronze", "silver", "gold", "master"].filter(function (t) { return m.tiers[t]; })
    });
    p.history = p.history.slice(0, 12);
    return { earned: earned, disciplined: disciplined, walk: walk, xp: xp, achievements: achievements, mastery: m };
  }

  function addNight(p, night) {
    if (!p.nights) p.nights = [];
    var row = {
      id: String(night.id || ("n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))),
      at: night.at || Date.now(),
      net: Math.round(Number(night.net) || 0),
      hands: Math.max(0, Math.round(Number(night.hands) || 0)),
      bestStreak: Math.max(0, Math.round(Number(night.bestStreak) || 0)),
      biggestWin: Math.max(0, Math.round(Number(night.biggestWin) || 0)),
      ending: night.ending === "goal" || night.ending === "stop" ? night.ending : "quit",
      strategy: String(night.strategy || "free")
    };
    if (p.nights.some(function (n) { return n.id === row.id; })) return row;
    p.nights.unshift(row);
    p.nights = p.nights.slice(0, 200);
    var sum = 0;
    p.nights.forEach(function (n) { sum += n.net; });
    if (sum > (p.allTimePeak || 0)) p.allTimePeak = sum;
    return row;
  }

  function nightsOf(p) {
    return (p && p.nights) || [];
  }

  function passQuiz(p, systemId) {
    var m = p.mastery[systemId];
    if (!m) return [];
    m.quiz = true;
    var earned = freshlyEarned(m).map(function (tier) { return { systemId: systemId, tier: tier }; });
    if (earned.length) addXp(p, 120);
    return earned;
  }

  function markChallenge(p, systemId) {
    var m = p.mastery[systemId];
    if (!m) return [];
    m.challenge = true;
    var earned = freshlyEarned(m).map(function (tier) { return { systemId: systemId, tier: tier }; });
    if (earned.some(function (b) { return b.tier === "master"; })) addXp(p, 200);
    return earned;
  }

  function walkBonus(profit, unit, step) {
    if (profit <= 0) return 0;
    var raw = Math.max(unit, Math.round((profit * 0.15) / step) * step);
    return raw;
  }

  var api = {
    KEY: KEY,
    PREMIUM_KEY: PREMIUM_KEY,
    DAILY_CAP: DAILY_CAP,
    ACHIEVEMENTS: ACHIEVEMENTS,
    COSMETICS: COSMETICS,
    CHALLENGES: CHALLENGES,
    fresh: fresh,
    memoryStore: memoryStore,
    load: load,
    save: save,
    isPremium: isPremium,
    grantPremium: grantPremium,
    readPremium: readPremium,
    settleLocalCheckout: settleLocalCheckout,
    CHECKOUT_GRACE: CHECKOUT_GRACE,
    rollDaily: rollDaily,
    levelInfo: levelInfo,
    addXp: addXp,
    newAchievements: newAchievements,
    bump: bump,
    casinoOpen: casinoOpen,
    strategyOpen: strategyOpen,
    systemCoachOpen: systemCoachOpen,
    freeHands: freeHands,
    demoOver: demoOver,
    cosmeticOpen: cosmeticOpen,
    bonusRoom: bonusRoom,
    grantBonus: grantBonus,
    claimDaily: claimDaily,
    challengeOf: challengeOf,
    completeChallenge: completeChallenge,
    recordSession: recordSession,
    addNight: addNight,
    nightsOf: nightsOf,
    takeGrant: function () { var g = pendingGrant; pendingGrant = []; return g; },
    passQuiz: passQuiz,
    markChallenge: markChallenge,
    walkBonus: walkBonus,
    tiersOf: tiersOf,
    todayKey: todayKey
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.WabProgress = api;
})(typeof window !== "undefined" ? window : globalThis);
