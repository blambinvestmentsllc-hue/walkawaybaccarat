/* Trip plan, daily shoe, and walk-away card. Local until auth.api is set.
   The trip object is also stored on the play progress payload so a later
   sign-in can sync it. */
(function (global) {
  "use strict";

  var TRIP_KEY = "wab-trip-v1";
  var DAILY_KEY = "wab-daily-v1";
  var STRATS = [
    { id: "flat-banker", name: "Flat bet" },
    { id: "martingale", name: "Martingale" },
    { id: "paroli", name: "Paroli" },
    { id: "fibonacci", name: "Fibonacci" },
    { id: "1326", name: "1-3-2-6" },
    { id: "dalembert", name: "D'Alembert" },
    { id: "oscar", name: "Oscar's Grind" },
    { id: "walkaway", name: "Walk-away" }
  ];

  function chicagoDate(date) {
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date || new Date());
    var y = "", m = "", d = "";
    parts.forEach(function (p) {
      if (p.type === "year") y = p.value;
      if (p.type === "month") m = p.value;
      if (p.type === "day") d = p.value;
    });
    return y + "-" + m + "-" + d;
  }

  function parseDate(iso) {
    var b = String(iso || "").split("-");
    if (b.length !== 3) return null;
    return new Date(Date.UTC(+b[0], +b[1] - 1, +b[2]));
  }

  function addDays(iso, n) {
    var d = parseDate(iso);
    if (!d) return iso;
    d.setUTCDate(d.getUTCDate() + n);
    var m = String(d.getUTCMonth() + 1).padStart(2, "0");
    var day = String(d.getUTCDate()).padStart(2, "0");
    return d.getUTCFullYear() + "-" + m + "-" + day;
  }

  function daysUntil(iso, today) {
    var a = parseDate(today || chicagoDate());
    var b = parseDate(iso);
    if (!a || !b) return 0;
    return Math.round((b - a) / 86400000);
  }

  function pretty(iso) {
    var d = parseDate(iso);
    if (!d) return iso;
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return months[d.getUTCMonth()] + " " + d.getUTCDate();
  }

  function hash(text) {
    var h = 2166136261;
    var s = String(text || "");
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function rngFor(dateStr) {
    return mulberry32(hash("wab-daily-" + dateStr));
  }

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  function loadTrip() {
    var trip = read(TRIP_KEY);
    if (!trip || !trip.date) {
      var prog = read("wab-play-v1");
      trip = prog && prog.trip;
    }
    return trip && trip.date ? trip : null;
  }

  function saveTrip(trip) {
    trip.updated = Date.now();
    if (!trip.created) trip.created = trip.updated;
    write(TRIP_KEY, trip);
    try {
      var raw = localStorage.getItem("wab-play-v1");
      var prog = raw ? JSON.parse(raw) : { v: 1 };
      prog.trip = trip;
      localStorage.setItem("wab-play-v1", JSON.stringify(prog));
    } catch (e) { /* the dedicated key still holds it */ }
    return trip;
  }

  function money(n) {
    var v = Math.round(Number(n) || 0);
    return (v < 0 ? "−$" : "$") + Math.abs(v);
  }

  function targets(trip) {
    var bank = Math.max(1, Math.round(Number(trip.bankroll) || 0));
    var unit = Math.max(1, Math.round(Number(trip.unit) || 0));
    var goalPct = Number(trip.goalPct) || 10;
    var stopPct = Number(trip.stopPct) || 50;
    var goal = Math.max(unit, Math.round(bank * goalPct / 100));
    var stop = Math.max(unit, Math.round(bank * stopPct / 100));
    var trail = Math.max(1, Math.round(goal / 2));
    return { bank: bank, unit: unit, goal: goal, stop: stop, trail: trail, goalPct: goalPct, stopPct: stopPct };
  }

  function planDays(trip, today) {
    var start = today || chicagoDate();
    var left = daysUntil(trip.date, start);
    var days = [];
    var n = Math.max(0, left);
    var per = Math.max(1, Math.min(2, Number(trip.perDay) || 1));
    for (var i = 0; i < n; i++) {
      days.push({ date: addDays(start, i), nights: per });
    }
    return days;
  }

  function nightsDone(trip, history) {
    var since = trip.created || 0;
    var id = trip.strategy;
    var n = 0;
    (history || []).forEach(function (h) {
      if (!h || h.systemId !== id) return;
      if ((h.at || 0) < since) return;
      if (h.disciplined) n += 1;
    });
    return n;
  }

  function loadHistory() {
    var prog = read("wab-play-v1");
    return (prog && prog.history) || [];
  }

  function loadDaily() {
    var box = read(DAILY_KEY);
    return box && box.days ? box : { days: {} };
  }

  function saveDaily(box) {
    write(DAILY_KEY, box);
    return box;
  }

  function streakEnding(days, date) {
    var n = 0;
    var cursor = date;
    while (days[cursor]) {
      n += 1;
      cursor = addDays(cursor, -1);
    }
    return n;
  }

  function ladder(id, unit) {
    var u = Math.max(1, Math.round(unit || 10));
    if (id === "martingale") return [u, u * 2, u * 4, Math.min(u * 8, u * 10)].map(function (n) { return "$" + n; }).join(" → ") + " on Banker. A win returns to $" + u + ".";
    if (id === "paroli") return "$" + u + " → $" + (u * 2) + " → $" + (u * 4) + ", then back to $" + u + ". A loss also returns to $" + u + ".";
    if (id === "fibonacci") return [1, 1, 2, 3, 5, 8].map(function (n) { return "$" + n * u; }).join(" → ") + ". A loss steps forward. A win steps back two.";
    if (id === "1326") return [1, 3, 2, 6].map(function (n) { return "$" + n * u; }).join(" → ") + ". Any loss, or the last win, returns to $" + u + ".";
    if (id === "dalembert") return "Start at $" + u + ". Add $" + u + " after a loss. Take $" + u + " off after a win. Never below $" + u + ".";
    if (id === "oscar") return "Each cycle tries to win $" + u + ". A loss repeats. A win raises $" + u + ", but never past what the cycle still needs.";
    if (id === "walkaway") return "Any side, any amount. The ladder is the exit, not the bet.";
    return "Banker $" + u + " every hand. A win does not press. A loss does not chase.";
  }

  function rulesFor(id) {
    var common = [
      "Leave when you are up the goal. That finish is the win.",
      "If you are down the stop, the night is over. Do not chase it back.",
      "Once you have been up the goal, leave if you fall the trail amount below your best."
    ];
    if (id === "martingale") common[0] = "Double after a loss, and return to the unit after a win. Then leave at the goal.";
    if (id === "flat-banker") common[0] = "The same unit, every hand, on Banker. Then leave at the goal.";
    return common;
  }

  function shareLine(rec, date) {
    var net = Math.round(rec.net || 0);
    var sign = net > 0 ? "+" : net < 0 ? "−" : "";
    var plan = rec.walked && (rec.onPct == null || rec.onPct >= 90) ? "on plan" : (rec.onPct == null ? "played" : rec.onPct + "% on plan");
    var verb = rec.walked ? "walked away " : "finished ";
    return "Walk Away Baccarat daily shoe " + pretty(date) + ": " + verb + sign + "$" + Math.abs(net) + " " + plan + ", " + (rec.streak || 1) + "-day streak walkawaybaccarat.com/play";
  }

  var api = {
    TRIP_KEY: TRIP_KEY,
    DAILY_KEY: DAILY_KEY,
    STRATS: STRATS,
    chicagoDate: chicagoDate,
    daysUntil: daysUntil,
    addDays: addDays,
    pretty: pretty,
    rngFor: rngFor,
    loadTrip: loadTrip,
    saveTrip: saveTrip,
    targets: targets,
    planDays: planDays,
    nightsDone: nightsDone,
    loadHistory: loadHistory,
    loadDaily: loadDaily,
    saveDaily: saveDaily,
    streakEnding: streakEnding,
    ladder: ladder,
    rulesFor: rulesFor,
    shareLine: shareLine,
    money: money,
    nameOf: function (id) {
      var hit = STRATS.filter(function (s) { return s.id === id; })[0];
      return hit ? hit.name : "Flat bet";
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.WabStick = api;
})(typeof window !== "undefined" ? window : globalThis);
