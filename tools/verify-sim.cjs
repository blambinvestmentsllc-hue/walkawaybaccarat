#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const sim = require("../js/sim.js");

const quick = process.argv.includes("--quick");
const sweep = process.argv.includes("--sweep") || !quick;
const csvPath = path.join(__dirname, "..", "data", "session_results.csv");

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exitCode = 1;
    throw new Error(msg);
  }
}

function tableau() {
  const naturalPlayer = sim.evaluateHand([4, 1, 5, 1]);
  assert(naturalPlayer.winner === -1 && naturalPlayer.used === 4, "player natural");
  const naturalBanker = sim.evaluateHand([1, 5, 1, 4]);
  assert(naturalBanker.winner === 1 && naturalBanker.used === 4, "banker natural");
  // Player 2+3=5 draws 8, total 3. Banker 1+2=3 stands on player third 8. Tie.
  const stand = sim.evaluateHand([2, 1, 3, 2, 8, 9]);
  assert(stand.winner === 0 && stand.used === 5 && stand.player === 3 && stand.banker === 3, "banker stands on 3 vs 8");
  // Player stands 6 (4+2). Banker 5 (1+4) draws.
  const draw = sim.evaluateHand([4, 1, 2, 4, 3]);
  assert(draw.used === 5 && draw.player === 6, "banker draws when player stands on 6 and banker has 5");
  // Player 1+1=2 draws 6, total 8. Banker 0+5=5 draws on 6.
  const b6 = sim.evaluateHand([1, 0, 1, 5, 6, 1]);
  assert(b6.used === 6 && b6.banker === 6 && b6.player === 8 && b6.winner === -1, "banker 5 draws on player third 6");
  assert(sim.bankerProfit(2500) === 2375, "25 dollar banker win pays 23.75");
  console.log("tableau and commission: ok");
}

function edges() {
  const hands = quick ? 400000 : 2000000;
  const t0 = Date.now();
  const e = sim.houseEdge(hands, 20261129);
  const ms = Date.now() - t0;
  console.log(
    "house edge",
    hands,
    "hands in",
    ms + "ms",
    "B",
    (e.pBanker * 100).toFixed(3) + "%",
    "P",
    (e.pPlayer * 100).toFixed(3) + "%",
    "T",
    (e.pTie * 100).toFixed(3) + "%",
    "HE banker",
    (e.bankerHouseEdge * 100).toFixed(3) + "%",
    "HE player",
    (e.playerHouseEdge * 100).toFixed(3) + "%"
  );
  assert(Math.abs(e.pBanker - 0.4586) < 0.004, "banker probability off: " + e.pBanker);
  assert(Math.abs(e.pPlayer - 0.4462) < 0.004, "player probability off: " + e.pPlayer);
  assert(Math.abs(e.pTie - 0.0952) < 0.003, "tie probability off: " + e.pTie);
  assert(e.bankerHouseEdge > 0.009 && e.bankerHouseEdge < 0.0125, "banker edge off: " + e.bankerHouseEdge);
  assert(e.playerHouseEdge > 0.0105 && e.playerHouseEdge < 0.0145, "player edge off: " + e.playerHouseEdge);
}

function loadCsv() {
  const lines = fs.readFileSync(csvPath, "utf8").trim().split(/\n/);
  const head = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    const row = {};
    head.forEach((h, i) => {
      row[h] = cells[i];
    });
    return row;
  });
}

function strategyId(name) {
  if (name === "one_three_two_six_banker") return "one_three_two_six";
  if (name === "martingale_banker") return "martingale";
  if (name === "paroli_banker") return "paroli";
  if (name === "fibonacci_banker") return "fibonacci";
  return name;
}

function runRow(row, trips, extra) {
  const win = Math.round(Number(row.stop_win_pct) * 100);
  const stop = Math.round(Number(row.stop_loss_pct) * 100);
  return sim.run(
    Object.assign(
      {
        bankroll: 1000,
        unit: 25,
        tableMax: 2000,
        strategy: strategyId(row.strategy),
        winGoalPct: win,
        stopLossPct: stop,
        maxHands: 200,
        trips: trips,
        seed: 20261129
      },
      extra || {}
    )
  );
}

