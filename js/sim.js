/* Walk Away Baccarat — in-browser shoe simulator.
   8-deck punto banco, standard third-card rules, 14-card cut.
   Banker wins pay floor(bet * 95 / 100) cents (5% commission, dropped fractions).
   Ties push. Progressions do not move on a tie.
   Nothing here is a system for beating the house. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.WabSim = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var CUT = 402; // 416 - 14. A hand starts only when more than 14 cards remain.
  var STRAT = {
    flat_banker: 0,
    flat_player: 1,
    martingale: 2,
    paroli: 3,
    fibonacci: 4,
    one_three_two_six: 5,
    oscar: 6
  };

  var STRATEGIES = [
    { id: "flat_banker", label: "Flat Banker", side: "Banker", blurb: "One unit on Banker every hand. The honest baseline, and the lowest house edge of the two even-money bets." },
    { id: "flat_player", label: "Flat Player", side: "Player", blurb: "One unit on Player every hand. Pays 1 to 1, with a slightly higher house edge than Banker." },
    { id: "martingale", label: "Martingale", side: "Banker", blurb: "Banker. Double after a loss, return to one unit after a win. Ties hold the stake. The table maximum and your bankroll cap the double." },
    { id: "paroli", label: "Paroli", side: "Banker", blurb: "Banker. Press winners: 1 unit, then 2, then 4, then back to 1. Any loss resets to 1." },
    { id: "fibonacci", label: "Fibonacci", side: "Banker", blurb: "Banker. Sequence 1, 1, 2, 3, 5… Step one forward after a loss and two back after a win. Ties hold the step." },
    { id: "one_three_two_six", label: "1-3-2-6", side: "Banker", blurb: "Banker. A four-bet winning series: 1, 3, 2, then 6 units, then back to 1. Any loss resets to 1." },
    { id: "oscar", label: "Oscar's Grind", side: "Banker", blurb: "Banker. Each cycle aims for one unit after the 5% commission ($23.75 on a $25 bet). A loss repeats the bet. A win raises one unit, never past the smallest bet that would finish the cycle, and never under one unit. Ties hold. At the goal, start again at one unit." }
  ];

  /* Banker draws (1) or stands (0), indexed by bankerTotal * 10 + playerThird. */
  var BANKER_DRAW = new Uint8Array(80);
  (function () {
    var bt, p3, d;
    for (bt = 0; bt <= 7; bt++) {
      for (p3 = 0; p3 <= 9; p3++) {
        d = 0;
        if (bt <= 2) d = 1;
        else if (bt === 3) d = p3 !== 8 ? 1 : 0;
        else if (bt === 4) d = p3 >= 2 && p3 <= 7 ? 1 : 0;
        else if (bt === 5) d = p3 >= 4 && p3 <= 7 ? 1 : 0;
        else if (bt === 6) d = p3 === 6 || p3 === 7 ? 1 : 0;
        BANKER_DRAW[bt * 10 + p3] = d;
      }
    }
  })();

  var POW2 = new Float64Array(41);
  POW2[0] = 1;
  for (var i = 1; i < POW2.length; i++) POW2[i] = POW2[i - 1] * 2;

  function buildFib(pair) {
    var f = pair ? [1, 1] : [1, 2];
    var n;
    while (f.length < 64) {
      n = f[f.length - 1] + f[f.length - 2];
      f.push(n > 1000000 ? 1000000 : n);
    }
    return f;
  }

  function mulberry32(seed) {
    var a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
  }

  function fillShoe(shoe) {
    var i = 0;
    var v, k, n;
    for (v = 0; v <= 9; v++) {
      n = (v === 0 ? 16 : 4) * 8;
      for (k = 0; k < n; k++) shoe[i++] = v;
    }
  }

  function shuffle(shoe, rnd) {
    var i, j, tmp;
    for (i = 415; i > 0; i--) {
      j = rnd() % (i + 1);
      tmp = shoe[i];
      shoe[i] = shoe[j];
      shoe[j] = tmp;
    }
  }

  function bankerProfit(betCents) {
    return Math.floor((betCents * 95) / 100);
  }

  /* Book Ch 12. Amounts are cents. outcome: 1 win, -1 loss, 0 tie. */
  function oscarAdvance(cycle, wanted, bet, unit, outcome) {
    var goal = bankerProfit(unit);
    if (!outcome) return { cycle: cycle, wanted: wanted };
    if (outcome === 1) {
      cycle += bankerProfit(bet);
      if (cycle >= goal) return { cycle: 0, wanted: unit };
      var raised = wanted + unit;
      var need = Math.floor(((goal - cycle) * 100 + 94) / 95);
      return { cycle: cycle, wanted: Math.max(unit, Math.min(raised, need)) };
    }
    return { cycle: cycle - bet, wanted: wanted };
  }

  /* Deal one hand from an explicit card list. Used to lock the tableau. */
  function evaluateHand(cards) {
    var i = 0;
    function take() {
      if (i >= cards.length) throw new Error("shoe exhausted in evaluateHand");
      return cards[i++];
    }
    var p1 = take();
    var b1 = take();
    var p2 = take();
    var b2 = take();
    var pt = p1 + p2;
    if (pt >= 10) pt -= 10;
    var bt = b1 + b2;
    if (bt >= 10) bt -= 10;
    var p3 = -1;
    if (pt < 8 && bt < 8) {
      if (pt <= 5) {
        p3 = take();
        pt += p3;
        if (pt >= 10) pt -= 10;
        if (BANKER_DRAW[bt * 10 + p3]) {
          bt += take();
          if (bt >= 10) bt -= 10;
        }
      } else if (bt <= 5) {
        bt += take();
        if (bt >= 10) bt -= 10;
      }
    }
    var winner = pt === bt ? 0 : pt > bt ? -1 : 1;
    return { winner: winner, player: pt, banker: bt, used: i, playerThird: p3 };
  }

  function normalize(config) {
    var bankroll = Number(config.bankroll);
    var unit = Number(config.unit);
    var tableMax = config.tableMax == null ? unit * 80 : Number(config.tableMax);
    var winGoalPct = Number(config.winGoalPct);
    var stopLossPct = Number(config.stopLossPct);
    var maxHands = config.maxHands | 0;
    var trips = config.trips | 0;
    var strategy = config.strategy;
    if (!STRAT.hasOwnProperty(strategy)) throw new Error("Unknown strategy");
    if (!(bankroll > 0) || !(unit > 0) || !(tableMax > 0)) throw new Error("Money inputs must be positive");
    if (unit - bankroll > 1e-9) throw new Error("Bet is larger than the bankroll");
    if (unit - tableMax > 1e-9) throw new Error("Bet is larger than the table maximum");
    if (!(maxHands >= 1)) throw new Error("Max hands must be at least 1");
    if (!(trips >= 1)) throw new Error("Run at least one trip");
    return {
      bankrollCents: Math.round(bankroll * 100),
      unitCents: Math.round(unit * 100),
      tableMaxCents: Math.round(tableMax * 100),
      winGoalPct: winGoalPct,
      stopLossPct: stopLossPct,
      maxHands: maxHands > 5000 ? 5000 : maxHands,
      trips: trips > 200000 ? 200000 : trips,
      sid: STRAT[strategy],
      strategy: strategy,
      seed: (config.seed >>> 0) || 1,
      fibRetreat: config.fibRetreat == null ? 2 : config.fibRetreat | 0,
      fibPair: config.fibPair !== false,
      allIn: config.allIn !== false
    };
  }

  function run(config, onProgress) {
    var cfg = normalize(config);
    var trips = cfg.trips;
    var sid = cfg.sid;
    var unitCents = cfg.unitCents;
    var tableMaxCents = cfg.tableMaxCents;
    var start = cfg.bankrollCents;
    var maxHands = cfg.maxHands;
    var useWin = cfg.winGoalPct > 0;
    var winTarget = start + Math.round((start * cfg.winGoalPct) / 100);
    var useStop = cfg.stopLossPct < 100;
    var stopLine = start - Math.round((start * cfg.stopLossPct) / 100);
    var allIn = cfg.allIn;
    var fibRetreat = cfg.fibRetreat > 0 ? cfg.fibRetreat : 1;
    var fib = buildFib(cfg.fibPair);
    var fibMax = fib.length - 1;
    var paroli = [1, 2, 4];
    var otss = [1, 3, 2, 6];

    var rnd = mulberry32(cfg.seed);
    var shoe = new Uint8Array(416);
    fillShoe(shoe);
    var idx = CUT; // force a shuffle before the first hand

    var pnls = new Int32Array(trips);
    var aheadN = 0;
    var behindN = 0;
    var evenN = 0;
    var sumWin = 0;
    var sumLoss = 0;
    var sumPnl = 0;
    var sumHands = 0;
    var ruins = 0;
    var hitWin = 0;
    var hitStop = 0;
    var hitMax = 0;
    var sampleN = Math.min(100, trips);
    var sample = new Uint8Array(sampleN);
    var sampleStride = Math.max(1, Math.floor(trips / sampleN));

    var s, bank, hands, step, exit, units, desired, bet, p1, b1, p2, b2, pt, bt, p3, winner, pnl;
    var bankerSide = sid !== 1;
    var oscarCycle, oscarWant, oscarNext;

    for (s = 0; s < trips; s++) {
      bank = start;
      hands = 0;
      step = 0;
      oscarCycle = 0;
      oscarWant = unitCents;
      exit = 0; // 1 win, 2 stop, 3 ruin, 4 max

      while (true) {
        if (bank < unitCents) {
          exit = 3;
          break;
        }
        if (hands > 0 && useWin && bank >= winTarget) {
          exit = 1;
          break;
        }
        if (hands > 0 && useStop && bank <= stopLine) {
          exit = 2;
          break;
        }
        if (hands >= maxHands) {
          exit = 4;
          break;
        }

        if (sid === 6) desired = oscarWant;
        else {
          if (sid <= 1) units = 1;
          else if (sid === 2) units = POW2[step > 40 ? 40 : step];
          else if (sid === 3) units = paroli[step > 2 ? 2 : step];
          else if (sid === 4) units = fib[step > fibMax ? fibMax : step];
          else units = otss[step > 3 ? 3 : step];
          desired = units * unitCents;
        }
        if (desired > tableMaxCents) desired = tableMaxCents;
        bet = desired;
        if (bet > bank) {
          if (!allIn) {
            exit = 3;
            break;
          }
          bet = bank;
        }
        if (bet < unitCents) {
          exit = 3;
          break;
        }

        if (idx >= CUT) {
          shuffle(shoe, rnd);
          idx = 0;
        }
        p1 = shoe[idx++];
        b1 = shoe[idx++];
        p2 = shoe[idx++];
        b2 = shoe[idx++];
        pt = p1 + p2;
        if (pt >= 10) pt -= 10;
        bt = b1 + b2;
        if (bt >= 10) bt -= 10;
        winner = 0;
        if (pt < 8 && bt < 8) {
          if (pt <= 5) {
            p3 = shoe[idx++];
            pt += p3;
            if (pt >= 10) pt -= 10;
            if (BANKER_DRAW[bt * 10 + p3]) {
              bt += shoe[idx++];
              if (bt >= 10) bt -= 10;
            }
          } else if (bt <= 5) {
            bt += shoe[idx++];
            if (bt >= 10) bt -= 10;
          }
        }
        if (pt > bt) winner = -1;
        else if (bt > pt) winner = 1;

        if (sid === 6) {
          if (winner === 1) bank += bankerProfit(bet);
          else if (winner === -1) bank -= bet;
          oscarNext = oscarAdvance(oscarCycle, oscarWant, bet, unitCents, winner);
          oscarCycle = oscarNext.cycle;
          oscarWant = oscarNext.wanted;
        } else if (winner !== 0) {
          if (bankerSide) {
            if (winner === 1) {
              bank += Math.floor((bet * 95) / 100);
              if (sid === 2) step = 0;
              else if (sid === 3) step = step >= 2 ? 0 : step + 1;
              else if (sid === 4) {
                step -= fibRetreat;
                if (step < 0) step = 0;
              } else if (sid === 5) step = step >= 3 ? 0 : step + 1;
            } else {
              bank -= bet;
              if (sid === 2) step = step >= 40 ? 40 : step + 1;
              else if (sid === 3 || sid === 5) step = 0;
              else if (sid === 4) step = step >= fibMax ? fibMax : step + 1;
            }
          } else if (winner === -1) {
            bank += bet;
          } else {
            bank -= bet;
          }
        }
        hands++;
      }

      pnl = bank - start;
      pnls[s] = pnl;
      sumPnl += pnl;
      sumHands += hands;
      if (pnl > 0) {
        aheadN++;
        sumWin += pnl;
      } else if (pnl < 0) {
        behindN++;
        sumLoss += pnl;
      } else evenN++;
      if (exit === 3) ruins++;
      else if (exit === 1) hitWin++;
      else if (exit === 2) hitStop++;
      else hitMax++;
      if (s % sampleStride === 0) {
        var slot = s / sampleStride;
        if (slot < sampleN) sample[slot] = pnl > 0 ? 1 : pnl < 0 ? 2 : 0;
      }
      if (onProgress && ((s + 1) % 2500 === 0 || s + 1 === trips)) onProgress(s + 1, trips);
    }

    var sorted = pnls.slice().sort();
    var mid = trips >> 1;
    var medianCents = trips % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

    return {
      trips: trips,
      seed: cfg.seed,
      strategy: cfg.strategy,
      pLeaveAhead: aheadN / trips,
      pBehind: behindN / trips,
      pEven: evenN / trips,
      avgWin: aheadN ? sumWin / aheadN / 100 : 0,
      avgLoss: behindN ? sumLoss / behindN / 100 : 0,
      expected: sumPnl / trips / 100,
      median: medianCents / 100,
      riskOfRuin: ruins / trips,
      avgHands: sumHands / trips,
      pHitWinGoal: hitWin / trips,
      pHitStop: hitStop / trips,
      pHitMax: hitMax / trips,
      pRuin: ruins / trips,
      sample: Array.prototype.slice.call(sample, 0, sampleN),
      rules: {
        fibRetreat: fibRetreat,
        fibPair: cfg.fibPair,
        allIn: allIn
      }
    };
  }

  function houseEdge(hands, seed) {
    hands = hands | 0 || 1000000;
    var rnd = mulberry32((seed >>> 0) || 20261129);
    var shoe = new Uint8Array(416);
    fillShoe(shoe);
    var idx = CUT;
    var banker = 0;
    var player = 0;
    var ties = 0;
    var h, p1, b1, p2, b2, pt, bt, p3;
    for (h = 0; h < hands; h++) {
      if (idx >= CUT) {
        shuffle(shoe, rnd);
        idx = 0;
      }
      p1 = shoe[idx++];
      b1 = shoe[idx++];
      p2 = shoe[idx++];
      b2 = shoe[idx++];
      pt = p1 + p2;
      if (pt >= 10) pt -= 10;
      bt = b1 + b2;
      if (bt >= 10) bt -= 10;
      if (pt < 8 && bt < 8) {
        if (pt <= 5) {
          p3 = shoe[idx++];
          pt += p3;
          if (pt >= 10) pt -= 10;
          if (BANKER_DRAW[bt * 10 + p3]) {
            bt += shoe[idx++];
            if (bt >= 10) bt -= 10;
          }
        } else if (bt <= 5) {
          bt += shoe[idx++];
          if (bt >= 10) bt -= 10;
        }
      }
      if (pt === bt) ties++;
      else if (bt > pt) banker++;
      else player++;
    }
    var bankerEv = (banker * 95 - player * 100) / hands / 100;
    var playerEv = (player * 100 - banker * 100) / hands / 100;
    return {
      hands: hands,
      pBanker: banker / hands,
      pPlayer: player / hands,
      pTie: ties / hands,
      bankerHouseEdge: -bankerEv,
      playerHouseEdge: -playerEv
    };
  }

  return {
    STRATEGIES: STRATEGIES,
    run: run,
    houseEdge: houseEdge,
    evaluateHand: evaluateHand,
    bankerProfit: bankerProfit,
    oscarAdvance: oscarAdvance,
    normalize: normalize
  };
});
