/* Chapter tools for /try/. The calculator itself lives in calculator.js. */
(function () {
  var NAMES = {
    flat_banker: "Flat Banker",
    flat_player: "Flat Player",
    martingale: "Martingale",
    paroli: "Paroli",
    fibonacci: "Fibonacci",
    one_three_two_six: "1-3-2-6",
    oscar: "Oscar's Grind"
  };
  var ORDER = ["flat_banker", "flat_player", "martingale", "paroli", "fibonacci", "one_three_two_six", "oscar"];
  var LESSON_COPY = {
    "leave-ahead": "Flat Banker, +10% win goal, −50% stop — the 7-in-10 setup.",
    goals: "Flat Banker, +10% win goal, −50% stop.",
    "flat-banker": "Flat Banker, +10% win goal, −50% stop.",
    martingale: "Martingale, +10% win goal, no stop except the bankroll — the 89 / 11 case.",
    paroli: "Paroli, +10% win goal, −50% stop.",
    fibonacci: "Fibonacci, +10% win goal, −50% stop.",
    "time-cap": "Flat Banker, +10% win goal, −50% stop. The tables vary the hand cap."
  };
  var LESSONS = {
    "leave-ahead": { strategy: "flat_banker", win: 10, stop: 50 },
    goals: { strategy: "flat_banker", win: 10, stop: 50 },
    "flat-banker": { strategy: "flat_banker", win: 10, stop: 50 },
    martingale: { strategy: "martingale", win: 10, stop: 100 },
    paroli: { strategy: "paroli", win: 10, stop: 50 },
    fibonacci: { strategy: "fibonacci", win: 10, stop: 50 },
    "time-cap": { strategy: "flat_banker", win: 10, stop: 50 }
  };

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var shoe = [];
  var dealTimer = 0;
  var cardEdited = false;
  var compareSeen = false;
  var timeSeen = false;
  var edgeSeen = false;
  var edgeWorker = null;

  function batchRunner() {
    var worker = null;
    var job = 0;
    return function (configs, onDone, onError) {
      job += 1;
      var current = job;
      if (worker) worker.terminate();
      worker = new Worker("/js/worker.js");
      worker.onmessage = function (event) {
        var msg = event.data || {};
        if (msg.job !== current) return;
        if (msg.type === "done") onDone(msg.results || []);
        else if (msg.type === "error" && onError) onError(msg.message);
      };
      worker.onerror = function () {
        if (onError) onError("That run didn’t finish. Try again.");
      };
      worker.postMessage({ cmd: "batch", job: current, configs: configs });
    };
  }
  var runCompareBatch = batchRunner();
  var runTimeBatch = batchRunner();

  function tr(key, fallback, vars) {
    var text = (window.WabI18n && window.WabI18n.t) ? window.WabI18n.t(key, fallback) : fallback;
    if (vars && text) {
      Object.keys(vars).forEach(function (name) {
        text = String(text).split("{" + name + "}").join(String(vars[name]));
      });
    }
    return text;
  }
  function loc() {
    return (window.WabI18n && window.WabI18n.locale) ? window.WabI18n.locale() : "en-US";
  }
  function nameOf(id) {
    return tr("name." + id, NAMES[id] || id);
  }

  function moneyPlain(n) {
    var v = Math.round(Number(n));
    return (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString(loc());
  }
  function signed(n) {
    var v = Number(n);
    var body = Math.abs(v).toLocaleString(loc(), { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    if (Math.abs(v) < 20) body = Math.abs(v).toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (v < 0) return "−$" + body;
    if (v > 0) return "+$" + body;
    return "$0";
  }
  function pct(p) {
    return (p * 100).toFixed(1) + "%";
  }

  function ranks() {
    return [["A", 1], ["2", 2], ["3", 3], ["4", 4], ["5", 5], ["6", 6], ["7", 7], ["8", 8], ["9", 9], ["10", 0], ["J", 0], ["Q", 0], ["K", 0]];
  }
  function freshShoe() {
    var suits = [["♠", false], ["♥", true], ["♦", true], ["♣", false]];
    var deck = [];
    var d, s, r, list = ranks();
    for (d = 0; d < 8; d++) {
      for (s = 0; s < suits.length; s++) {
        for (r = 0; r < list.length; r++) {
          deck.push({ rank: list[r][0], value: list[r][1], suit: suits[s][0], red: suits[s][1] });
        }
      }
    }
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    shoe = deck;
  }
  function takeCard() {
    if (shoe.length < 20) freshShoe();
    return shoe.pop();
  }

  function cardEl(card) {
    var node = document.createElement("div");
    node.className = "card in" + (card.red ? " red" : "");
    node.innerHTML = "<b></b><small></small>";
    node.querySelector("b").textContent = card.rank;
    node.querySelector("small").textContent = card.suit;
    return node;
  }

  function ruleSentence(p0, b0, p3, playerDrew, bankerDrew) {
    if (p0 >= 8 || b0 >= 8) {
      return tr("rule.natural", "Natural {n}. A total of 8 or 9 stands, and the other hand does not draw.", { n: Math.max(p0, b0) });
    }
    if (playerDrew && bankerDrew) {
      return tr("rule.both", "Player draws on {p0}. The third card is {p3}. Banker has {b0} and draws under the tableau.", { p0: p0, p3: p3, b0: b0 });
    }
    if (playerDrew && !bankerDrew) {
      return tr("rule.playerOnly", "Player draws on {p0}. The third card is {p3}. Banker has {b0} and stands against that card.", { p0: p0, p3: p3, b0: b0 });
    }
    if (!playerDrew && bankerDrew) {
      return tr("rule.bankerOnly", "Player stands on {p0}. Banker has {b0} and draws, because a standing Player makes the Banker draw on 0–5.", { p0: p0, b0: b0 });
    }
    return tr("rule.stand", "Player stands on {p0}. Banker stands on {b0}.", { p0: p0, b0: b0 });
  }

  function dealHand() {
    window.clearTimeout(dealTimer);
    var steps = [];
    var pCards = [takeCard(), takeCard()];
    var bCards = [takeCard(), takeCard()];
    steps.push({ side: "player", card: pCards[0] });
    steps.push({ side: "banker", card: bCards[0] });
    steps.push({ side: "player", card: pCards[1] });
    steps.push({ side: "banker", card: bCards[1] });
    var p0 = (pCards[0].value + pCards[1].value) % 10;
    var b0 = (bCards[0].value + bCards[1].value) % 10;
    var p3 = null;
    var playerDrew = false;
    var bankerDrew = false;
    if (p0 < 8 && b0 < 8) {
      if (p0 <= 5) {
        playerDrew = true;
        p3 = takeCard();
        pCards.push(p3);
        steps.push({ side: "player", card: p3 });
        var draw = false;
        if (b0 <= 2) draw = true;
        else if (b0 === 3) draw = p3.value !== 8;
        else if (b0 === 4) draw = p3.value >= 2 && p3.value <= 7;
        else if (b0 === 5) draw = p3.value >= 4 && p3.value <= 7;
        else if (b0 === 6) draw = p3.value === 6 || p3.value === 7;
        if (draw) {
          bankerDrew = true;
          var b3 = takeCard();
          bCards.push(b3);
          steps.push({ side: "banker", card: b3 });
        }
      } else if (b0 <= 5) {
        bankerDrew = true;
        var extra = takeCard();
        bCards.push(extra);
        steps.push({ side: "banker", card: extra });
      }
    }
    var pEl = document.getElementById("player-cards");
    var bEl = document.getElementById("banker-cards");
    var pTot = document.getElementById("player-total");
    var bTot = document.getElementById("banker-total");
    var rule = document.getElementById("deal-rule");
    var winner = document.getElementById("deal-winner");
    if (!pEl) return;
    pEl.innerHTML = "";
    bEl.innerHTML = "";
    pTot.textContent = "";
    bTot.textContent = "";
    rule.textContent = tr("deal.wait", "Dealing…");
    winner.textContent = "";

    function show(index) {
      if (index >= steps.length) {
        var pt = 0;
        var bt = 0;
        pCards.forEach(function (c) { pt += c.value; });
        bCards.forEach(function (c) { bt += c.value; });
        pt %= 10;
        bt %= 10;
        pTot.textContent = String(pt);
        bTot.textContent = String(bt);
        rule.textContent = ruleSentence(p0, b0, p3 ? p3.rank : "", playerDrew, bankerDrew);
        winner.textContent = pt === bt ? tr("deal.tie", "Tie. The stake would push.") : pt > bt ? tr("deal.player", "Player wins the hand.") : tr("deal.banker", "Banker wins the hand. A Banker win pays 95% of the stake, rounded down to the cent.");
        return;
      }
      var step = steps[index];
      (step.side === "player" ? pEl : bEl).appendChild(cardEl(step.card));
      var delay = reduceMotion ? 0 : 280;
      dealTimer = window.setTimeout(function () { show(index + 1); }, delay);
    }
    show(0);
  }

  function longest(flags) {
    var best = 0;
    var run = 0;
    var prev = "";
    flags.forEach(function (f) {
      if (f === prev && f !== "tie") run += 1;
      else run = f === "tie" ? 0 : 1;
      if (f !== "tie" && run > best) best = run;
      prev = f === "tie" ? prev : f;
    });
    return best;
  }

  function dealShoe() {
    var values = [];
    var v, n, k;
    for (v = 0; v <= 9; v++) {
      n = (v === 0 ? 16 : 4) * 8;
      for (k = 0; k < n; k++) values.push(v);
    }
    for (var s = values.length - 1; s > 0; s--) {
      var j = Math.floor(Math.random() * (s + 1));
      var tmp = values[s];
      values[s] = values[j];
      values[j] = tmp;
    }
    var i = 0;
    var flags = [];
    var guard = 0;
    while (values.length - i > 14 && guard < 120) {
      var hand = window.WabSim.evaluateHand(values.slice(i));
      i += hand.used;
      flags.push(hand.winner === 1 ? "banker" : hand.winner === -1 ? "player" : "tie");
      guard += 1;
    }
    var box = document.getElementById("beads");
    var note = document.getElementById("streak-note");
    if (!box) return;
    box.innerHTML = "";
    var counts = { banker: 0, player: 0, tie: 0 };
    flags.forEach(function (f) {
      counts[f] += 1;
      var dot = document.createElement("i");
      dot.className = f;
      box.appendChild(dot);
    });
    var bRun = 0;
    var pRun = 0;
    var run = 0;
    var prev = "";
    flags.forEach(function (f) {
      if (f === "tie") return;
      run = f === prev ? run + 1 : 1;
      prev = f;
      if (f === "banker") bRun = Math.max(bRun, run);
      else pRun = Math.max(pRun, run);
    });
    note.textContent = tr("streak.note", "{hands} hands in this shoe. Banker {banker}, Player {player}, Tie {tie}. Longest Banker run {bRun}. Longest Player run {pRun}. Neither run changes the next hand. Longest either-side run counted through ties: {either}.", {
      hands: flags.length, banker: counts.banker, player: counts.player, tie: counts.tie, bRun: bRun, pRun: pRun, either: longest(flags)
    });
  }

  function settings() {
    return window.WabCalc && window.WabCalc.api ? window.WabCalc.api.read() : null;
  }

  function refreshLessons(cfg) {
    if (!cfg) return;
    document.querySelectorAll("[data-lesson]").forEach(function (node) {
      var id = node.getAttribute("data-lesson");
      var lesson = LESSONS[id];
      if (!lesson) return;
      var on = cfg.strategy === lesson.strategy && Number(cfg.winGoalPct) === lesson.win && Number(cfg.stopLossPct) === lesson.stop;
      var copy = tr("lesson." + id, LESSON_COPY[id]);
      node.textContent = on
        ? tr("lesson.loaded", "Loaded in the calculator above: {copy}", { copy: copy })
        : tr("lesson.reload", "This chapter uses {copy} Use the link again to reload it.", { copy: copy });
    });
  }

  function goalLine(cfg) {
    if (cfg.winGoalPct <= 0) return tr("goal.none", "No win goal");
    return tr("goal.line", "{money} (+{pct}%)", { money: moneyPlain(cfg.bankroll * (1 + cfg.winGoalPct / 100)), pct: cfg.winGoalPct });
  }
  function stopLine(cfg) {
    if (cfg.stopLossPct >= 100) return tr("stop.nofit", "Only when a bet will not fit");
    return tr("stop.line", "{money} (−{pct}%)", { money: moneyPlain(cfg.bankroll * (1 - cfg.stopLossPct / 100)), pct: cfg.stopLossPct });
  }

  function fillPlan(cfg) {
    var summary = document.getElementById("plan-summary");
    var meta = document.getElementById("plan-meta");
    if (!summary || !cfg) return;
    summary.textContent = tr("plan.summary", "{name} on a {bank} bankroll, {unit} units. Win goal: {goal}. Stop-loss: {stop}. Time cap: {hands} hands.", {
      name: nameOf(cfg.strategy), bank: moneyPlain(cfg.bankroll), unit: moneyPlain(cfg.unit), goal: goalLine(cfg), stop: stopLine(cfg), hands: cfg.maxHands
    });
    meta.textContent = tr("plan.meta", "Table maximum {max}. {units} units deep. The average of many trips with these rules is still a loss. That is the house edge, paid more slowly.", {
      max: moneyPlain(cfg.tableMax), units: (cfg.bankroll / cfg.unit).toFixed(0)
    });
  }

  function fillCard(cfg, force) {
    if (!cfg || (cardEdited && !force)) return;
    var map = {
      "card-strategy": nameOf(cfg.strategy),
      "card-bank": moneyPlain(cfg.bankroll),
      "card-unit": moneyPlain(cfg.unit),
      "card-win": goalLine(cfg),
      "card-stop": stopLine(cfg),
      "card-hands": tr("card.hands", "{n} hands", { n: cfg.maxHands })
    };
    Object.keys(map).forEach(function (id) {
      var input = document.getElementById(id);
      if (input) input.value = map[id];
    });
  }

  function cardLines() {
    function val(id) {
      var node = document.getElementById(id);
      return node ? node.value : "";
    }
    return [
      tr("pdf.title", "Walk-Away Card"),
      tr("pdf.rule", "The session is over when any line hits."),
      tr("pdf.strategy", "Strategy: {v}", { v: val("card-strategy") }),
      tr("pdf.bank", "Bankroll: {v}", { v: val("card-bank") }),
      tr("pdf.unit", "Unit: {v}", { v: val("card-unit") }),
      tr("pdf.win", "Win goal: {v}", { v: val("card-win") }),
      tr("pdf.stop", "Stop-loss: {v}", { v: val("card-stop") }),
      tr("pdf.time", "Time cap: {v}", { v: val("card-hands") }),
      tr("pdf.age", "21+. Education and entertainment."),
      tr("pdf.edge", "No system beats the house edge."),
      "1-800-GAMBLER"
    ];
  }

  function pdfEscape(text) {
    return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  }

  function downloadPdf() {
    var lines = cardLines();
    var y = 740;
    var commands = ["BT"];
    lines.forEach(function (line, index) {
      var size = index === 0 ? 18 : 12;
      commands.push("/F1 " + size + " Tf");
      commands.push("1 0 0 1 56 " + y + " Tm (" + pdfEscape(line) + ") Tj");
      y -= index === 0 ? 28 : 18;
    });
    commands.push("ET");
    var stream = commands.join("\n");
    var objects = [];
    objects.push("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n");
    objects.push("2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n");
    objects.push("3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n");
    objects.push("4 0 obj << /Length " + stream.length + " >> stream\n" + stream + "\nendstream\nendobj\n");
    objects.push("5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n");
    var body = "%PDF-1.4\n";
    var xref = [0];
    objects.forEach(function (obj) {
      xref.push(body.length);
      body += obj;
    });
    var start = body.length;
    body += "xref\n0 " + (objects.length + 1) + "\n";
    body += "0000000000 65535 f \n";
    xref.slice(1).forEach(function (pos) {
      body += String(pos).padStart(10, "0") + " 00000 n \n";
    });
    body += "trailer << /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF";
    var blob = new Blob([body], { type: "application/pdf" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "walk-away-card.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function rowCells(cells) {
    var tr = document.createElement("tr");
    cells.forEach(function (text) {
      var td = document.createElement("td");
      td.textContent = text;
      tr.appendChild(td);
    });
    return tr;
  }

  function baseConfig(cfg, extra) {
    var seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    return Object.assign({
      bankroll: cfg.bankroll,
      unit: cfg.unit,
      tableMax: cfg.tableMax,
      strategy: cfg.strategy,
      winGoalPct: cfg.winGoalPct,
      stopLossPct: cfg.stopLossPct,
      maxHands: cfg.maxHands,
      trips: 6000,
      seed: seed
    }, extra || {});
  }

  function runCompare() {
    var cfg = settings();
    var status = document.getElementById("compare-status");
    var body = document.getElementById("compare-body");
    if (!cfg || !body) return;
    compareSeen = true;
    status.textContent = tr("compare.wait", "Dealing 6,000 trips of each strategy with your current rules…");
    body.innerHTML = "";
    var configs = ORDER.map(function (id, index) {
      return baseConfig(cfg, { strategy: id, seed: (cfg.seed || 1) + index + 17 });
    });
    runCompareBatch(configs, function (results) {
      body.innerHTML = "";
      results.forEach(function (res, index) {
        body.appendChild(rowCells([
          nameOf(ORDER[index]),
          pct(res.pLeaveAhead),
          signed(res.avgWin),
          signed(res.avgLoss),
          signed(res.expected),
          pct(res.riskOfRuin),
          String(Math.round(res.avgHands))
        ]));
      });
      var negative = results.every(function (res) { return res.expected < 0; });
      settleHash();
      status.textContent = negative
        ? tr("compare.neg", "Every expected result in this draw is negative. Leaving ahead more often did not flip the sign.")
        : tr("compare.wobble", "One draw can wobble. Run it again before treating a positive blip as an edge. The published study has no positive row.");
    }, function (message) {
      status.textContent = message;
    });
  }

  function runTime() {
    var cfg = settings();
    var status = document.getElementById("time-status");
    var capBody = document.getElementById("time-body");
    var openBody = document.getElementById("time-open-body");
    var caption = document.getElementById("time-cap-caption");
    if (!cfg || !capBody) return;
    timeSeen = true;
    var caps = [40, 100, 200, 400];
    status.textContent = tr("time.wait", "Dealing four caps with your win goal, then four with the goal removed…");
    var configs = [];
    caps.forEach(function (hands, index) {
      configs.push(baseConfig(cfg, { maxHands: hands, trips: 5000, seed: 500 + index }));
    });
    caps.forEach(function (hands, index) {
      configs.push(baseConfig(cfg, { maxHands: hands, winGoalPct: 0, trips: 5000, seed: 900 + index }));
    });
    runTimeBatch(configs, function (results) {
      caption.textContent = tr("time.caption", "{name}, win goal {win}%, stop {stop}%", { name: nameOf(cfg.strategy), win: cfg.winGoalPct, stop: cfg.stopLossPct });
      capBody.innerHTML = "";
      openBody.innerHTML = "";
      results.slice(0, 4).forEach(function (res, index) {
        capBody.appendChild(rowCells([
          String(caps[index]),
          pct(res.pLeaveAhead),
          signed(res.expected),
          String(Math.round(res.avgHands)),
          pct(res.riskOfRuin)
        ]));
      });
      results.slice(4).forEach(function (res, index) {
        openBody.appendChild(rowCells([
          String(caps[index]),
          pct(res.pLeaveAhead),
          signed(res.expected),
          String(Math.round(res.avgHands)),
          pct(res.riskOfRuin)
        ]));
      });
      status.textContent = tr("time.done", "Shorter caps usually lose less per trip because fewer hands were dealt, not because the edge moved. A tight win goal already ends many trips before the cap matters.");
      settleHash();
    }, function (message) {
      status.textContent = message;
    });
  }

  function runEdge() {
    var live = document.getElementById("edge-live");
    if (!live) return;
    edgeSeen = true;
    if (edgeWorker) edgeWorker.terminate();
    edgeWorker = new Worker("/js/worker.js");
    edgeWorker.onmessage = function (event) {
      var msg = event.data || {};
      if (!msg.edge) return;
      var e = msg.edge;
      live.textContent = tr("edge.live", "This draw, {hands} hands: Banker {banker}%, Player {player}%, Tie {tie}%. House edge about {edgeB}% on Banker and {edgeP}% on Player. A short sample wobbles around the published 1.06% and 1.24%.", {
        hands: e.hands.toLocaleString(loc()),
        banker: (e.pBanker * 100).toFixed(2),
        player: (e.pPlayer * 100).toFixed(2),
        tie: (e.pTie * 100).toFixed(2),
        edgeB: (e.bankerHouseEdge * 100).toFixed(2),
        edgeP: (e.playerHouseEdge * 100).toFixed(2)
      });
    };
    edgeWorker.postMessage({ cmd: "edge", job: 1, hands: 500000, seed: (Date.now() % 100000) + 3 });
  }

  function whenSeen(id, fn) {
    var el = document.getElementById(id);
    if (!el) return;
    if ((window.location.hash || "").replace(/^#/, "") === id) {
      fn();
      return;
    }
    if (!("IntersectionObserver" in window)) {
      fn();
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; })) {
        io.disconnect();
        fn();
      }
    }, { rootMargin: "120px" });
    io.observe(el);
  }

  var compareTimer = 0;
  var timeTimer = 0;
  window.addEventListener("wab:settings", function (event) {
    var cfg = event.detail;
    refreshLessons(cfg);
    fillPlan(cfg);
    fillCard(cfg, false);
    if (compareSeen) {
      window.clearTimeout(compareTimer);
      compareTimer = window.setTimeout(runCompare, 700);
    }
    if (timeSeen) {
      window.clearTimeout(timeTimer);
      timeTimer = window.setTimeout(runTime, 700);
    }
  });

  document.getElementById("deal-again").addEventListener("click", dealHand);
  document.getElementById("streak-again").addEventListener("click", dealShoe);
  document.getElementById("compare-again").addEventListener("click", runCompare);
  document.getElementById("time-again").addEventListener("click", runTime);
  document.getElementById("print-card").addEventListener("click", function () {
    document.body.classList.add("print-card");
    window.print();
  });
  window.addEventListener("afterprint", function () {
    document.body.classList.remove("print-card");
  });
  document.getElementById("download-pdf").addEventListener("click", downloadPdf);
  document.getElementById("card-sync").addEventListener("click", function () {
    cardEdited = false;
    fillCard(settings(), true);
  });
  ["card-strategy", "card-bank", "card-unit", "card-win", "card-stop", "card-hands"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", function () { cardEdited = true; });
  });

  window.WabCalc.mount("#trip-calc", { autoRun: true });
  var initial = settings();
  if (initial) {
    refreshLessons(initial);
    fillPlan(initial);
    fillCard(initial, true);
  }

  whenSeen("deal", dealHand);
  whenSeen("streaks", dealShoe);
  whenSeen("house-edge", runEdge);
  whenSeen("compare", runCompare);
  whenSeen("time-cap", runTime);

  var userScrolled = false;
  window.addEventListener("wheel", function () { userScrolled = true; }, { passive: true });
  window.addEventListener("touchmove", function () { userScrolled = true; }, { passive: true });
  function settleHash() {
    if (userScrolled) return;
    var id = (window.location.hash || "").replace(/^#/, "");
    var target = id && document.getElementById(id);
    if (target) target.scrollIntoView();
  }
  window.addEventListener("hashchange", function () {
    userScrolled = false;
    settleHash();
  });
  window.addEventListener("wab:painted", function () {
    if (window.location.hash && window.location.hash !== "#bankroll") settleHash();
  });
  [0, 80, 400].forEach(function (delay) {
    window.setTimeout(settleHash, delay);
  });
})();
