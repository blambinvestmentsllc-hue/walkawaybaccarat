/* Walk Away Baccarat — the table, the tour, and the trophy case. */
(function () {
  "use strict";

  var E = window.WabEngine;
  var P = window.WabProgress;
  var A = window.WabAudio;
  var L = window.WabLines;

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var p = null;
  var casino = null;
  var systemId = "flat-banker";
  var sys = null;
  var shoe = null;
  var bank = 0;
  var startBank = 0;
  var bets = null;
  var lastBets = null;
  var chip = 10;
  var phase = "bet";
  var userCount = 0;
  var road = [];
  var flags = null;
  var session = null;
  var autoOn = false;
  var autoToken = 0;
  var tab = "table";
  var nq = [];
  var nTimer = null;
  var shownDaily = false;
  var lastWinSpot = "";
  var parts = [];
  var raf = 0;
  var fx = document.getElementById("fx");
  var cx = fx.getContext("2d");
  var modal = document.getElementById("modal");
  var squeezeEl = document.getElementById("squeeze");

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function ctx() { return { unit: casino.unit, step: casino.step, max: casino.max }; }
  function rules() { return E.sessionRules(casino); }
  function profit() { return bank - startBank; }
  function sumBets() {
    return bets.banker + bets.player + bets.tie + bets.dragon + bets.panda;
  }
  function profitText(n) {
    if (n > 0) return "+" + E.money(n);
    if (!n) return "Even";
    return E.money(n);
  }
  function signedCount(n) { return n > 0 ? "+" + n : String(n); }
  function setHint(text) {
    var hint = $("hint");
    if (hint) hint.textContent = text || "";
    if (text) toast(text);
  }
  function stakeOf(b) {
    if (!b) return 0;
    return (b.banker || 0) + (b.player || 0) + (b.tie || 0) + (b.dragon || 0) + (b.panda || 0);
  }
  function updateDealBtn() {
    var btn = $("dealBtn");
    var x2 = $("rebet2Btn");
    if (!btn) return;
    var idle = phase === "bet" && sumBets() === 0 && lastBets && stakeOf(lastBets) > 0;
    btn.disabled = phase !== "bet";
    if (x2) x2.disabled = phase !== "bet";
    btn.textContent = idle ? "Rebet" : "Deal";
    btn.dataset.mode = idle ? "rebet" : "deal";
    if (x2) x2.hidden = !idle;
  }
  function rebet(mult) {
    if (phase !== "bet" || !lastBets) return;
    var next = E.emptyBets();
    var room = bank;
    ["banker", "player", "tie", "dragon", "panda"].forEach(function (k) {
      var give = Math.min(casino.max, (lastBets[k] || 0) * mult, room);
      if (give < 0) give = 0;
      next[k] = give;
      room -= give;
    });
    if (!stakeOf(next)) { toast("Not enough on the rail."); return; }
    bets = next;
    A.sfx.chip();
    renderBets();
    renderHud();
  }
  function openDrawer() { var d = $("drawer"); if (d) d.hidden = false; }
  function closeDrawer() { var d = $("drawer"); if (d) d.hidden = true; }

  function resizeFx() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    fx.width = window.innerWidth * dpr;
    fx.height = window.innerHeight * dpr;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resizeFx);
  resizeFx();

  function burst(x, y, n, kind) {
    if (reduced) n = Math.min(n, 16);
    var cols = kind === "win"
      ? ["#f0d78c", "#fff6d4", "#e7c56a", "#fff"]
      : kind === "dragon"
        ? ["#ffd36b", "#ff8a1c", "#fff2b0", "#ff5a3c"]
        : ["#f7a8bd", "#fff", "#e7c56a", "#f0d78c"];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 3 + Math.random() * 7;
      parts.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 3,
        g: kind === "rain" ? 0.05 : 0.18,
        life: 0,
        max: 50 + Math.random() * 40,
        s: 3 + Math.random() * 5,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.3,
        col: cols[i % cols.length],
        kind: kind
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function chipRain() {
    if (reduced) return;
    for (var i = 0; i < 36; i++) {
      parts.push({
        x: Math.random() * window.innerWidth,
        y: -20 - Math.random() * 200,
        vx: -0.4 + Math.random() * 0.8,
        vy: 2 + Math.random() * 3,
        g: 0.04,
        life: 0,
        max: 90 + Math.random() * 40,
        s: 5 + Math.random() * 4,
        rot: Math.random(),
        vr: 0.1,
        col: ["#f0d78c", "#fff", "#e23b3b", "#2d6fe0", "#1e9a55"][i % 5],
        kind: "rain"
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    cx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    parts = parts.filter(function (pt) { return pt.life < pt.max; });
    parts.forEach(function (pt) {
      pt.life++;
      pt.vy += pt.g;
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.rot += pt.vr;
      cx.globalAlpha = Math.max(0, 1 - pt.life / pt.max);
      cx.fillStyle = pt.col;
      cx.save();
      cx.translate(pt.x, pt.y);
      cx.rotate(pt.rot);
      if (pt.kind === "rain" || pt.kind === "win") {
        cx.beginPath();
        cx.ellipse(0, 0, pt.s, pt.s * 0.72, 0, 0, Math.PI * 2);
        cx.fill();
      } else {
        cx.fillRect(-pt.s / 2, -pt.s / 2, pt.s, pt.s * 0.7);
      }
      cx.restore();
    });
    cx.globalAlpha = 1;
    raf = parts.length ? requestAnimationFrame(tick) : 0;
  }
  function shake() {
    if (reduced) return;
    var app = $("app");
    app.classList.remove("shake");
    void app.offsetWidth;
    app.classList.add("shake");
  }
  function floater(text) {
    var el = document.createElement("p");
    el.className = "result";
    el.style.position = "fixed";
    el.style.zIndex = "56";
    el.style.top = "36%";
    el.style.left = "50%";
    el.style.transform = "translate(-50%, -50%)";
    el.style.fontSize = "1.7rem";
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1700);
    return el;
  }

  function narrate(id) {
    if (!id || !L.text(id)) return;
    nq.push(id);
    if (nq.length > 3) nq.shift();
    pump();
  }
  function pump() {
    if (nTimer || !nq.length) return;
    var id = nq.shift();
    var bubble = $("bubble");
    bubble.hidden = false;
    bubble.textContent = L.text(id);
    A.speak(id);
    nTimer = setTimeout(function () {
      nTimer = null;
      if (!nq.length) setTimeout(function () { if (!nTimer && !nq.length) bubble.hidden = true; }, 1600);
      pump();
    }, 2300);
  }
  function toast(text, action, fn) {
    var el = $("toast");
    el.hidden = false;
    el.textContent = "";
    el.appendChild(document.createTextNode(text + (action ? " " : "")));
    if (action) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "textbtn";
      b.textContent = action;
      b.onclick = function () { el.hidden = true; if (fn) fn(); };
      el.appendChild(b);
    }
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, action ? 6000 : 2800);
  }

  function applyLook() {
    document.body.dataset.felt = casino ? casino.felt : "classic";
    document.body.dataset.back = (p && p.cosmetics.back) || "burgundy";
    document.body.dataset.chips = (p && p.cosmetics.chips) || "classic";
  }
  function syncAudio() {
    A.setSfx(p.settings.sfx);
    A.setMusic(p.settings.music);
    A.setHaptics(p.settings.haptics);
    $("sfxBtn").setAttribute("aria-pressed", p.settings.sfx ? "true" : "false");
    $("musicBtn").setAttribute("aria-pressed", p.settings.music ? "true" : "false");
  }

  function suggestion() {
    return E.suggest(systemId, sys, ctx(), bank, shoe);
  }

  function renderChips() {
    var box = $("chips");
    box.innerHTML = "";
    E.chipDenoms(casino).forEach(function (v) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (v === chip ? " sel" : "");
      b.dataset.v = String(v);
      b.style.setProperty("--c", chipColor(v));
      b.textContent = v >= 1000 ? (v / 1000) + "k" : String(v);
      b.setAttribute("aria-label", E.money(v) + " chip");
      box.appendChild(b);
    });
  }
  function chipColor(v) {
    var map = { 5: "--chip-5", 10: "--chip-10", 25: "--chip-25", 50: "--chip-50", 100: "--chip-100", 250: "--chip-250", 500: "--chip-500", 1000: "--chip-1000", 5000: "--chip-5000" };
    var name = map[v] || "--chip-100";
    return getComputedStyle(document.body).getPropertyValue(name).trim() || "#1a1a1a";
  }
  function stackHtml(amount) {
    if (!amount) return "";
    var bits = [];
    var left = amount;
    [5000, 1000, 500, 250, 100, 50, 25, 10, 5].forEach(function (v) {
      var guard = 0;
      while (left >= v && bits.length < 8 && guard < 8) {
        bits.push(v);
        left -= v;
        guard++;
      }
    });
    return bits.map(function (v) {
      return '<i class="mini" style="--c:' + chipColor(v) + '"></i>';
    }).join("") + '<span class="betamt">' + E.money(amount) + "</span>";
  }
  function renderBets() {
    ["tie", "dragon", "panda", "player", "banker"].forEach(function (k) {
      var spot = document.querySelector('[data-spot="' + k + '"]');
      if (!spot) return;
      spot.classList.toggle("on", bets[k] > 0);
      spot.classList.toggle("flame", lastWinSpot === k && session && session.winStreak >= 2);
      var stack = spot.querySelector(".stack");
      if (stack) stack.innerHTML = stackHtml(bets[k]);
    });
  }
  function renderRoad() {
    var cols = [];
    var col = null;
    road.forEach(function (h) {
      if (h.res === "T") {
        if (col && col.length) col[col.length - 1].tie = true;
        return;
      }
      if (!col || col[0].res !== h.res || col.length >= 6) {
        col = [];
        cols.push(col);
      }
      col.push({ res: h.res, tie: false, side: h.dragon || h.panda });
    });
    var html = cols.slice(-18).map(function (c) {
      return '<div class="col">' + c.map(function (b) {
        return '<i class="bead ' + b.res + (b.tie ? " tie" : "") + (b.side ? " side" : "") + '"></i>';
      }).join("") + "</div>";
    }).join("");
    var el = $("road");
    el.innerHTML = html;
    el.scrollLeft = el.scrollWidth;
  }
  function renderPig() {
    var streak = p.pigStreak || 0;
    $("pig").style.transform = "scale(" + (1 + Math.min(streak, 4) * 0.14) + ")";
    $("pig").classList.toggle("danger", streak >= 4);
    var dots = $("pips").children;
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle("on", i < streak);
    $("popped").textContent = (p.pigPopped || 0) + " popped";
  }
  function freeLimit() {
    return P.freeHands();
  }
  function demoOver() {
    return P.demoOver(p);
  }
  function renderCoach() {
    var box = $("coach");
    var def = E.systemDef(systemId);
    if (def.kind === "free") {
      box.hidden = false;
      box.innerHTML = '<div class="do">Free play</div><p>Bet what you like. Pick a book strategy when you want a badge for following it.</p>';
      return;
    }
    if (!P.strategyOpen(p, systemId)) {
      box.hidden = false;
      box.innerHTML = '<div class="do"><b>' + esc(def.name) + '</b> is in the full game.</div><p><button type="button" class="textbtn" id="coachLock">Unlock the full game</button></p>';
      var locked = $("coachLock");
      if (locked) locked.onclick = function () { openPaywall("coach"); };
      return;
    }
    if (def.kind === "exit") {
      box.hidden = false;
      box.innerHTML = '<div class="do">Walk-away</div><p>Any bet you like. Leave at ' + E.money(rules().goal) + ', or stop at ' + E.money(rules().stop) + '.</p>';
      return;
    }
    if (!p.settings.coach) { box.hidden = true; return; }
    var sug = suggestion();
    box.hidden = false;
    var dragon = sug.dragon ? ' <b class="dg">Dragon ' + E.money(sug.dragon) + "</b>" : "";
    var sideName = sug.side === "player" ? "Player" : "Banker";
    box.innerHTML = '<div class="do">Bet: <b>' + esc(sideName) + " " + E.money(sug.amount) + "</b>" + dragon + "</div><p>" + esc(sug.why) + "</p>" + (sug.dragonWhy ? "<p>" + esc(sug.dragonWhy) + "</p>" : "");
  }
  function renderHud() {
    var info = P.levelInfo(p.xp);
    $("roomName").textContent = casino.name;
    $("levelLine").textContent = "Level " + info.level + " · " + info.into + "/" + info.next;
    $("bankFig").textContent = E.money(bank);
    var pr = $("profitFig");
    var n = session ? profit() : 0;
    pr.textContent = profitText(n);
    pr.className = "profit" + (n > 0 ? " up" : n < 0 ? " down" : "");
    $("countFig").textContent = signedCount(userCount);
    $("decksFig").textContent = shoe ? String(E.decksLeft(shoe)) : "8";
    if (systemId === "round" && sys) {
      $("roundLab").innerHTML = 'Round <span id="roundsWon">' + (sys.rounds || 0) + " won</span>";
      $("roundFig").textContent = E.money(sys.cyc || 0);
      var frac = Math.max(0, Math.min(1, ((sys.cyc || 0) + casino.unit * 2) / (casino.unit * 3)));
      $("roundFill").style.width = (frac * 100) + "%";
    } else {
      $("roundLab").textContent = "Hands";
      $("roundFig").textContent = session ? String(session.hands) : "0";
      $("roundFill").style.width = "0%";
    }
    var R = rules();
    var span = R.goal + R.stop;
    var mark = session ? (profit() + R.stop) / span : R.stop / span;
    $("goalFill").style.width = (Math.max(0, Math.min(1, mark)) * 100) + "%";
    $("goalLabel").textContent = "Goal " + E.money(R.goal) + " · stop −" + E.money(R.stop).replace("−", "") + (session && session.goalHit ? " · goal hit" : "");
    var demo = $("demoLine");
    if (demo) {
      if (P.isPremium()) demo.hidden = true;
      else {
        var left = Math.max(0, freeLimit() - (p.demoHands || 0));
        demo.hidden = false;
        demo.textContent = "Demo " + left + " left";
        demo.classList.toggle("warn", (p.demoHands || 0) >= Math.floor(freeLimit() * 0.8));
      }
    }
    $("sysBtn").textContent = E.systemDef(systemId).name;
    renderMeters();
    var walk = $("walkBtn");
    var hot = session && session.goalHit && profit() > 0;
    walk.textContent = hot ? "Walk Away" : "Leave";
    walk.classList.toggle("hot", !!hot);
    updateDealBtn();
    $("clearBtn").disabled = phase !== "bet";
    $("autoBtn").textContent = autoOn ? "Stop" : "Auto";
    var ban = $("banner");
    if (session && session.goalHit && profit() > 0 && phase === "bet") {
      ban.hidden = false;
      ban.innerHTML = "<strong>Walk away now.</strong> You hit the goal. Leaving pays a bonus. Chasing does not.";
    } else if (session && profit() <= -R.stop) {
      ban.hidden = false;
      ban.innerHTML = "<strong>Stop-loss.</strong> The plan says this is the last hand.";
    } else ban.hidden = true;
    renderPig();
  }
  function render() {
    applyLook();
    renderHud();
    renderCoach();
    renderBets();
    renderRoad();
    renderChips();
    if (tab === "tour") renderTour();
    if (tab === "badges") renderBadges();
    if (tab === "you") renderYou();
  }

  function cardNode(card, up, tag) {
    var el = document.createElement("div");
    el.className = "card" + (card.red ? " red" : "") + (up ? " up" : "");
    var tg = tag ? '<span class="tag">' + (card.tag > 0 ? "+" : "") + card.tag + "</span>" : "";
    el.innerHTML = '<div class="inner"><div class="face back"></div><div class="face front"><b>' + esc(card.r) + '</b><i>' + esc(card.s) + "</i>" + tg + "</div></div>";
    return el;
  }
  function clearHands() {
    $("pCards").innerHTML = "";
    $("bCards").innerHTML = "";
    $("pTot").textContent = "";
    $("bTot").textContent = "";
    $("pHand").classList.remove("win");
    $("bHand").classList.remove("win");
    $("result").hidden = true;
  }
  function paintHand(hand, opt) {
    opt = opt || {};
    $("pCards").innerHTML = "";
    $("bCards").innerHTML = "";
    var list = hand.deal.slice();
    if (opt.hideLast && list.length > 4) list.pop();
    list.forEach(function (d, i) {
      var node = cardNode(d.card, !!opt.face, !!opt.tags);
      node.style.animationDelay = (opt.delay || 0) + i * (opt.fast ? 50 : 130) + "ms";
      $(d.side === "P" ? "pCards" : "bCards").appendChild(node);
    });
    if (opt.totals) {
      $("pTot").textContent = hand.pt;
      $("bTot").textContent = hand.bt;
      $("pHand").classList.toggle("win", hand.res === "P");
      $("bHand").classList.toggle("win", hand.res === "B");
    }
  }

  function place(spot, origin) {
    if (phase !== "bet" || !session) return;
    var nextSpot = bets[spot] + chip;
    if (nextSpot > casino.max) {
      setHint("Table limit is " + E.money(casino.max) + ".");
      A.sfx.wrong();
      return;
    }
    if (sumBets() + chip > bank) {
      setHint("Not enough left on the rail.");
      A.sfx.wrong();
      A.buzz(12);
      return;
    }
    bets[spot] = nextSpot;
    A.sfx.clack();
    A.buzz([10, 16, 10]);
    feedPig(chip);
    var spotEl = document.querySelector('[data-spot="' + spot + '"]');
    if (origin && spotEl && !reduced) {
      var a = origin.getBoundingClientRect();
      var b = spotEl.getBoundingClientRect();
      var fly = origin.cloneNode(true);
      fly.classList.remove("sel");
      fly.style.position = "fixed";
      fly.style.left = a.left + "px";
      fly.style.top = a.top + "px";
      fly.style.zIndex = "25";
      fly.style.pointerEvents = "none";
      document.body.appendChild(fly);
      var anim = fly.animate([
        { transform: "translate(0,0) scale(1)" },
        { transform: "translate(" + (b.left + b.width / 2 - a.left - 29) + "px," + (b.top + 16 - a.top) + "px) scale(.55)" }
      ], { duration: 280, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" });
      anim.onfinish = function () { fly.remove(); };
    }
    renderBets();
    updateDealBtn();
  }

  function clearBets() {
    if (phase !== "bet") return;
    bets = E.emptyBets();
    A.sfx.tick();
    renderBets();
    updateDealBtn();
  }

  function ensureShoe() {
    if (!shoe || shoe.pos >= shoe.cut || shoe.cards.length - shoe.pos < 6) {
      shoe = E.freshShoe();
      userCount = 0;
      var ach = P.bump(p, "shoes");
      if (session && session.hands) narrate("new-shoe");
      noteAch(ach);
    }
  }

  function outcomeLine(hand, net) {
    if (session.goalHit && profit() >= rules().goal && net > 0) return "goal-hit";
    if (bets.dragon && hand.dragon) return "dragon";
    if (bets.panda && hand.panda) return "panda";
    if (net >= casino.unit * 8) return "big-win";
    if (hand.natural && net > 0) return "natural";
    if (hand.res === "T") return "tie";
    if (net > 0 && hand.res === "B") return "banker-win";
    if (net > 0 && hand.res === "P") return "player-win";
    if (net === 0 && (bets.banker || bets.player)) return "push";
    if (net < 0 && Math.abs(hand.pt - hand.bt) === 1) return "near-miss";
    if (net < 0) return "lose";
    return null;
  }

  function noteDemoHand() {
    if (P.isPremium()) return;
    p.demoHands = (p.demoHands || 0) + 1;
    var warnAt = Math.floor(freeLimit() * 0.8);
    if (p.demoHands === warnAt && !p.demoWarned) {
      p.demoWarned = true;
      narrate("demo-warn");
    }
    if (p.demoHands === freeLimit()) narrate("demo-end");
  }

  async function runHand(opt) {
    opt = opt || {};
    if (phase !== "bet" || !session || modalOpen()) return null;
    if (demoOver()) { openPaywall("limit"); return null; }
    if (!sumBets()) {
      setHint("Tap a chip, then the box. Then Deal.");
      return null;
    }
    A.unlock();
    phase = "deal";
    renderHud();
    $("countbar").hidden = true;
    ensureShoe();
    var def = E.systemDef(systemId);
    var sug = suggestion();
    var verified = false;
    if (def.kind === "exit") verified = P.strategyOpen(p, systemId) && sumBets() > 0;
    else if (def.kind !== "free") verified = !!(p.settings.coach && P.strategyOpen(p, systemId) && E.betsMatch(sug, bets));
    var beforeSys = JSON.parse(JSON.stringify(sys));
    var hand = E.playHand(shoe);
    var pay = E.payout(hand, bets);
    var hideLast = hand.deal.length > 4 && !reduced;
    clearHands();
    paintHand(hand, { hideLast: hideLast, fast: opt.fast, face: false });
    hand.deal.forEach(function (d, i) {
      if (hideLast && i === hand.deal.length - 1) return;
      setTimeout(function () { A.sfx.card(); A.buzz(6); }, i * (opt.fast ? 50 : 130));
    });
    await wait((hideLast ? hand.deal.length - 1 : hand.deal.length) * (opt.fast ? 50 : 130) + (opt.fast ? 160 : 380));
    if (phase === "dead") return null;
    document.querySelectorAll("#felt .card").forEach(function (c) { c.classList.add("up"); });
    A.sfx.flip();
    A.buzz(12);
    await wait(opt.fast ? 120 : 280);
    if (hideLast) {
      var lastDeal = hand.deal[hand.deal.length - 1];
      $("pTot").textContent = E.total(lastDeal.side === "P" ? hand.P.slice(0, -1) : hand.P);
      $("bTot").textContent = E.total(lastDeal.side === "B" ? hand.B.slice(0, -1) : hand.B);
      await doSqueeze(lastDeal.card, opt);
      var last = hand.deal[hand.deal.length - 1];
      var node = cardNode(last.card, true, false);
      node.style.animation = "none";
      $(last.side === "P" ? "pCards" : "bCards").appendChild(node);
    }
    $("pTot").textContent = hand.pt;
    $("bTot").textContent = hand.bt;
    $("pHand").classList.toggle("win", hand.res === "P");
    $("bHand").classList.toggle("win", hand.res === "B");
    var result = $("result");
    result.hidden = false;
    var who = hand.res === "T" ? "Tie" : hand.res === "B" ? "Banker" : "Player";
    var extra = hand.dragon ? " Dragon 7" : hand.panda ? " Panda 8" : hand.natural ? " Natural" : "";
    var tail = pay.net > 0 ? " ★ You win ★" : pay.net < 0 ? " ★ You lose ★" : " ★ Push ★";
    result.textContent = who + extra + tail;

    var bankAfter = bank + pay.net;
    if (verified) {
      var outcome = E.mainOutcome(hand, sug.side);
      sys = E.applyResult(systemId, beforeSys, ctx(), outcome, sug.amount);
      E.noteVerified(systemId, beforeSys, sys, flags, bankAfter, sug.byTable);
      session.verified += 1;
      p.daily.verified = (p.daily.verified || 0) + 1;
    } else session.clean = false;

    var mainSide = bets.banker > bets.player ? "banker" : bets.player > 0 ? "player" : (bets.banker ? "banker" : null);
    if (mainSide) {
      var oc = E.mainOutcome(hand, mainSide);
      if (oc === "win") { session.winStreak += 1; session.loseStreak = 0; lastWinSpot = mainSide; }
      else if (oc === "lose") { session.loseStreak += 1; session.winStreak = 0; lastWinSpot = ""; }
      if (session.winStreak > p.stats.streakBest) p.stats.streakBest = session.winStreak;
    }
    session.hands += 1;
    noteDemoHand();
    road.push({ res: hand.res, dragon: hand.dragon, panda: hand.panda });
    bank = bankAfter;
    if (profit() > session.peak) session.peak = profit();
    var justGoal = !session.goalHit && profit() >= rules().goal;
    if (justGoal) session.goalHit = true;

    var xp = 2 + (pay.net > 0 ? 6 : 0) + (verified ? 4 : 0);
    if (hand.dragon && bets.dragon) xp += 25;
    if (hand.panda && bets.panda) xp += 25;
    var grew = P.addXp(p, xp);
    var ach = P.bump(p, "hands");
    if (pay.net > 0) ach = ach.concat(P.bump(p, "wins"));
    if (pay.net < 0) ach = ach.concat(P.bump(p, "losses"));
    if (hand.dragon && bets.dragon) ach = ach.concat(P.bump(p, "dragons"));
    if (hand.panda && bets.panda) ach = ach.concat(P.bump(p, "pandas"));
    if (hand.res === "T" && bets.tie) ach = ach.concat(P.bump(p, "ties"));
    if (hand.natural && pay.net > 0) ach = ach.concat(P.bump(p, "naturals"));
    noteAch(ach);

    var lucky = maybeLucky(hand);
    var bonus = streakBonus(pay.net);
    if (bonus) {
      bank += bonus;
      bankAfter += bonus;
    }
    celebrate(hand, pay.net, bonus, lucky);

    var line = outcomeLine(hand, pay.net);
    if (line) narrate(line);
    if (session.winStreak === 3 || session.winStreak === 5 || session.winStreak === 8) narrate("streak-" + session.winStreak);
    if (systemId === "martingale" && session.loseStreak >= 4) narrate("martingale-heat");
    if (grew.levelUp) showLevelUp(grew);

    if (hand.natural && pay.net > 0) completeDaily("natural");
    if ((hand.dragon && bets.dragon) || (hand.panda && bets.panda)) completeDaily("side");
    if (systemId === "round" && sys.rounds > beforeSys.rounds) completeDaily("round");
    if ((p.daily.verified || 0) >= 20) completeDaily("hands");

    if (verified && E.challengeMet(systemId, flags, "play")) {
      var mid = P.markChallenge(p, systemId);
      if (mid.length) await playBadges(mid);
    }

    if (stakeOf(bets) > 0) lastBets = { banker: bets.banker, player: bets.player, tie: bets.tie, dragon: bets.dragon, panda: bets.panda };
    bets = E.emptyBets();
    saveLive();
    render();

    if (bank < casino.min) {
      await finish("bust");
      return "bust";
    }
    if (profit() <= -rules().stop && !session.dismissedStop) {
      if (opt.auto) { await finish("stop"); return "stop"; }
      phase = "pause";
      openStop();
      return "stop";
    }
    if (session.goalHit && profit() <= session.peak - rules().trail && profit() > 0 && !session.dismissedLock && !justGoal) {
      if (opt.auto) { await finish("goal"); return "goal"; }
      phase = "pause";
      openLock();
      return "lock";
    }
    if (opt.auto && session.goalHit && profit() >= rules().goal) {
      await finish("goal");
      return "goal";
    }
    if (demoOver()) {
      phase = "bet";
      render();
      openPaywall("limit");
      return "demo";
    }
    if (p.settings.count && !opt.auto && !opt.skipCount) {
      phase = "count";
      $("countbar").hidden = false;
      $("countGuess").textContent = signedCount(userCount);
      renderHud();
      return null;
    }
    return afterCount();
  }

  function afterCount() {
    if (shoe && shoe.pos >= shoe.cut) {
      shoe = E.freshShoe();
      userCount = 0;
      noteAch(P.bump(p, "shoes"));
      narrate("new-shoe");
    }
    phase = "bet";
    $("countbar").hidden = true;
    saveLive();
    render();
    return null;
  }

  function doSqueeze(card, opt) {
    return new Promise(function (resolve) {
      if (reduced) { resolve(); return; }
      narrate("squeeze");
      squeezeEl.hidden = false;
      squeezeEl.innerHTML = squeezeMarkup(card, 0) + '<p>Drag the back. Or let the room do it.</p><button class="deal" type="button" data-act="peel">Squeeze</button>';
      var back = squeezeEl.querySelector(".back");
      var prog = 0;
      function set(v) {
        prog = Math.max(0, Math.min(1, v));
        back.style.setProperty("--p", prog.toFixed(3));
      }
      var y0 = null;
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        squeezeEl.hidden = true;
        squeezeEl.innerHTML = "";
        noteAch(P.bump(p, "squeezes"));
        resolve();
      }
      var cardEl = squeezeEl.querySelector(".sqcard");
      cardEl.onpointerdown = function (e) {
        y0 = e.clientY;
        try { cardEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        A.buzz(6);
      };
      cardEl.onpointermove = function (e) {
        if (y0 == null) return;
        set((y0 - e.clientY) / 190);
        if (prog > 0.72) finish();
      };
      cardEl.onpointerup = function () { y0 = null; };
      squeezeEl.querySelector("[data-act=peel]").onclick = function () {
        var start = performance.now();
        var dur = opt && opt.fast ? 520 : 2200;
        function frame(now) {
          var t = Math.min(1, (now - start) / dur);
          set(t);
          if (t < 1) requestAnimationFrame(frame);
          else finish();
        }
        requestAnimationFrame(frame);
      };
      if (opt && (opt.fast || opt.auto)) squeezeEl.querySelector("[data-act=peel]").click();
    });
  }
  function squeezeMarkup(card, pval) {
    return '<div class="sq"><div class="sqcard' + (card.red ? " red" : "") + '"><div class="front"><b>' + esc(card.r) + "</b><i>" + esc(card.s) + '</i></div><div class="back" style="--p:' + pval + '"></div></div></div>';
  }

  function checkCount() {
    if (phase !== "count" || !lastHand) { if (phase === "count") afterCount(); return; }
    var ok = userCount === shoe.rc;
    if (ok) {
      p.stats.correctCounts = (p.stats.correctCounts || 0) + 1;
      p.pigStreak = (p.pigStreak || 0) + 1;
      if (p.pigStreak >= 5) {
        p.pigPopped = (p.pigPopped || 0) + 1;
        p.stats.pigPops = (p.stats.pigPops || 0) + 1;
        p.pigStreak = 0;
        A.sfx.pop();
        shake();
        var r = $("pig").getBoundingClientRect();
        burst(r.left + 16, r.top + 12, 40, "pig");
        floater("KA-BOINK");
        narrate("pig-pop");
        noteAch(P.newAchievements(p));
      } else {
        A.sfx.right();
        narrate("count-right");
      }
      completeDaily("pig");
      P.addXp(p, 3);
    } else {
      A.sfx.wrong();
      narrate("count-wrong");
      userCount = shoe.rc;
    }
    paintHand(lastHand, { face: true, tags: true, totals: true, delay: 0, fast: true });
    document.querySelectorAll("#felt .card").forEach(function (c) { c.style.animation = "none"; c.classList.add("up"); });
    afterCount();
  }

  var lastHand = null;

  async function finish(ending) {
    if (!session || phase === "over") return;
    phase = "over";
    autoOn = false;
    autoToken++;
    closeModal();
    var n = profit();
    var bonus = 0;
    if (ending === "goal" && n > 0) {
      var want = P.walkBonus(n, casino.unit, casino.step);
      bonus = P.grantBonus(p, want, "walk");
      if (want > 0 && bonus === 0) narrate("cap");
      narrate("walk-bonus");
      completeDaily("walk");
    } else if (ending === "stop") {
      narrate("stop-loss");
      completeDaily("stop");
    } else if (ending === "bust") narrate("bust");
    else narrate("early-leave");
    p.wallet += Math.max(0, bank) + bonus;
    var clean = session.clean && session.verified === session.hands && session.hands > 0;
    var challenge = clean && E.challengeMet(systemId, flags, ending);
    var summary = {
      systemId: systemId,
      casinoId: casino.id,
      clean: clean,
      hands: session.hands,
      ending: ending,
      profit: n,
      challenge: challenge
    };
    var rec = P.recordSession(p, summary);
    var trip = {
      casinoId: casino.id,
      casinoName: casino.name,
      systemId: systemId,
      systemName: E.systemDef(systemId).name,
      profit: n,
      hands: session.hands,
      ending: ending,
      bonus: bonus,
      earned: rec.earned,
      owned: rec.mastery.tiers,
      at: Date.now()
    };
    p.history[0] = Object.assign({}, p.history[0], { bonus: bonus });
    p.live = null;
    session = null;
    bank = 0;
    P.save(p);
    renderHud();
    if (rec.earned.length) await playBadges(rec.earned);
    if (rec.achievements && rec.achievements.length) noteAch(rec.achievements);
    openRecap(trip);
    if (ending === "goal" && !p.offeredPaywall && !P.isPremium()) {
      p.offeredPaywall = true;
      P.save(p);
    }
  }

  function playBadges(list) {
    return (list || []).reduce(function (chain, badge) {
      return chain.then(function () { return showBadge(badge); });
    }, Promise.resolve());
  }
  function showBadge(badge) {
    return new Promise(function (resolve) {
      var def = E.systemDef(badge.systemId);
      var id = "badge-" + badge.systemId + "-" + badge.tier;
      A.sfx.badge();
      A.speak(id);
      A.buzz([24, 40, 24, 50, 80]);
      burst(window.innerWidth / 2, window.innerHeight * 0.42, 70, "win");
      openModal(
        '<div class="badge-show"><p class="kicker">Mastery</p><div class="seal ' + esc(badge.tier) + '">' + esc(tierWord(badge.tier)) + '</div><div class="rays"></div><h2>' + esc(tierWord(badge.tier)) + " · " + esc(def.name) + "</h2><p>" + esc(L.text(id)) + '</p><div class="row"><button class="deal" type="button" data-act="badge-next">Continue</button></div></div>',
        true
      );
      modal.querySelector("[data-act=badge-next]").onclick = function () { closeModal(); resolve(); };
    });
  }
  function tierWord(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  function openRecap(trip) {
    narrate("recap");
    var cls = trip.profit > 0 ? "up" : trip.profit < 0 ? "down" : "";
    var end = trip.ending === "goal" ? "Walked at the goal" : trip.ending === "stop" ? "Honored the stop" : trip.ending === "bust" ? "The bank broke" : "Left early";
    var medals = ["bronze", "silver", "gold", "master"].map(function (t) {
      var on = trip.owned && trip.owned[t] ? " on" : "";
      return '<i class="medal' + on + " " + t + '">' + (t === "master" ? "★" : t.slice(0, 1).toUpperCase()) + "</i>";
    }).join("");
    openModal(
      '<div class="recap" id="recapCard"><p class="kicker">' + esc(trip.casinoName) + "</p><h2>" + esc(trip.systemName) + '</h2><p class="big ' + cls + '">' + esc(profitText(trip.profit)) + "</p><p>" + esc(end) + " · " + trip.hands + " hands" + (trip.bonus ? " · bonus " + E.money(trip.bonus) : "") + '</p><div class="medals" style="justify-content:center">' + medals + '</div><p class="fine">Play money. The walk-away is the win.</p></div><div class="row"><button class="deal" type="button" data-act="share">Share</button><button class="ghost" type="button" data-act="save">Save image</button><button class="walk" type="button" data-act="again">Play again</button>' + (trip.ending === "bust" ? '<button class="ghost" type="button" data-act="refill">Refill</button>' : "") + "</div>",
      true
    );
    modal.querySelector("[data-act=again]").onclick = function () {
      closeModal();
      if (demoOver()) openPaywall("limit");
      else sit(trip.casinoId || casino.id, true);
    };
    var refillBtn = modal.querySelector("[data-act=refill]");
    if (refillBtn) refillBtn.onclick = function () { closeModal(); refill(); };
    modal.querySelector("[data-act=share]").onclick = function () { shareRecap(trip); };
    modal.querySelector("[data-act=save]").onclick = function () { saveRecap(trip); };
  }

  function paintCard(trip) {
    var c = document.createElement("canvas");
    c.width = 1080;
    c.height = 1620;
    var g = c.getContext("2d");
    g.fillStyle = "#0d4e34";
    g.fillRect(0, 0, 1080, 1620);
    g.strokeStyle = "#f0d78c";
    g.lineWidth = 8;
    g.strokeRect(48, 48, 984, 1524);
    g.fillStyle = "#f0d78c";
    g.font = "600 42px Georgia, serif";
    g.fillText("WALK AWAY BACCARAT", 90, 160);
    g.font = "600 64px Georgia, serif";
    g.fillStyle = "#f6efe0";
    g.fillText(trip.casinoName || "Vegas", 90, 280);
    g.font = "48px Georgia, serif";
    g.fillStyle = "#d9cbb0";
    g.fillText(trip.systemName || "", 90, 360);
    g.font = "600 140px Georgia, serif";
    g.fillStyle = trip.profit >= 0 ? "#b6f0c6" : "#ffb4ae";
    g.fillText(profitText(trip.profit), 90, 560);
    g.font = "42px Georgia, serif";
    g.fillStyle = "#f6efe0";
    var end = trip.ending === "goal" ? "Walked at the goal" : trip.ending === "stop" ? "Honored the stop" : trip.ending === "bust" ? "The bank broke" : "Left early";
    g.fillText(end + " · " + trip.hands + " hands", 90, 660);
    if (trip.bonus) g.fillText("Walk-away bonus " + E.money(trip.bonus), 90, 740);
    var tiers = ["bronze", "silver", "gold", "master"];
    tiers.forEach(function (t, i) {
      g.beginPath();
      g.arc(160 + i * 150, 980, 52, 0, Math.PI * 2);
      g.fillStyle = trip.owned && trip.owned[t] ? "#f0d78c" : "rgba(255,255,255,.12)";
      g.fill();
      g.fillStyle = "#1c1408";
      g.font = "32px Georgia, serif";
      g.fillText(t.slice(0, 2).toUpperCase(), 138 + i * 150, 992);
    });
    g.fillStyle = "#d9cbb0";
    g.font = "32px Georgia, serif";
    g.fillText("Play money · 21+ · 1-800-GAMBLER", 90, 1460);
    return c;
  }
  function saveRecap(trip) {
    var c = paintCard(trip);
    var a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = "walk-away-recap.png";
    a.click();
  }
  function shareRecap(trip) {
    var c = paintCard(trip);
    if (!navigator.share || !c.toBlob) { saveRecap(trip); return; }
    c.toBlob(function (blob) {
      var file = new File([blob], "walk-away-recap.png", { type: "image/png" });
      navigator.share({ files: [file], title: "Walk Away Baccarat", text: trip.casinoName + " · " + profitText(trip.profit) }).catch(function () { saveRecap(trip); });
    });
  }

  function refill() {
    if (demoOver()) { openPaywall("limit"); return; }
    var want = P.isPremium() ? casino.buyIn : Math.min(200, casino.buyIn);
    var amount = P.grantBonus(p, want, "refill");
    if (!amount) amount = P.grantBonus(p, 50, "refill");
    narrate("refill");
    startSession(casino, amount);
    show("table");
    P.save(p);
  }

  function returnChips() {
    if (!session) return;
    p.wallet += Math.max(0, bank);
    bank = 0;
    session = null;
    p.live = null;
    phase = "bet";
  }

  function startSession(c, stake) {
    casino = c;
    if (!E.systemDef(systemId)) systemId = "flat-banker";
    sys = E.initialState(systemId, { unit: c.unit, step: c.step, max: c.max });
    shoe = E.freshShoe();
    bank = stake;
    startBank = stake;
    bets = E.emptyBets();
    chip = E.chipDenoms(c).indexOf(c.unit) >= 0 ? c.unit : E.chipDenoms(c)[0];
    userCount = 0;
    road = [];
    flags = E.freshFlags();
    phase = "bet";
    autoOn = false;
    session = {
      casinoId: c.id,
      startBank: stake,
      peak: 0,
      hands: 0,
      verified: 0,
      clean: true,
      goalHit: false,
      dismissedLock: false,
      dismissedStop: false,
      winStreak: 0,
      loseStreak: 0
    };
    p.lastCasino = c.id;
    p.lastSystem = systemId;
    clearHands();
    applyLook();
    render();
    saveLive();
    if (!p.seenWelcome) {
      p.seenWelcome = true;
      narrate("welcome");
      /* Age and the helpline live in the drawer, not over the cards. */
      narrate("sit-" + c.id);
      P.save(p);
    } else narrate("sit-" + c.id);
  }

  function sit(id, force) {
    var c = E.casino(id);
    if (!P.casinoOpen(p, id)) {
      narrate("locked-casino");
      openPaywall("room");
      return;
    }
    if (session && session.casinoId === id && phase !== "over" && !force) {
      show("table");
      return;
    }
    var go = function () {
      if (session) returnChips();
      var stake = Math.min(p.wallet, c.buyIn);
      if (stake < c.unit) {
        var gift = P.grantBonus(p, Math.max(c.unit * 4, 50), "refill");
        p.wallet += gift;
        stake = Math.min(p.wallet, c.buyIn);
      }
      if (stake < c.unit) {
        openModal("<h2>Short rail</h2><p>Your wallet has " + E.money(p.wallet) + ". " + esc(c.name) + " wants at least " + E.money(c.unit) + '.</p><div class="row"><button class="deal" type="button" data-act="close">Stay</button></div>');
        return;
      }
      p.wallet -= stake;
      startSession(c, stake);
      show("table");
      P.save(p);
    };
    if (session && session.hands > 0 && session.casinoId !== id) {
      openModal("<h2>Leave this table?</h2><p>Your chips come back to the wallet. The walk-away bonus only pays if you leave at the goal from the Walk Away button.</p><div class=\"row\"><button class=\"deal\" type=\"button\" id=\"confirmSit\">Sit in " + esc(c.name) + "</button><button class=\"ghost\" type=\"button\" data-act=\"close\">Stay</button></div>");
      $("confirmSit").onclick = function () { closeModal(); go(); };
      return;
    }
    go();
  }

  function resume(live) {
    casino = E.casino(live.casinoId);
    systemId = live.systemId || "flat-banker";
    sys = live.sys || E.initialState(systemId, ctx());
    shoe = live.shoe;
    bank = live.bank;
    startBank = live.startBank;
    flags = live.flags || E.freshFlags();
    road = live.road || [];
    userCount = live.userCount || 0;
    session = live.session;
    bets = E.emptyBets();
    chip = casino.unit;
    phase = "bet";
    applyLook();
    render();
    narrate("welcome-back");
  }

  function saveLive() {
    if (!session || !shoe) return;
    p.live = {
      casinoId: casino.id,
      systemId: systemId,
      sys: sys,
      shoe: shoe,
      bank: bank,
      startBank: startBank,
      flags: flags,
      road: road,
      userCount: userCount,
      session: session
    };
    p.lastSystem = systemId;
    P.save(p);
  }

  function noteAch(list) {
    if (!list || !list.length) return;
    toast(list[0].name + " — " + list[0].text);
  }
  function completeDaily(id) {
    var done = P.completeChallenge(p, id);
    if (done) {
      narrate("daily-done");
      if (done.chips) toast("Challenge chips " + E.money(done.chips));
      P.save(p);
    }
  }

  function modalOpen() { return !modal.hidden; }
  function openModal(html, lock) {
    modal.innerHTML = '<div class="sheet">' + html + "</div>";
    modal.hidden = false;
    modal.dataset.lock = lock ? "1" : "";
    var closer = modal.querySelectorAll("[data-act=close]");
    closer.forEach(function (b) { b.onclick = function () { closeModal(); }; });
  }
  function closeModal() {
    modal.hidden = true;
    modal.innerHTML = "";
    modal.dataset.lock = "";
  }

  function restoreHref() {
    var cfg = window.WAB_CONFIG || {};
    var email = cfg.contactEmail || "hello@walkawaybaccarat.com";
    return "mailto:" + email + "?subject=" + encodeURIComponent("Restore Walk Away Baccarat");
  }
  function openPaywall(why) {
    narrate(why === "limit" ? "demo-end" : "paywall");
    var cfg = window.WAB_CONFIG || {};
    var stripe = cfg.stripe || {};
    var code = cfg.trialCode || "WALK71";
    var lead = why === "limit"
      ? "That was the free demo. " + freeLimit() + " hands."
      : "The demo is " + freeLimit() + " hands.";
    openModal(
      '<p class="kicker">The full game</p><h2>' + esc(lead) + '</h2><p>Free play is the table. A book strategy is optional, and the badges are for following it. The full game keeps the shoe going: every room, every strategy, the coach, autoplay, and the cosmetics.</p><div class="row"><a class="price" href="' + esc(stripe.monthlyUrl || "#") + '"><span>Monthly</span><strong>' + esc(stripe.monthlyPrice || "$4.99/month") + '</strong>Cancel anytime.</a><a class="price" href="' + esc(stripe.lifetimeUrl || "#") + '"><span>Lifetime</span><strong>' + esc(stripe.lifetimePrice || "$29.99 lifetime") + '</strong>One payment.</a></div><p class="fine">Code <strong>' + esc(code) + '</strong> is one free month. Enter it on the monthly checkout. Already paid? <a href="' + esc(restoreHref()) + '">Restore purchase</a> — email ' + esc(cfg.contactEmail || "hello@walkawaybaccarat.com") + ' from the address on your Stripe receipt.</p><p class="fine">Play money only. Nothing here cashes out. 21+. <a href="tel:18004262537">1-800-GAMBLER</a></p><div class="row"><button class="ghost" type="button" data-act="close">Not now</button></div>'
    );
  }
  function openStop() {
    narrate("stop-loss");
    openModal('<h2>Stop-loss</h2><p>You are down ' + E.money(Math.abs(profit())) + '. The plan ends the night here. Walking is the win.</p><div class="row"><button class="deal" type="button" id="doStop">Walk away</button><button class="ghost" type="button" id="chaseStop">Keep playing</button></div>', true);
    $("doStop").onclick = function () { finish("stop"); };
    $("chaseStop").onclick = function () {
      session.dismissedStop = true;
      session.clean = false;
      narrate("chased");
      closeModal();
      afterCount();
    };
  }
  function openLock() {
    narrate("walk-away");
    openModal('<h2>Lock it in</h2><p>You hit the goal, then gave back ' + E.money(rules().trail) + ' from the peak. Walk away with ' + profitText(profit()) + '.</p><div class="row"><button class="deal" type="button" id="doLock">Walk away</button><button class="ghost" type="button" id="chaseLock">Keep playing</button></div>', true);
    $("doLock").onclick = function () { finish("goal"); };
    $("chaseLock").onclick = function () {
      session.dismissedLock = true;
      session.clean = false;
      narrate("chased");
      closeModal();
      afterCount();
    };
  }
  function askLeave() {
    if (!session) { show("tour"); return; }
    if (!session.hands) {
      returnChips();
      P.save(p);
      render();
      show("tour");
      return;
    }
    if (session.goalHit && profit() > 0) { finish("goal"); return; }
    if (profit() <= -rules().stop) { finish("stop"); return; }
    openModal("<h2>Leave before the goal?</h2><p>There is no walk-away bonus yet. The goal is +" + E.money(rules().goal) + ". Your chips still come back to the wallet.</p><div class=\"row\"><button class=\"deal\" type=\"button\" id=\"doQuit\">Leave anyway</button><button class=\"ghost\" type=\"button\" data-act=\"close\">Stay</button></div>");
    $("doQuit").onclick = function () { finish("quit"); };
  }

  function openMenu() {
    openModal(
      '<p class="kicker">Walk Away</p><h2>Menu</h2><div class="systems">' +
      '<button type="button" class="sys" data-go="table"><b>Table</b></button>' +
      '<button type="button" class="sys" data-go="tour"><b>Tour</b></button>' +
      '<button type="button" class="sys" data-go="badges"><b>Badges</b></button>' +
      '<button type="button" class="sys" data-go="you"><b>You</b></button>' +
      '</div><div class="row"><button class="ghost" type="button" data-act="close">Close</button></div>'
    );
    modal.querySelectorAll("[data-go]").forEach(function (b) {
      b.onclick = function () { closeModal(); show(b.dataset.go); };
    });
  }
  function openHelp() {
    openModal(
      '<h2>How a hand works</h2><p>Tap a chip, then a box. Deal. Player pays 1 to 1. Banker pays 0.95 to 1, the 5% commission. Tie pays 8 to 1. Dragon 7 pays 40 to 1. Panda 8 pays 25 to 1.</p><p>The pig, the wheel, lucky cards, and streak chips are extra play money. They do not change the baccarat odds.</p><p>Free play is the default. A book strategy is optional, and the badges are for following it. Leave at the goal.</p><p class="fine">Play money. No cash-out. 21+. <a href="tel:18004262537">1-800-GAMBLER</a></p><div class="row"><button class="deal" type="button" data-act="close">Back to the table</button></div>'
    );
  }
  function show(name) {
    tab = name;
    ["table", "tour", "badges", "you"].forEach(function (id) {
      $("view-" + id).hidden = id !== name;
    });
    document.querySelectorAll(".tabs button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.tab === name);
    });
    $("rail").hidden = name !== "table";
    var dock = document.querySelector(".dock");
    if (dock) dock.hidden = name !== "table";
    document.body.classList.toggle("table-on", name === "table");
    if (name === "tour") renderTour();
    if (name === "badges") renderBadges();
    if (name === "you") renderYou();
  }

  function renderTour() {
    var html = '<p class="kicker">The tour</p><h2 class="screen">Five rooms. One rule.</h2><p class="muted">Win about twenty percent, or stop around sixty percent down. Leave at the goal and the night pays a bonus. Busting does not.</p><p class="walletline">' + E.money(p.wallet) + '</p><p class="fine">Wallet · play money' + (session ? " · " + E.money(bank) + " on the table" : "") + '</p><div class="passport">';
    E.CASINOS.forEach(function (c) {
      var open = P.casinoOpen(p, c.id);
      var here = session && casino && casino.id === c.id;
      html += '<button type="button" class="city' + (here ? " here" : "") + '" data-city="' + c.id + '"><span class="stamp">' + (open ? "Open" : "Tour") + "</span><span><b>" + esc(c.name) + "</b><small>" + esc(c.city) + " · " + esc(c.blurb) + "</small><small>Buy-in " + E.money(c.buyIn) + " · " + E.money(c.min) + "–" + E.money(c.max) + "</small></span><span>" + (here ? "Here" : open ? "Sit" : "Locked") + "</span></button>";
    });
    html += "</div>";
    if (!P.isPremium()) html += '<div class="row"><button class="deal" type="button" id="tourPay">Unlock the full game</button></div>';
    $("view-tour").innerHTML = html;
    $("view-tour").querySelectorAll("[data-city]").forEach(function (b) {
      b.onclick = function () { sit(b.dataset.city); };
    });
    var pay = $("tourPay");
    if (pay) pay.onclick = function () { openPaywall("room"); };
  }

  function renderBadges() {
    var html = '<p class="kicker">Mastery</p><h2 class="screen">Follow a strategy. Earn the seal.</h2><p class="muted">Free play is the default. Pick a book strategy when you want the badges: five disciplined sessions, three walk-aways, the quiz plus ten sessions, then the master challenge. The demo previews Flat bet.</p>';
    E.SYSTEMS.forEach(function (s) {
      if (s.kind === "free") return;
      var m = p.mastery[s.id];
      var open = P.strategyOpen(p, s.id);
      html += '<button type="button" class="sys" data-sys="' + s.id + '"><b>' + esc(s.name) + "</b> " + (open ? "" : '<span class="lock">Full game</span>') + '<div class="medals">' + ["bronze", "silver", "gold", "master"].map(function (t) {
        return '<i class="medal ' + t + (m.tiers[t] ? " on" : "") + '">' + t.slice(0, 1).toUpperCase() + "</i>";
      }).join("") + '</div><small class="muted">' + m.sessions + " disciplined · " + m.walks + " walk-aways" + (m.quiz ? " · quiz passed" : "") + "</small></button>";
    });
    $("view-badges").innerHTML = html;
    $("view-badges").querySelectorAll("[data-sys]").forEach(function (b) {
      b.onclick = function () {
        if (!P.strategyOpen(p, b.dataset.sys)) { openPaywall("badges"); return; }
        openSystem(b.dataset.sys);
      };
    });
  }

  function openSystem(id) {
    var s = E.systemDef(id);
    var m = p.mastery[id];
    var open = P.systemCoachOpen(p, id);
    openModal(
      '<p class="kicker">' + esc(s.name) + "</p><h2>" + esc(s.blurb) + "</h2><p>" + esc(s.challenge) + "</p><p class=\"fine\">" + m.sessions + "/5 bronze sessions · " + m.walks + "/3 silver walk-aways · " + m.sessions + "/10 gold sessions" + (m.quiz ? " · quiz passed" : " · quiz open") + (m.challenge ? " · challenge complete" : "") + '</p><div class="row"><button class="deal" type="button" id="useSys">Play this</button>' + (m.tiers.gold ? "" : '<button class="ghost" type="button" id="quizBtn">Gold quiz</button>') + (open ? "" : '<button class="ghost" type="button" id="lockBtn">Unlock coach</button>') + '<button class="ghost" type="button" data-act="close">Close</button></div>'
    );
    $("useSys").onclick = function () {
      if (!P.strategyOpen(p, id)) { openPaywall("strategy"); return; }
      systemId = id;
      if (session) {
        sys = E.initialState(id, ctx());
        flags = E.freshFlags();
        session.clean = session.hands === 0;
        session.verified = 0;
      }
      p.lastSystem = id;
      closeModal();
      show("table");
      render();
      saveLive();
    };
    var quiz = $("quizBtn");
    if (quiz) quiz.onclick = function () { if (open) openQuiz(id); else openPaywall("coach"); };
    var lock = $("lockBtn");
    if (lock) lock.onclick = function () { openPaywall("coach"); };
  }

  function openQuiz(id) {
    var s = E.systemDef(id);
    var i = 0;
    var score = 0;
    function paint() {
      var q = s.quiz[i];
      openModal('<p class="kicker">' + esc(s.name) + " · " + (i + 1) + ' of 3</p><h2>' + esc(q.prompt) + "</h2>" + q.choices.map(function (c, idx) {
        return '<button class="choice" type="button" data-i="' + idx + '">' + esc(c.t) + "</button>";
      }).join(""), true);
      modal.querySelectorAll(".choice").forEach(function (btn) {
        btn.onclick = function () {
          var hit = E.quizCorrect(id, q);
          if (+btn.dataset.i === hit.index) score++;
          i++;
          if (i < s.quiz.length) paint();
          else finishQuiz();
        };
      });
    }
    function finishQuiz() {
      if (score === s.quiz.length) {
        var earned = P.passQuiz(p, id);
        P.save(p);
        narrate("quiz-pass");
        closeModal();
        playBadges(earned).then(function () { renderBadges(); });
      } else {
        narrate("quiz-fail");
        openModal("<h2>" + score + " of " + s.quiz.length + "</h2><p>Look at the ladder once more. The coach will say it at the table.</p><div class=\"row\"><button class=\"deal\" type=\"button\" data-act=\"close\">All right</button></div>");
      }
    }
    paint();
  }

  function renderYou() {
    var info = P.levelInfo(p.xp);
    var ch = P.challengeOf();
    var html = '<p class="kicker">You</p><h2 class="screen">Level ' + info.level + "</h2>";
    html += '<div class="bar lvlbar"><i style="width:' + Math.round(100 * info.into / info.next) + '%"></i></div>';
    html += '<p class="walletline">' + E.money(p.wallet) + '</p><p class="fine">Wallet' + (P.isPremium() ? " · tour unlocked" : " · " + E.money(Math.max(0, P.DAILY_CAP - (p.daily.granted || 0))) + " bonus room today") + "</p>";
    html += '<div class="row"><button class="deal" type="button" id="claimBtn"' + (p.daily.claimed ? " disabled" : "") + ">" + (p.daily.claimed ? "Daily claimed" : "Claim daily chips") + "</button></div>";
    html += "<p><strong>Today:</strong> " + esc(ch.name) + " — " + esc(ch.text) + (p.daily.challengeDone ? " Done." : "") + "</p>";
    html += "<h3>Settings</h3>";
    html += toggle("sfx", "Sound effects") + toggle("music", "Room music") + toggle("haptics", "Haptics") + toggle("coach", "Coach") + toggle("count", "Count practice, and the pig");
    html += "<h3>Table dress</h3><div class=\"cosmetics\">";
    ["felt", "back", "chips"].forEach(function (kind) {
      html += "<p class=\"fine\">" + kind + "</p>";
      P.COSMETICS[kind].forEach(function (item) {
        var owned = P.cosmeticOpen(p, kind, item.id);
        var on = p.cosmetics[kind] === item.id ? " on" : "";
        html += '<button type="button" class="cos' + on + '" data-kind="' + kind + '" data-id="' + item.id + '">' + esc(item.name) + (owned ? "" : " · locked") + "</button>";
      });
    });
    html += "</div><h3>Achievements</h3><div class=\"achgrid\">";
    P.ACHIEVEMENTS.forEach(function (a) {
      var on = p.achievements[a.id] ? " on" : "";
      html += '<div class="ach' + on + '"><b>' + esc(a.name) + "</b><small class=\"muted\">" + esc(a.text) + "</small></div>";
    });
    html += '</div><h3>House rules</h3><p class="muted">Eight decks, cut card fourteen from the end. Player pays 1:1. Banker pays 0.95:1 — 5% commission, fractions of a cent dropped, including a three-card 7. Dragon 7 pays 40:1. Panda 8 pays 25:1. Tie pays 8:1. The count is +2 for 8 or 9, −1 for 4 through 7. No system beats the house edge. Walking away changes the shape of the night. It does not move the edge.</p>';
    html += '<p class="muted">You must be <strong>21 or older</strong>. Play money only. No cash-out, no real-money casino. If it stops being fun, stop. <a href="tel:18004262537">1-800-GAMBLER</a> · <a href="/help/">Help</a> · <a href="/try/">Calculator</a> · <a href="/">Home</a></p>';
    html += '<p class="fine">Already paid? <a href="' + esc(restoreHref()) + '">Restore purchase</a>.</p>';
    if (!P.isPremium()) html += '<div class="row"><button class="deal" type="button" id="youPay">Unlock the full game</button></div>';
    $("view-you").innerHTML = html;
    $("claimBtn").onclick = claimDaily;
    $("view-you").querySelectorAll(".toggle input").forEach(function (input) {
      input.onchange = function () {
        p.settings[input.dataset.k] = input.checked;
        syncAudio();
        P.save(p);
        render();
      };
    });
    $("view-you").querySelectorAll(".cos").forEach(function (b) {
      b.onclick = function () {
        var kind = b.dataset.kind;
        var id = b.dataset.id;
        if (!P.cosmeticOpen(p, kind, id)) {
          if (!P.isPremium()) { openPaywall("cosmetic"); return; }
          var item = P.COSMETICS[kind].filter(function (x) { return x.id === id; })[0];
          if (item && item.level && P.levelInfo(p.xp).level < item.level) {
            toast("Reach level " + item.level + " for " + item.name);
          } else openPaywall("cosmetic");
          return;
        }
        if (kind === "felt") {
          toast("Felts follow the room you sit in.");
          return;
        }
        p.cosmetics[kind] = id;
        applyLook();
        P.save(p);
        renderYou();
      };
    });
    var pay = $("youPay");
    if (pay) pay.onclick = function () { openPaywall("you"); };
  }
  function toggle(key, label) {
    return '<label class="toggle"><span>' + label + '</span><input type="checkbox" data-k="' + key + '"' + (p.settings[key] ? " checked" : "") + "></label>";
  }
  function claimDaily() {
    var res = P.claimDaily(p);
    P.save(p);
    if (!res.ok) { toast("Already claimed today."); return; }
    if (session && phase !== "over") {
      bank += res.amount;
      startBank += res.amount;
      session.startBank = startBank;
    } else p.wallet += res.amount;
    P.save(p);
    narrate("daily-bonus");
    if (!res.amount) narrate("cap");
    toast(res.amount ? "Daily chips " + E.money(res.amount) : "Daily visit noted. The bonus cap is full.");
    noteAch(res.achievements);
    render();
  }

  async function autoLoop() {
    if (!P.isPremium()) { openPaywall("auto"); return; }
    if (!P.systemCoachOpen(p, systemId)) { openPaywall("auto"); return; }
    if (!p.settings.coach) { toast("Turn the coach on. Autoplay follows it."); return; }
    autoOn = true;
    var token = ++autoToken;
    renderHud();
    while (autoOn && token === autoToken && session && phase !== "over") {
      if (phase === "count") { userCount = shoe.rc; afterCount(); }
      if (phase !== "bet" || modalOpen()) { await wait(120); continue; }
      var sug = suggestion();
      if (!sug.amount) { await finish("bust"); break; }
      bets = E.emptyBets();
      bets[sug.side] = sug.amount;
      if (sug.dragon) bets.dragon = sug.dragon;
      renderBets();
      var ended = await runHand({ fast: true, auto: true, skipCount: true });
      if (ended) break;
      await wait(reduced ? 40 : 280);
    }
    autoOn = false;
    renderHud();
  }

  function bind() {
    $("chips").onclick = function (e) {
      var b = e.target.closest(".chip");
      if (!b) return;
      A.unlock();
      chip = +b.dataset.v;
      A.sfx.tick();
      renderChips();
    };
    document.querySelector(".mid").onclick = function (e) {
      var s = e.target.closest("[data-spot]");
      if (!s) return;
      A.unlock();
      place(s.dataset.spot, document.querySelector(".chip.sel"));
    };
    $("dealBtn").onclick = function () {
      if ($("dealBtn").dataset.mode === "rebet") { rebet(1); return; }
      runHand({}).catch(function () { phase = "bet"; render(); });
    };
    $("rebet2Btn").onclick = function () { rebet(2); };
    $("gearBtn").onclick = openDrawer;
    $("cashBtn").onclick = openDrawer;
    $("drawerClose").onclick = closeDrawer;
    $("drawer").addEventListener("click", function (e) { if (e.target === $("drawer")) closeDrawer(); });
    $("moreBtn").onclick = openMenu;
    $("helpBtn").onclick = openHelp;
    $("wheelBtn").onclick = function () { A.unlock(); openWheel(); };
    $("pigMeter").onclick = function () {
      if ((p.pigPot || 0) >= pigTarget()) openPigBonus();
      else toast("The pig fills with every bet.");
    };
    $("clearBtn").onclick = clearBets;
    $("autoBtn").onclick = function () {
      A.unlock();
      if (autoOn) { autoOn = false; autoToken++; renderHud(); return; }
      autoLoop();
    };
    $("walkBtn").onclick = askLeave;
    $("sysBtn").onclick = function () { openPicker(); };
    $("tourBtn").onclick = function () { show("tour"); };
    $("sfxBtn").onclick = function () {
      p.settings.sfx = !p.settings.sfx;
      syncAudio();
      if (p.settings.sfx) A.sfx.chip();
      P.save(p);
    };
    $("musicBtn").onclick = function () {
      A.unlock();
      p.settings.music = !p.settings.music;
      syncAudio();
      P.save(p);
    };
    $("countMinus").onclick = function () { if (phase === "count") { userCount--; $("countGuess").textContent = signedCount(userCount); A.sfx.tick(); } };
    $("countPlus").onclick = function () { if (phase === "count") { userCount++; $("countGuess").textContent = signedCount(userCount); A.sfx.tick(); } };
    $("countCheck").onclick = checkCount;
    $("countSkip").onclick = function () { if (phase === "count") afterCount(); };
    document.querySelectorAll(".tabs button").forEach(function (b) {
      b.onclick = function () { show(b.dataset.tab); };
    });
    modal.addEventListener("click", function (e) {
      if (e.target === modal && modal.dataset.lock !== "1") closeModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modal.dataset.lock !== "1") closeModal();
      if (e.target.closest("input, textarea")) return;
      if (e.key === "d" || e.key === "Enter") { if (phase === "bet" && !modalOpen()) runHand({}); }
      if (e.key === "c") clearBets();
      if (e.key === "w") askLeave();
      if (phase === "count" && (e.key === "ArrowUp" || e.key === "+")) { userCount++; $("countGuess").textContent = signedCount(userCount); }
      if (phase === "count" && (e.key === "ArrowDown" || e.key === "-")) { userCount--; $("countGuess").textContent = signedCount(userCount); }
    });
  }

  function openPicker() {
    var html = "<h2>How do you want to play?</h2><p class=\"fine\">Free play is the default. A book strategy is optional.</p><div class=\"systems\">";
    E.SYSTEMS.forEach(function (s) {
      var open = P.strategyOpen(p, s.id);
      var chapter = s.book ? esc(s.book) + " · " : "";
      html += '<button type="button" class="sys' + (s.id === systemId ? " on" : "") + '" data-pick="' + s.id + '"><b>' + esc(s.name) + "</b>" + (open ? "" : ' <span class="lock">Full game</span>') + '<small class="muted">' + chapter + esc(s.blurb) + "</small></button>";
    });
    html += '</div><div class="row"><button class="ghost" type="button" data-act="close">Done</button></div>';
    openModal(html);
    modal.querySelectorAll("[data-pick]").forEach(function (b) {
      b.onclick = function () {
        if (!P.strategyOpen(p, b.dataset.pick)) { openPaywall("strategy"); return; }
        systemId = b.dataset.pick;
        if (session && session.hands === 0) {
          sys = E.initialState(systemId, ctx());
          flags = E.freshFlags();
        } else if (session) {
          sys = E.initialState(systemId, ctx());
          flags = E.freshFlags();
          session.clean = false;
        }
        p.lastSystem = systemId;
        closeModal();
        render();
        saveLive();
      };
    });
  }

  function fixedHand(ranks) {
    return E.playHand(E.scriptedShoe(ranks));
  }

  function applyShot(name) {
    nq = [];
    if (nTimer) { clearTimeout(nTimer); nTimer = null; }
    $("bubble").hidden = true;
    if (name === "map" || name === "tour") { show("tour"); return; }
    if (name === "paywall") { show("table"); openPaywall("shot"); return; }
    if (name === "recap") {
      show("table");
      openRecap({
        casinoId: "vegas",
        casinoName: "Vegas Strip",
        systemId: "flat-banker",
        systemName: "Flat Banker",
        profit: 110,
        hands: 26,
        ending: "goal",
        bonus: 20,
        owned: { bronze: true, silver: true },
        earned: [{ systemId: "flat-banker", tier: "bronze" }]
      });
      return;
    }
    if (name === "badge") {
      showBadge({ systemId: "round", tier: "master" });
      return;
    }
    show("table");
    bets = E.emptyBets();
    bets.banker = casino.unit;
    if (name === "table") {
      p.pigPot = Math.round(pigTarget() * 0.62);
      p.xp = 36;
      session.winStreak = 3;
      lastWinSpot = "banker";
      renderMeters();
      paintHand(fixedHand(["9", "8", "K", "7", "2"]), { face: true, totals: true });
    }
    renderBets();
    if (name === "deal") {
      var hand = fixedHand(["9", "8", "K", "7", "2"]);
      paintHand(hand, { face: false, hideLast: false });
      ["pCards", "bCards"].forEach(function (id) {
        var kids = $(id).children;
        if (kids[0]) {
          kids[0].classList.add("up");
          kids[0].style.animation = "none";
        }
        if (kids[1]) kids[1].style.animation = "none";
      });
      $("pTot").textContent = "";
      $("bTot").textContent = "";
      setHint("Dealing.");
      return;
    }
    if (name === "squeeze") {
      var tense = fixedHand(["4", "K", "K", "K", "2", "7"]);
      paintHand(tense, { face: true, hideLast: true, totals: false });
      $("pTot").textContent = "6";
      $("bTot").textContent = "";
      var card = tense.deal[tense.deal.length - 1].card;
      squeezeEl.hidden = false;
      squeezeEl.innerHTML = squeezeMarkup(card, 0.46) + "<p>Squeeze it. Slowly.</p>";
      return;
    }
    if (name === "pig") { openPigBonus(); return; }
    if (name === "level") { showLevelUp({ level: 4, to: 4 }); return; }
    if (name === "wheel") { openWheel(); return; }
    if (name === "win") {
      var dragon = fixedHand(["4", "K", "K", "K", "2", "7"]);
      paintHand(dragon, { face: true, totals: true });
      $("bHand").classList.add("win");
      bets.dragon = 5;
      session.winStreak = 4;
      lastWinSpot = "banker";
      renderBets();
      celebrate(dragon, 209.5, 15, 0);
      $("bubble").hidden = false;
      $("bubble").textContent = L.text("dragon");
    }
  }

  function pigTarget() {
    return Math.max(40, (casino ? casino.unit : 10) * 8);
  }
  function renderMeters() {
    var pot = p.pigPot || 0;
    var fill = Math.max(0, Math.min(1, pot / pigTarget()));
    var bar = $("pigFill");
    if (bar) bar.style.width = (fill * 100) + "%";
    var info = P.levelInfo(p.xp);
    var xp = $("xpFill");
    if (xp) xp.style.width = (info.next ? (info.into / info.next) * 100 : 100) + "%";
    var lab = $("xpLabel");
    if (lab) lab.textContent = String(info.level);
    var wheel = $("wheelBtn");
    if (wheel) wheel.classList.toggle("ready", canSpin());
  }
  function feedPig(amount) {
    if (!amount || !p) return;
    p.pigPot = (p.pigPot || 0) + amount;
    A.sfx.pigfill();
    renderMeters();
    if (p.pigPot >= pigTarget()) {
      p.pigPot = 0;
      p.pigPopped = (p.pigPopped || 0) + 1;
      renderMeters();
      openPigBonus();
    }
    P.save(p);
  }
  function winTier(net, hand) {
    if (!(net > 0)) return "";
    var unit = casino ? casino.unit : 10;
    if ((hand && hand.dragon && bets.dragon) || net >= unit * 40) return "epic";
    if ((hand && hand.panda && bets.panda) || net >= unit * 15) return "mega";
    if (net >= unit * 5) return "big";
    return "nice";
  }
  function tierWord(tier) {
    return { nice: "Nice win", big: "Big win", mega: "Mega win", epic: "Epic win" }[tier] || "";
  }
  function countUp(el, to, ms) {
    if (!el) return;
    var start = performance.now();
    function frame(now) {
      var t = Math.min(1, (now - start) / ms);
      el.textContent = "+" + E.money(to * (0.2 + 0.8 * t));
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  function celebrate(hand, net, bonus, lucky) {
    var tier = winTier(net, hand);
    var result = $("result");
    result.hidden = false;
    result.className = "result" + (tier ? " tier-" + tier : "");
    var who = hand.res === "B" ? "Banker" : hand.res === "P" ? "Player" : "Tie";
    var extra = hand.dragon ? " Dragon 7" : hand.panda ? " Panda 8" : hand.natural ? " Natural" : "";
    var tail = net > 0 ? " ★ You win ★" : net < 0 ? " ★ You lose ★" : " ★ Push ★";
    var word = tierWord(tier);
    result.innerHTML = "<b>" + esc(who + extra + tail) + "</b>" +
      (word ? "<span class='tier'>" + esc(word) + "</span>" : "") +
      (net > 0 ? "<span class='count' id='winCount'></span>" : "") +
      (bonus ? "<span class='tier'>Streak bonus " + esc(E.money(bonus)) + "</span>" : "") +
      (lucky ? "<span class='tier'>Lucky card " + esc(E.money(lucky)) + "</span>" : "");
    if (net > 0) countUp($("winCount"), net, tier === "epic" || tier === "mega" ? 1200 : 700);
    var n = tier === "epic" ? 110 : tier === "mega" ? 80 : tier === "big" ? 48 : tier === "nice" ? 22 : 0;
    if (n) {
      burst(window.innerWidth / 2, window.innerHeight * 0.34, n, hand && hand.dragon ? "dragon" : "win");
      if (tier === "big" || tier === "mega" || tier === "epic") {
        chipRain();
        shake();
      }
      if (tier === "epic") A.sfx.epic();
      else if (tier === "mega") A.sfx.mega();
      else if (tier === "big") A.sfx.big();
      else A.sfx.nice();
      A.buzz(tier === "epic" || tier === "mega" ? [20, 30, 20, 40, 20] : 16);
    } else if (net < 0) A.sfx.lose();
  }
  function streakBonus(net) {
    if (!(net > 0) || !session || session.winStreak < 2) return 0;
    var cap = P.isPremium() ? 5 : 2;
    var steps = Math.min(session.winStreak, cap) - 1;
    var extra = Math.round((casino.unit * steps) / 2);
    return extra > 0 ? extra : 0;
  }
  function maybeLucky(hand) {
    if (!hand || !hand.deal || Math.random() > 0.1) return 0;
    var cards = document.querySelectorAll("#felt .card");
    if (cards.length) cards[cards.length - 1].classList.add("gold");
    var gift = casino.unit;
    bank += gift;
    A.sfx.dragon();
    A.buzz([12, 24, 12]);
    return gift;
  }
  var PIG_PRIZES = [20, 50, 100];
  function openPigBonus() {
    var box = $("juice");
    if (!box) return;
    $("pigMeter").classList.add("pop");
    A.sfx.pop();
    A.buzz([30, 40, 30, 50]);
    shake();
    box.hidden = false;
    box.innerHTML = '<div><h2>The pig popped</h2><p>Pick one. Play-money chips, on the house.</p><div class="pigs">' +
      [0, 1, 2].map(function (i) { return '<button type="button" data-pig="' + i + '">Pig</button>'; }).join("") +
      '</div></div>';
    box.onclick = function (e) {
      var b = e.target.closest("[data-pig]");
      if (!b || b.disabled) return;
      var prize = PIG_PRIZES[+b.dataset.pig % PIG_PRIZES.length];
      if (session) { bank += prize; startBank += prize; }
      else p.wallet += prize;
      A.sfx.epic();
      chipRain();
      box.innerHTML = '<div><h2>+' + esc(E.money(prize)) + '</h2><p>Play money. The hand odds did not change.</p><button class="deal" type="button" id="juiceClose">Back to the table</button></div>';
      $("juiceClose").onclick = closeJuice;
      render();
      P.save(p);
    };
  }
  function closeJuice() {
    var box = $("juice");
    if (box) { box.hidden = true; box.innerHTML = ""; }
  }
  var WHEEL = [10, 25, 50, 5, 100, 15, 40, 250];
  function canSpin() {
    if (!p) return false;
    if (P.isPremium()) return p.wheelDate !== P.todayKey();
    return !p.demoWheelUsed;
  }
  function openWheel() {
    var box = $("juice");
    if (!box) return;
    if (!canSpin()) {
      if (!P.isPremium()) openPaywall("wheel");
      else toast("The wheel is back tomorrow.");
      return;
    }
    box.hidden = false;
    var streak = p.loginStreak || 1;
    box.innerHTML = '<div><h2>Daily wheel</h2><p>' + (P.isPremium() ? ("Login streak · day " + streak) : "One free spin in the demo") + '</p><div class="pointer"></div><div class="wheel" id="wheelDisc"></div><button class="deal" type="button" id="spinBtn">Spin</button></div>';
    $("spinBtn").onclick = function () {
      if (!canSpin()) return;
      var idx = Math.floor(Math.random() * WHEEL.length);
      var prize = WHEEL[idx];
      var disc = $("wheelDisc");
      if (disc) disc.style.transform = "rotate(" + (1440 + idx * 45) + "deg)";
      A.sfx.wheel();
      A.buzz([8, 20, 8, 20, 8, 30]);
      if (P.isPremium()) p.wheelDate = P.todayKey();
      else p.demoWheelUsed = true;
      setTimeout(function () {
        if (session) { bank += prize; startBank += prize; }
        else p.wallet += prize;
        var extra = 0;
        if (P.isPremium() && streak > 1) {
          extra = Math.min(100, streak * 10);
          if (session) { bank += extra; startBank += extra; }
          else p.wallet += extra;
        }
        box.innerHTML = '<div><h2>+' + esc(E.money(prize + extra)) + '</h2><p>' +
          (P.isPremium() ? "Come back tomorrow." : "The daily wheel and the login streak unlock with the full game.") +
          '</p><button class="deal" type="button" id="juiceClose">Back to the table</button></div>';
        $("juiceClose").onclick = closeJuice;
        render();
        P.save(p);
      }, reduced ? 20 : 2500);
    };
  }
  var UNLOCKS = [
    { level: 2, kind: "chips", id: "sunset", name: "Sunset chips" },
    { level: 3, kind: "back", id: "goldcrest", name: "Gold crest cards" },
    { level: 4, kind: "felt", id: "boardwalk", name: "Boardwalk felt" },
    { level: 5, kind: "chips", id: "ivory", name: "Ivory chips" },
    { level: 6, kind: "back", id: "jade", name: "Jade cards" },
    { level: 8, kind: "felt", id: "marina", name: "Marina felt" }
  ];
  function showLevelUp(grew) {
    narrate("level-up");
    A.sfx.level();
    A.buzz([20, 30, 20, 40]);
    var lvl = grew.to || grew.level;
    var reward = null;
    UNLOCKS.forEach(function (u) { if (u.level === lvl) reward = u; });
    var box = $("juice");
    if (!box) return;
    var paid = P.isPremium();
    if (reward && paid) p.cosmetics[reward.kind] = reward.id;
    box.hidden = false;
    box.innerHTML = '<div><h2>Level ' + lvl + '</h2><p>' +
      (reward ? esc(reward.name) + (paid ? " is on the table." : " unlocks with the full game.") : "The felt gets louder from here.") +
      '</p><button class="deal" type="button" id="juiceClose">' + (reward && !paid ? "See the full game" : "Keep playing") + '</button></div>';
    $("juiceClose").onclick = function () {
      closeJuice();
      if (reward && !paid) openPaywall("level");
    };
    P.save(p);
  }
  function noteLogin() {
    var today = P.todayKey();
    if (p.lastLogin === today) return;
    var y = new Date();
    y.setDate(y.getDate() - 1);
    p.loginStreak = p.lastLogin === P.todayKey(y) ? (p.loginStreak || 1) + 1 : 1;
    p.lastLogin = today;
    P.save(p);
  }

  function boot() {
    p = P.load();
    noteLogin();
    if (!p.daily.verified) p.daily.verified = 0;
    systemId = p.lastSystem || "free";
    if (!P.strategyOpen(p, systemId)) systemId = "free";
    syncAudio();
    bind();
    if (p.live && p.live.shoe && p.live.session) resume(p.live);
    else sit(P.casinoOpen(p, p.lastCasino || "vegas") ? (p.lastCasino || "vegas") : "vegas", true);
    var q = new URLSearchParams(location.search);
    if (q.get("unlocked") === "1" && P.isPremium()) {
      narrate("premium");
      if (window.history && history.replaceState) history.replaceState({}, "", "/play/");
    }
    if (q.get("paywall") && !q.get("shot")) openPaywall("home");
    else if (demoOver() && !q.get("shot")) openPaywall("limit");
    if (!p.daily.claimed && !q.get("shot")) {
      shownDaily = true;
      setTimeout(function () { toast("Daily chips are on the rail.", "Claim", claimDaily); }, 1200);
    }
    if (q.get("shot")) applyShot(q.get("shot"));
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    }
    window.__WAB = {
      bet: function (spot, amount) {
        chip = amount;
        place(spot);
      },
      deal: function () { return runHand({}); },
      state: function () { return { phase: phase, bank: bank, bets: bets, session: session, systemId: systemId }; }
    };
  }

  /* lastHand has to be the hand we just dealt so the count reveal can repaint it.
     Patch runHand by wrapping the real body: store hand on the session. */
  var inner = runHand;
  /* runHand is the async function defined above. It doesn't save lastHand.
     Repaint from the DOM if needed — checkCount uses lastHand. Set it inside
     by monkeypatching playHand once. */
  var play = E.playHand;
  E.playHand = function (s) {
    var h = play(s);
    lastHand = h;
    return h;
  };

  boot();
})();
