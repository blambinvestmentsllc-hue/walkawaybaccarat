#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const csv = fs.readFileSync(path.join(__dirname, "..", "data", "session_results.csv"), "utf8").trim().split(/\n/);
const head = csv[0].split(",");
const rows = csv.slice(1).map((line) => {
  const cells = line.split(",");
  const row = {};
  head.forEach((h, i) => { row[h] = cells[i]; });
  return row;
});

function strategyId(name) {
  return name
    .replace("_banker", "")
    .replace("one_three_two_six", "one_three_two_six");
}

const names = {
  flat_banker: "Flat Banker",
  flat_player: "Flat Player",
  martingale: "Martingale",
  paroli: "Paroli",
  fibonacci: "Fibonacci",
  one_three_two_six: "1-3-2-6"
};

const ref = {};
rows.forEach((row) => {
  const id = row.strategy.replace(/_banker$/, "");
  const win = Math.round(Number(row.stop_win_pct) * 100);
  const stop = Math.round(Number(row.stop_loss_pct) * 100);
  ref[id + "|" + win + "|" + stop] = {
    pLeaveAhead: Number(row.p_leave_ahead),
    avgWin: Number(row.avg_win_when_ahead_usd),
    avgLoss: Number(row.avg_loss_when_behind_usd),
    expected: Number(row.ev_per_session_usd),
    median: Number(row.median_pnl_usd),
    riskOfRuin: Number(row.risk_of_ruin),
    avgHands: Number(row.avg_hands_played),
    pHitWinGoal: Number(row.p_hit_win_goal),
    pHitStop: Number(row.p_hit_stop_loss),
    pHitMax: Number(row.p_hit_max_hands)
  };
});

fs.writeFileSync(
  path.join(__dirname, "..", "js", "reference.js"),
  "/* Published 100,000-trip study. $1,000 bankroll, $25 units, $2,000 table max, 200-hand cap. */\nwindow.WAB_REFERENCE = " + JSON.stringify(ref) + ";\n"
);

function usd(n) {
  const v = Number(n);
  const sign = v < 0 ? "−" : v > 0 ? "+" : "";
  return sign + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function pct(n) {
  return (Number(n) * 100).toFixed(1) + "%";
}

const body = rows.map((row) => {
  const id = row.strategy.replace(/_banker$/, "");
  const win = Number(row.stop_win_pct) === 0 ? "None" : "+" + Math.round(Number(row.stop_win_pct) * 100) + "%";
  const stop = Number(row.stop_loss_pct) >= 1 ? "Play to $0" : "−" + Math.round(Number(row.stop_loss_pct) * 100) + "%";
  return `<tr><td>${names[id]}</td><td>${win}</td><td>${stop}</td><td>${pct(row.p_leave_ahead)}</td><td>${usd(row.avg_win_when_ahead_usd)}</td><td>${usd(row.avg_loss_when_behind_usd)}</td><td>${usd(row.ev_per_session_usd)}</td><td>${usd(row.median_pnl_usd)}</td><td>${pct(row.risk_of_ruin)}</td><td>${Number(row.avg_hands_played).toFixed(0)}</td></tr>`;
}).join("\n");

const page = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>100,000-trip results — Walk Away Baccarat</title>
  <meta name="description" content="All 48 setups from the Walk Away Baccarat study. 100,000 trips each. Every expected value is negative.">
  <link rel="canonical" href="https://walkawaybaccarat.com/results/">
  <meta property="og:title" content="100,000-trip results">
  <meta property="og:description" content="The full study. Every expected value is negative.">
  <meta property="og:url" content="https://walkawaybaccarat.com/results/">
  <meta property="og:image" content="https://walkawaybaccarat.com/assets/og.png">
  <meta name="theme-color" content="#0e2419">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">
  <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png">
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="/css/styles.css">
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-JTS0P93C1Z"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());

    gtag('config', 'G-JTS0P93C1Z');
  </script>
</head>
<body class="page-plain">
  <header class="site-header">
    <div class="bar">
      <a class="wordmark" href="/"><span>Walk Away</span> Baccarat</a>
      <nav aria-label="Primary"><a href="/try/">Calculator</a><a href="/results/" aria-current="page">Study</a><a href="/method/">Method</a></nav>
    </div>
  </header>
  <main>
    <article class="wrap help-card">
      <p class="kicker">Nothing hidden</p>
      <h1>100,000 trips, 48 setups</h1>
      <p>$1,000 bankroll, $25 units, $2,000 table maximum, 200-hand cap, 8-deck shoe. “Play to $0” is a 100% stop: the only exit besides the hand cap is being unable to bet. Every expected result is negative. Rerun a row with your own numbers on the <a href="/try/">calculator</a>.</p>
      <div class="table-wrap">
        <table>
          <caption>The published study</caption>
          <thead>
            <tr><th>Strategy</th><th>Win goal</th><th>Stop</th><th>Leave ahead</th><th>Avg win</th><th>Avg loss</th><th>Expected</th><th>Median</th><th>Ruin</th><th>Hands</th></tr>
          </thead>
          <tbody>
${body}
          </tbody>
        </table>
      </div>
    </article>
  </main>
</body>
</html>
`;

fs.mkdirSync(path.join(__dirname, "..", "results"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "..", "results", "index.html"), page);
console.log("reference keys", Object.keys(ref).length);
