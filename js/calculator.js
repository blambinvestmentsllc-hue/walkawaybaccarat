/* Trip Bankroll Calculator. Renders into a container and runs WabSim in a worker. */
(function () {
  var PRESETS = [
    { id: "goal", label: "Book: +10% / −50%", strategy: "flat_banker", win: 10, stop: 50, bankroll: 1000, unit: 25, hands: 200 },
    { id: "sit", label: "No win goal", strategy: "flat_banker", win: 0, stop: 50, bankroll: 1000, unit: 25, hands: 200 },
    { id: "mart", label: "Martingale 89 / 11", strategy: "martingale", win: 10, stop: 100, bankroll: 1000, unit: 25, hands: 200 },
    { id: "martstop", label: "Martingale with a stop", strategy: "martingale", win: 10, stop: 50, bankroll: 1000, unit: 25, hands: 200 }
  ];

  var LESSONS = {
    "leave-ahead": { strategy: "flat_banker", win: 10, stop: 50 },
    goals: { strategy: "flat_banker", win: 10, stop: 50 },
    "flat-banker": { strategy: "flat_banker", win: 10, stop: 50 },
    martingale: { strategy: "martingale", win: 10, stop: 100 },
    paroli: { strategy: "paroli", win: 10, stop: 50 },
    fibonacci: { strategy: "fibonacci", win: 10, stop: 50 },
    "time-cap": { strategy: "flat_banker", win: 10, stop: 50 }
  };

  var ALIAS = {
    "flat-banker": { strategy: "flat_banker", win: 10, stop: 50 },
    flat_banker: { strategy: "flat_banker", win: 10, stop: 50 },
    "flat-player": { strategy: "flat_player", win: 10, stop: 50 },
    flat_player: { strategy: "flat_player", win: 10, stop: 50 },
    martingale: { strategy: "martingale", win: 10, stop: 100 },
    paroli: { strategy: "paroli", win: 10, stop: 50 },
    fibonacci: { strategy: "fibonacci", win: 10, stop: 50 },
    "1-3-2-6": { strategy: "one_three_two_six", win: 10, stop: 50 },
    "1326": { strategy: "one_three_two_six", win: 10, stop: 50 },
    "one-three-two-six": { strategy: "one_three_two_six", win: 10, stop: 50 }
  };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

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

  function money(n, digits) {
    if (!isFinite(n)) return "—";
    var d = digits == null ? (Math.abs(n) >= 20 ? 0 : 2) : digits;
    var body = Math.abs(n).toLocaleString(loc(), {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
    if (n < 0) return "−$" + body;
    if (n > 0) return "+$" + body;
    return "$0";
  }

  function moneyAbs(n, digits) {
    var d = digits == null ? 0 : digits;
    return "$" + Math.abs(n).toLocaleString(loc(), {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function pct(p, digits) {
    return (p * 100).toFixed(digits == null ? 1 : digits) + "%";
  }

  function field(id, label, type, value, attrs) {
    var wrap = el("div", "field");
    var lab = el("label");
    lab.htmlFor = id;
    lab.textContent = label;
    var input = document.createElement("input");
    input.id = id;
    input.type = type;
    input.value = value;
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        input.setAttribute(key, attrs[key]);
      });
    }
    wrap.appendChild(lab);
    wrap.appendChild(input);
    return { wrap: wrap, input: input };
  }

  function mount(selector, options) {
    var root = typeof selector === "string" ? document.querySelector(selector) : selector;
    if (!root || !window.WabSim) return;
    options = options || {};
    var strategies = window.WabSim.STRATEGIES;
    var tableTouched = false;
    var job = 0;
    var worker = null;
    var started = false;

    root.innerHTML = "";
    root.classList.add("calc");

    var presetRow = el("div", "presets");
    presetRow.setAttribute("role", "group");
    presetRow.setAttribute("aria-label", tr("aria.presets", "Book setups"));
    PRESETS.forEach(function (preset) {
      var btn = el("button", "preset", tr("preset." + preset.id, preset.label));
      btn.type = "button";
      btn.dataset.preset = preset.id;
      presetRow.appendChild(btn);
    });

    var form = el("form", "calc-form");
    form.noValidate = true;

    var bank = field("wab-bankroll", tr("field.bankroll", "Bankroll"), "number", "1000", { min: "1", max: "1000000", step: "1", inputmode: "decimal" });
    var unit = field("wab-unit", tr("field.bet", "Bet size"), "number", "25", { min: "1", max: "100000", step: "1", inputmode: "decimal" });
    var hands = field("wab-hands", tr("field.hands", "Max hands"), "number", "200", { min: "1", max: "1000", step: "1", inputmode: "numeric" });

    var stratWrap = el("div", "field");
    var stratLab = el("label", null, tr("field.strategy", "Strategy"));
    stratLab.htmlFor = "wab-strategy";
    var strat = document.createElement("select");
    strat.id = "wab-strategy";
    strategies.forEach(function (s) {
      var opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = tr("name." + s.id, s.label);
      strat.appendChild(opt);
    });
    stratWrap.appendChild(stratLab);
    stratWrap.appendChild(strat);

    var win = field("wab-win", tr("field.win", "Win goal"), "range", "10", { min: "0", max: "100", step: "1" });
    var winNum = document.createElement("input");
    winNum.type = "number";
    winNum.className = "pair";
    winNum.min = "0";
    winNum.max = "100";
    winNum.step = "1";
    winNum.value = "10";
    winNum.setAttribute("aria-label", tr("aria.winPct", "Win goal percent"));
    win.input.classList.add("slider");
    var winLine = el("p", "equiv");
    var winRow = el("div", "slider-row");
    winRow.appendChild(win.input);
    winRow.appendChild(winNum);
    win.wrap.appendChild(winRow);
    win.wrap.appendChild(winLine);

    var stop = field("wab-stop", tr("field.stop", "Stop-loss"), "range", "50", { min: "0", max: "100", step: "1" });
    var stopNum = document.createElement("input");
    stopNum.type = "number";
    stopNum.className = "pair";
    stopNum.min = "0";
    stopNum.max = "100";
    stopNum.step = "1";
    stopNum.value = "50";
    stopNum.setAttribute("aria-label", tr("aria.stopPct", "Stop-loss percent"));
    stop.input.classList.add("slider");
    var stopLine = el("p", "equiv");
    var stopRow = el("div", "slider-row");
    stopRow.appendChild(stop.input);
    stopRow.appendChild(stopNum);
    stop.wrap.appendChild(stopRow);
    stop.wrap.appendChild(stopLine);

    var tripsWrap = el("div", "field");
    var tripsLab = el("label", null, tr("field.trips", "Trips to simulate"));
    tripsLab.htmlFor = "wab-trips";
    var trips = document.createElement("select");
    trips.id = "wab-trips";
    [["5000", "5k", "5,000 — a quick look"], ["20000", "20k", "20,000 — a stable read"], ["100000", "100k", "100,000 — the study size"]].forEach(function (pair) {
      var opt = document.createElement("option");
      opt.value = pair[0];
      opt.textContent = tr("trip." + pair[1], pair[2]);
      if (pair[0] === "20000") opt.selected = true;
      trips.appendChild(opt);
    });
    tripsWrap.appendChild(tripsLab);
    tripsWrap.appendChild(trips);

    var grid = el("div", "calc-grid");
    [bank.wrap, unit.wrap, stratWrap, hands.wrap, win.wrap, stop.wrap, tripsWrap].forEach(function (n) {
      grid.appendChild(n);
    });

    var blurb = el("p", "blurb");
    var caution = el("p", "caution");
    caution.hidden = true;

    var advanced = document.createElement("details");
    advanced.className = "advanced";
    var summary = document.createElement("summary");
    summary.textContent = tr("adv.summary", "Table maximum");
    var table = field("wab-tablemax", tr("field.tableMax", "Table maximum"), "number", "2000", { min: "1", step: "1", inputmode: "decimal" });
    var advNote = el("p", "fine", tr("adv.note", "The study caps any bet at $2,000, which is 80 units when the bet is $25. Leave this at 80× the bet size unless you know the table’s max."));
    advanced.appendChild(summary);
    advanced.appendChild(table.wrap);
    advanced.appendChild(advNote);

    var actions = el("div", "calc-actions");
    var runBtn = el("button", "btn btn-felt", tr("btn.run", "Run {n} trips", { n: "20,000" }));
    runBtn.type = "submit";
    var formError = el("p", "form-error");
    formError.setAttribute("role", "alert");
    actions.appendChild(runBtn);
    actions.appendChild(formError);

    form.appendChild(grid);
    form.appendChild(blurb);
    form.appendChild(caution);
    form.appendChild(advanced);
    form.appendChild(actions);

    var out = el("div", "calc-out");
    out.setAttribute("aria-live", "polite");
    var progress = el("div", "progress");
    progress.hidden = true;
    var bar = el("div", "meter");
    var barFill = el("span");
    bar.appendChild(barFill);
    var progressText = el("p", "progress-text", tr("progress.prep", "Preparing the shoe…"));
    progress.appendChild(bar);
    progress.appendChild(progressText);

    var result = el("div", "result");
    result.hidden = true;
    var kicker = el("p", "kicker", tr("kicker.ahead", "Leave ahead"));
    var big = el("p", "big");
    big.dataset.result = "leave-ahead";
    var stats = el("dl", "stats");
    var dots = el("div", "dotgrid mini");
    dots.setAttribute("aria-hidden", "true");
    var legend = el("p", "legend");
    legend.innerHTML = tr("legend.html", '<i class="a"></i> Ahead in this sample <i class="b"></i> Behind');
    var published = el("p", "published");
    var exits = el("p", "exits");
    var again = el("p", "fine");
    result.appendChild(kicker);
    result.appendChild(big);
    result.appendChild(stats);
    result.appendChild(dots);
    result.appendChild(legend);
    result.appendChild(exits);
    result.appendChild(published);
    result.appendChild(again);

    var placeholder = el("div", "placeholder");
    placeholder.appendChild(el("p", "kicker", tr("placeholder.kicker", "One draw of the shoe")));
    placeholder.appendChild(el("p", null, tr("placeholder.body", "Set the bankroll you can actually lose, then run the trips. The percentage will move a little each time. The house edge will not.")));

    out.appendChild(progress);
    out.appendChild(result);
    out.appendChild(placeholder);

    var rules = document.createElement("details");
    rules.className = "rules";
    var rulesSummary = document.createElement("summary");
    rulesSummary.textContent = tr("rules.summary", "What this deals");
    var rulesBody = el(
      "div",
      "rules-body",
      tr("rules.body", "Eight decks, shuffled, with a 14-card cut. Standard punto banco third-card rules. A Banker win pays 95% of the stake, rounded down to the cent. A Player win pays 1 to 1. Ties return the stake and do not move a progression. Martingale doubles after a loss and returns to one unit after a win, capped by the table maximum and by whatever is left of the bankroll. Paroli bets 1, then 2, then 4 units and resets on a loss or after the series. 1-3-2-6 bets that series and resets the same way. Fibonacci is 1, 1, 2, 3, 5… one step forward after a loss, two steps back after a win. The win goal and stop-loss are checked after each hand. Ruin means the bankroll can no longer cover one unit.")
    );
    rules.appendChild(rulesSummary);
    rules.appendChild(rulesBody);

    var layout = el("div", "calc-layout");
    layout.appendChild(form);
    layout.appendChild(out);
    root.appendChild(presetRow);
    root.appendChild(layout);
    root.appendChild(rules);

    function num(input) {
      return Number(String(input.value).replace(/,/g, ""));
    }

    function syncTable() {
      if (tableTouched) return;
      var u = num(unit.input);
      if (u > 0) table.input.value = String(Math.round(u * 80));
    }

    function describe() {
      var found = strategies.filter(function (s) { return s.id === strat.value; })[0];
      blurb.textContent = found ? tr("blurb." + found.id, found.blurb) : "";
      var risky = (strat.value === "martingale" || strat.value === "fibonacci") && num(stopNum) >= 100;
      caution.hidden = !risky;
      caution.textContent = risky
        ? tr("caution.nostop", "This setup has no stop-loss. A losing streak can take the entire bankroll. That is the Martingale bargain: more trips finish ahead, and the ones that don’t finish empty.")
        : "";
    }

    function equivalents() {
      var b = num(bank.input);
      var w = num(winNum);
      var s = num(stopNum);
      if (!(b > 0)) {
        winLine.textContent = "";
        stopLine.textContent = "";
        return;
      }
      winLine.textContent = w <= 0 ? tr("win.none", "No win goal — play until the stop or the hand cap.") : tr("win.leave", "Leave at {money} or more.", { money: moneyAbs(b * (1 + w / 100), 0) });
      stopLine.textContent = s >= 100 ? tr("stop.only", "Stop only when you cannot cover another bet.") : tr("stop.at", "Stop at {money} or less.", { money: moneyAbs(b * (1 - s / 100), 0) });
    }

    function readConfig() {
      syncTable();
      var config = {
        bankroll: num(bank.input),
        unit: num(unit.input),
        tableMax: num(table.input),
        strategy: strat.value,
        winGoalPct: num(winNum),
        stopLossPct: num(stopNum),
        maxHands: num(hands.input),
        trips: Number(trips.value),
        seed: (Date.now() ^ (Math.floor(Math.random() * 1e9))) >>> 0
      };
      var problems = [];
      if (!(config.bankroll >= 1)) problems.push(tr("err.bank", "Enter a bankroll of at least $1."));
      if (!(config.unit >= 1)) problems.push(tr("err.bet", "Enter a bet of at least $1."));
      if (config.unit > config.bankroll) problems.push(tr("err.bigger", "The bet can’t be larger than the bankroll."));
      if (!(config.tableMax >= config.unit)) problems.push(tr("err.table", "The table maximum has to cover at least one bet."));
      if (!(config.winGoalPct >= 0 && config.winGoalPct <= 100)) problems.push(tr("err.win", "Win goal has to be between 0 and 100%."));
      if (!(config.stopLossPct >= 0 && config.stopLossPct <= 100)) problems.push(tr("err.stop", "Stop-loss has to be between 0 and 100%."));
      if (!(config.maxHands >= 1 && config.maxHands <= 1000)) problems.push(tr("err.hands", "Max hands has to be between 1 and 1,000."));
      return { config: config, problems: problems };
    }

    function stat(term, value, key) {
      var wrap = el("div");
      var dt = el("dt", null, term);
      var dd = el("dd", null, value);
      if (key) dd.dataset.result = key;
      wrap.appendChild(dt);
      wrap.appendChild(dd);
      return wrap;
    }

    function paint(res, config) {
      result.hidden = false;
      placeholder.hidden = true;
      result.classList.toggle("is-ready", true);
      big.textContent = pct(res.pLeaveAhead);
      stats.innerHTML = "";
      stats.appendChild(stat(tr("stat.avgWin", "Average win"), money(res.avgWin), "avg-win"));
      stats.appendChild(stat(tr("stat.avgLoss", "Average loss"), money(res.avgLoss), "avg-loss"));
      stats.appendChild(stat(tr("stat.expected", "Expected result"), money(res.expected), "expected"));
      stats.appendChild(stat(tr("stat.ruin", "Risk of ruin"), pct(res.riskOfRuin), "ruin"));
      stats.appendChild(stat(tr("stat.median", "Median trip"), money(res.median), "median"));
      stats.appendChild(stat(tr("stat.hands", "Average hands"), String(Math.round(res.avgHands)), "hands"));

      dots.innerHTML = "";
      res.sample.forEach(function (flag) {
        var dot = document.createElement("i");
        dot.className = flag === 1 ? "a" : flag === 2 ? "b" : "e";
        dots.appendChild(dot);
      });

      var parts = [];
      if (config.winGoalPct > 0) parts.push(tr("exits.goal", "{pct} hit the win goal", { pct: pct(res.pHitWinGoal, 1) }));
      if (config.stopLossPct < 100) parts.push(tr("exits.stop", "{pct} hit the stop", { pct: pct(res.pHitStop, 1) }));
      parts.push(tr("exits.cap", "{pct} hit the hand cap", { pct: pct(res.pHitMax, 1) }));
      parts.push(tr("exits.dead", "{pct} could not continue", { pct: pct(res.pRuin, 1) }));
      exits.textContent = tr("exits.lead", "How the trips ended: {parts}.", { parts: parts.join(" · ") });

      var ref = lookup(config);
      if (ref) {
        published.textContent = tr("pub.study", "Published study, 100,000 trips, same rules: {ahead} leave ahead, average win {win}, average loss {loss}, expected {expected}, ruin {ruin}. Your run will sit close to that and not on top of it.", {
          ahead: pct(ref.pLeaveAhead),
          win: money(ref.avgWin, 2),
          loss: money(ref.avgLoss, 2),
          expected: money(ref.expected, 2),
          ruin: pct(ref.riskOfRuin)
        });
      } else {
        published.textContent = tr("pub.custom", "These inputs aren’t one of the 48 published rows (those use a $1,000 bankroll, a $25 bet, a $2,000 table max, and a 200-hand cap). The rules of the shoe are the same.");
      }
      again.textContent = tr("again.line", "One draw of {trips} trips. Run it again and the percentage moves. The sign of the average does not. Seed {seed}.", {
        trips: res.trips.toLocaleString(loc()),
        seed: res.seed
      });
      window.dispatchEvent(new CustomEvent("wab:painted"));
    }

    function lookup(config) {
      var ref = window.WAB_REFERENCE;
      if (!ref) return null;
      if (Math.abs(config.bankroll - 1000) > 0.01) return null;
      if (Math.abs(config.unit - 25) > 0.01) return null;
      if (Math.abs(config.tableMax - 2000) > 0.01) return null;
      if (Number(config.maxHands) !== 200) return null;
      var key = [config.strategy, config.winGoalPct, config.stopLossPct].join("|");
      return ref[key] || null;
    }

    function setProgress(done, total) {
      progress.hidden = false;
      var ratio = total ? done / total : 0;
      barFill.style.width = Math.round(ratio * 100) + "%";
      progressText.textContent = tr("progress.deal", "Dealing trip {done} of {total}", {
        done: done.toLocaleString(loc()),
        total: total.toLocaleString(loc())
      });
    }

    function run() {
      var parsed = readConfig();
      if (parsed.problems.length) {
        formError.textContent = parsed.problems[0];
        return;
      }
      formError.textContent = "";
      job += 1;
      var current = job;
      if (worker) worker.terminate();
      worker = new Worker("/js/worker.js");
      runBtn.disabled = true;
      runBtn.textContent = tr("btn.dealing", "Dealing…");
      setProgress(0, parsed.config.trips);
      worker.onmessage = function (event) {
        var msg = event.data || {};
        if (msg.job !== current) return;
        if (msg.type === "progress") setProgress(msg.done, msg.total);
        else if (msg.type === "done") {
          progress.hidden = true;
          runBtn.disabled = false;
          runBtn.textContent = tr("btn.again", "Run again");
          paint(msg.result, parsed.config);
        } else if (msg.type === "error") {
          progress.hidden = true;
          runBtn.disabled = false;
          runBtn.textContent = tr("btn.again", "Run again");
          formError.textContent = msg.message === "The simulation failed." ? tr("simFail", "The simulation failed.") : msg.message;
        }
      };
      worker.onerror = function () {
        if (current !== job) return;
        progress.hidden = true;
        runBtn.disabled = false;
        runBtn.textContent = tr("btn.again", "Run again");
        formError.textContent = tr("loadFail", "The simulator didn’t load. Refresh the page and run it again.");
      };
      worker.postMessage({ job: current, config: parsed.config });
    }

    var notifyTimer = 0;
    function notify() {
      window.clearTimeout(notifyTimer);
      notifyTimer = window.setTimeout(function () {
        var parsed = readConfig();
        if (parsed.problems.length) return;
        window.dispatchEvent(new CustomEvent("wab:settings", { detail: parsed.config }));
      }, 30);
    }

    function lessonFromHash() {
      var id = (window.location.hash || "").replace(/^#/, "").toLowerCase();
      return LESSONS[id] || null;
    }

    function applyPreset(preset) {
      if (preset.strategy) strat.value = preset.strategy;
      if (preset.win != null) {
        win.input.value = String(preset.win);
        winNum.value = String(preset.win);
      }
      if (preset.stop != null) {
        stop.input.value = String(preset.stop);
        stopNum.value = String(preset.stop);
      }
      if (preset.bankroll) bank.input.value = String(preset.bankroll);
      if (preset.unit) unit.input.value = String(preset.unit);
      if (preset.hands) hands.input.value = String(preset.hands);
      if (preset.bankroll || preset.unit) tableTouched = false;
      syncTable();
      describe();
      equivalents();
      notify();
      if (runBtn.textContent !== tr("btn.dealing", "Dealing…")) {
        runBtn.textContent = result.hidden
          ? tr("btn.run", "Run {n} trips", { n: Number(trips.value).toLocaleString(loc()) })
          : tr("btn.again", "Run again");
      }
    }

    function readQuery() {
      var params = new URLSearchParams(window.location.search);
      var alias = ALIAS[(params.get("s") || "").toLowerCase()];
      if (alias) applyPreset({ strategy: alias.strategy, win: alias.win, stop: alias.stop, bankroll: 1000, unit: 25, hands: 200 });
      function take(name, input) {
        if (!params.has(name)) return;
        input.value = params.get(name);
      }
      take("bankroll", bank.input);
      take("unit", unit.input);
      take("hands", hands.input);
      take("table", table.input);
      if (params.has("table")) tableTouched = true;
      if (params.has("strategy") && ALIAS[params.get("strategy")] ) {
        strat.value = ALIAS[params.get("strategy")].strategy || params.get("strategy");
      } else if (params.has("strategy")) {
        var known = strategies.some(function (s) { return s.id === params.get("strategy"); });
        if (known) strat.value = params.get("strategy");
      }
      if (params.has("win")) {
        win.input.value = params.get("win");
        winNum.value = params.get("win");
      }
      if (params.has("stop")) {
        stop.input.value = params.get("stop");
        stopNum.value = params.get("stop");
      }
      if (params.has("trips") && ["5000", "20000", "100000"].indexOf(params.get("trips")) >= 0) {
        trips.value = params.get("trips");
      }
      var lesson = lessonFromHash();
      if (lesson) applyPreset(lesson);
    }

    presetRow.addEventListener("click", function (event) {
      var btn = event.target.closest("button");
      if (!btn) return;
      var preset = PRESETS.filter(function (p) { return p.id === btn.dataset.preset; })[0];
      if (!preset) return;
      applyPreset(preset);
      run();
    });

    function couple(range, number) {
      range.addEventListener("input", function () {
        number.value = range.value;
        equivalents();
        describe();
        notify();
      });
      number.addEventListener("input", function () {
        var v = num(number);
        if (v < 0) v = 0;
        if (v > 100) v = 100;
        range.value = String(v);
        equivalents();
        describe();
        notify();
      });
    }
    couple(win.input, winNum);
    couple(stop.input, stopNum);

    unit.input.addEventListener("input", function () {
      syncTable();
      equivalents();
      notify();
    });
    bank.input.addEventListener("input", function () {
      equivalents();
      notify();
    });
    hands.input.addEventListener("input", notify);
    strat.addEventListener("change", function () {
      describe();
      notify();
    });
    table.input.addEventListener("input", function () { tableTouched = true; });
    trips.addEventListener("change", function () {
      if (runBtn.disabled) return;
      runBtn.textContent = result.hidden
        ? tr("btn.run", "Run {n} trips", { n: Number(trips.value).toLocaleString(loc()) })
        : tr("btn.again", "Run again");
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      run();
    });

    readQuery();
    if (!tableTouched) syncTable();
    describe();
    equivalents();
    notify();
    runBtn.textContent = tr("btn.run", "Run {n} trips", { n: Number(trips.value).toLocaleString(loc()) });

    window.addEventListener("hashchange", function () {
      var lesson = lessonFromHash();
      if (!lesson) return;
      applyPreset(lesson);
      run();
    });

    window.WabCalc.api = {
      read: function () {
        var parsed = readConfig();
        return parsed.problems.length ? null : parsed.config;
      },
      apply: function (preset) {
        applyPreset(preset);
        run();
      }
    };

    if (options.autoRun === "visible" && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (!started && entries.some(function (e) { return e.isIntersecting; })) {
          started = true;
          io.disconnect();
          run();
        }
      }, { rootMargin: "160px" });
      io.observe(root);
    } else if (options.autoRun !== false) {
      started = true;
      run();
    }
  }

  window.WabCalc = { mount: mount };
})();