function report(label, row, result) {
  const p = Number(row.p_leave_ahead);
  const ev = Number(row.ev_per_session_usd);
  const ruin = Number(row.risk_of_ruin);
  const hands = Number(row.avg_hands_played);
  const dp = (result.pLeaveAhead - p) * 100;
  const dEv = result.expected - ev;
  const dRuin = (result.riskOfRuin - ruin) * 100;
  const dHands = result.avgHands - hands;
  console.log(
    label.padEnd(28),
    row.strategy.padEnd(26),
    "win",
    row.stop_win_pct,
    "stop",
    row.stop_loss_pct,
    "p",
    (result.pLeaveAhead * 100).toFixed(2) + "%",
    "vs",
    (p * 100).toFixed(2) + "%",
    "(" + (dp >= 0 ? "+" : "") + dp.toFixed(2) + "pp)",
    "ev",
    result.expected.toFixed(2),
    "vs",
    ev.toFixed(2),
    "(" + (dEv >= 0 ? "+" : "") + dEv.toFixed(2) + ")",
    "ruin",
    (result.riskOfRuin * 100).toFixed(2) + "%",
    "vs",
    (ruin * 100).toFixed(2) + "%",
    "hands",
    result.avgHands.toFixed(1),
    "vs",
    hands.toFixed(1),
    "dHands",
    dHands.toFixed(1),
    "dRuin",
    dRuin.toFixed(2)
  );
  return { dp, dEv, dRuin, dHands };
}

function main() {
  tableau();
  edges();
  const rows = loadCsv();
  const focusNames = new Set([
    "flat_banker",
    "flat_player",
    "martingale_banker",
    "paroli_banker",
    "one_three_two_six_banker",
    "fibonacci_banker"
  ]);

  if (sweep && !quick) {
    const fibRows = rows.filter(
      (r) => r.strategy === "fibonacci_banker" && (r.stop_win_pct === "0.1" || r.stop_win_pct === "0.0")
    );
    const variants = [
      { label: "fib retreat2 pair", extra: { fibRetreat: 2, fibPair: true } },
      { label: "fib retreat1 pair", extra: { fibRetreat: 1, fibPair: true } },
      { label: "fib retreat2 single", extra: { fibRetreat: 2, fibPair: false } },
      { label: "fib retreat1 single", extra: { fibRetreat: 1, fibPair: false } }
    ];
    console.log("\nFibonacci sweep (8,000 trips)");
    variants.forEach((v) => {
      fibRows.forEach((row) => {
        if (!(row.stop_win_pct === "0.1" && (row.stop_loss_pct === "0.5" || row.stop_loss_pct === "1.0"))) return;
        const result = runRow(row, 8000, v.extra);
        report(v.label, row, result);
      });
    });
    console.log("\nAll-in vs refuse, martingale +10% / play-to-zero (8,000 trips)");
    const mart = rows.find((r) => r.strategy === "martingale_banker" && r.stop_win_pct === "0.1" && r.stop_loss_pct === "1.0");
    report("mart all-in", mart, runRow(mart, 8000, { allIn: true }));
    report("mart refuse", mart, runRow(mart, 8000, { allIn: false }));
  }

  const trips = quick ? 8000 : 20000;
  console.log("\nCanonical check,", trips, "trips");
  const keys = [
    ["flat_banker", "0.0", "0.5"],
    ["flat_banker", "0.1", "0.5"],
    ["flat_banker", "0.25", "0.5"],
    ["flat_player", "0.1", "0.5"],
    ["flat_player", "0.0", "0.5"],
    ["martingale_banker", "0.1", "1.0"],
    ["martingale_banker", "0.1", "0.5"],
    ["paroli_banker", "0.1", "0.5"],
    ["one_three_two_six_banker", "0.1", "0.5"],
    ["fibonacci_banker", "0.1", "0.5"],
    ["fibonacci_banker", "0.1", "1.0"]
  ];
  let worst = 0;
  keys.forEach(([name, win, stop]) => {
    const row = rows.find((r) => r.strategy === name && r.stop_win_pct === win && r.stop_loss_pct === stop);
    const result = runRow(row, trips, {});
    const diff = report("default", row, result);
    worst = Math.max(worst, Math.abs(diff.dp));
    const limit = name.indexOf("fibonacci") === 0 ? 4 : 2.5;
    if (Math.abs(diff.dp) > limit) {
      console.error("OUT OF TOLERANCE", name, win, stop, diff.dp);
      process.exitCode = 1;
    }
  });

  if (!quick) {
    console.log("\nFull 48-row scan at", trips, "trips (tolerance 3.5pp leave-ahead)");
    rows.forEach((row) => {
      if (!focusNames.has(row.strategy)) return;
      const result = runRow(row, Math.min(trips, 12000), {});
      const diff = report("scan", row, result);
      if (Math.abs(diff.dp) > 3.5) {
        console.error("SCAN OUT", row.strategy, row.stop_win_pct, row.stop_loss_pct, diff.dp.toFixed(2));
        process.exitCode = 1;
      }
    });
  }

  console.log(process.exitCode ? "\nVERIFICATION FAILED" : "\nVERIFICATION PASSED", "worst focus |dp|", worst.toFixed(2) + "pp");
}

main();
