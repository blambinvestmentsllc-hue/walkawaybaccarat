/* Walk Away Baccarat — table engine.
   Ported from Brad's Dragon Count Trainer (EZ Baccarat, 8-deck shoe,
   Oscar-style round on Banker, Dragon 7 true count) and extended with
   the book systems. Play money. No system here beats the house edge. */
(function (global) {
  "use strict";

  var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  var SUITS = ["♠", "♥", "♦", "♣"];
  var RED = { "♥": 1, "♦": 1 };

  var CASINOS = [
    {
      id: "vegas",
      name: "Vegas Strip",
      city: "Las Vegas",
      blurb: "The demo room. A hundred hands, then the game begins.",
      felt: "classic",
      free: true,
      buyIn: 500,
      min: 5,
      max: 100,
      unit: 10,
      step: 5,
      goalPct: 0.2,
      stopPct: 0.6,
      trailPct: 0.1
    },
    {
      id: "atlantic",
      name: "Atlantic City",
      city: "Atlantic City",
      blurb: "Salt air, brighter lights, a higher rail.",
      felt: "boardwalk",
      free: false,
      buyIn: 1000,
      min: 10,
      max: 250,
      unit: 25,
      step: 10,
      goalPct: 0.2,
      stopPct: 0.6,
      trailPct: 0.1
    },
    {
      id: "singapore",
      name: "Marina Bay",
      city: "Singapore",
      blurb: "A quiet room. The limits do the talking.",
      felt: "marina",
      free: false,
      buyIn: 2500,
      min: 25,
      max: 500,
      unit: 50,
      step: 25,
      goalPct: 0.2,
      stopPct: 0.6,
      trailPct: 0.1
    },
    {
      id: "macau",
      name: "Macau",
      city: "Macau",
      blurb: "The imperial room. Big units, same walk-away rule.",
      felt: "imperial",
      free: false,
      buyIn: 10000,
      min: 50,
      max: 2000,
      unit: 100,
      step: 50,
      goalPct: 0.2,
      stopPct: 0.6,
      trailPct: 0.1
    },
    {
      id: "montecarlo",
      name: "Monte Carlo",
      city: "Monte Carlo",
      blurb: "The salon. If you can leave here on time, you can leave anywhere.",
      felt: "salon",
      free: false,
      buyIn: 25000,
      min: 100,
      max: 5000,
      unit: 250,
      step: 100,
      goalPct: 0.2,
      stopPct: 0.6,
      trailPct: 0.1
    }
  ];

  var SYSTEMS = [
    {
      id: "free",
      name: "Free play",
      short: "Free",
      book: "Play your way",
      kind: "free",
      free: true,
      side: null,
      blurb: "Bet however you like. No system, no lecture.",
      challenge: "",
      quiz: []
    },
    {
      id: "flat-banker",
      name: "Flat bet",
      short: "Flat",
      book: "Flat Banker",
      preview: true,
      free: false,
      side: "banker",
      blurb: "The same unit, every hand, on Banker. The house favorite, played flat.",
      challenge: "The Long Sit — 12 verified flat hands in one session, then walk away at your goal.",
      quiz: [
        {
          prompt: "New session. The unit is $10. What do you bet?",
          setup: {},
          choices: [
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Banker $20", side: "banker", amount: 20 },
            { t: "Player $10", side: "player", amount: 10 }
          ]
        },
        {
          prompt: "You just lost the $10 Banker bet. Next hand?",
          setup: {},
          choices: [
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Banker $20", side: "banker", amount: 20 },
            { t: "Sit out", side: "banker", amount: 0 }
          ]
        },
        {
          prompt: "You won three in a row. The unit is still $10. Next bet?",
          setup: {},
          choices: [
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Banker $30", side: "banker", amount: 30 },
            { t: "Banker $40", side: "banker", amount: 40 }
          ]
        }
      ]
    },
    {
      id: "flat-player",
      name: "Flat Player",
      short: "Flat P",
      book: "Flat Player",
      free: false,
      side: "player",
      blurb: "The same unit, every hand, on Player. No raises, no chase.",
      challenge: "Player's Nerve — 12 verified flat hands in one session, then walk away at your goal.",
      quiz: [
        {
          prompt: "New session. Unit $10. What do you bet?",
          setup: {},
          choices: [
            { t: "Player $10", side: "player", amount: 10 },
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Player $20", side: "player", amount: 20 }
          ]
        },
        {
          prompt: "Player just lost. Next hand?",
          setup: {},
          choices: [
            { t: "Player $10", side: "player", amount: 10 },
            { t: "Player $20", side: "player", amount: 20 },
            { t: "Switch to Banker $10", side: "banker", amount: 10 }
          ]
        },
        {
          prompt: "You are up four units. What changes?",
          setup: {},
          choices: [
            { t: "Nothing. Player $10", side: "player", amount: 10 },
            { t: "Press to $20", side: "player", amount: 20 },
            { t: "Parlay the win", side: "player", amount: 40 }
          ]
        }
      ]
    },
    {
      id: "martingale",
      name: "Martingale",
      short: "Martingale",
      book: "Martingale",
      free: false,
      side: "banker",
      blurb: "Double after a loss. Back to one unit after a win. The table max is the wall.",
      challenge: "The Long Red — survive a 6-loss streak without busting, going back to the unit when the double would pass the table max.",
      quiz: [
        {
          prompt: "You bet $10 and lost. The next bet is?",
          setup: { stake: 10 },
          after: { outcome: "lose", stake: 10 },
          choices: [
            { t: "Banker $20", side: "banker", amount: 20 },
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Banker $30", side: "banker", amount: 30 }
          ]
        },
        {
          prompt: "You doubled up to $80 and won. Next bet?",
          setup: { stake: 80 },
          after: { outcome: "win", stake: 80 },
          choices: [
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Banker $80", side: "banker", amount: 80 },
            { t: "Banker $160", side: "banker", amount: 160 }
          ]
        },
        {
          prompt: "The double wants $160. The table max is $100. You should?",
          setup: { stake: 160 },
          choices: [
            { t: "Back to $10", side: "banker", amount: 10 },
            { t: "Bet the max, $100", side: "banker", amount: 100 },
            { t: "Bet $160 anyway", side: "banker", amount: 160 }
          ]
        }
      ]
    },
    {
      id: "paroli",
      name: "Paroli",
      short: "Paroli",
      book: "Paroli",
      free: false,
      side: "banker",
      blurb: "Press the win twice, then take it back to one unit. A loss resets.",
      challenge: "Three Presses — complete three full Paroli cycles (three wins, then reset) in one session.",
      quiz: [
        {
          prompt: "You won the first unit. Next bet?",
          setup: { level: 0, stake: 10 },
          after: { outcome: "win", stake: 10 },
          choices: [
            { t: "Banker $20", side: "banker", amount: 20 },
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Banker $30", side: "banker", amount: 30 }
          ]
        },
        {
          prompt: "You won the $20 press. Next bet?",
          setup: { level: 1, stake: 20 },
          after: { outcome: "win", stake: 20 },
          choices: [
            { t: "Banker $40", side: "banker", amount: 40 },
            { t: "Banker $20", side: "banker", amount: 20 },
            { t: "Banker $60", side: "banker", amount: 60 }
          ]
        },
        {
          prompt: "You won the $40, the third win. Next bet?",
          setup: { level: 2, stake: 40 },
          after: { outcome: "win", stake: 40 },
          choices: [
            { t: "Back to $10", side: "banker", amount: 10 },
            { t: "Press to $80", side: "banker", amount: 80 },
            { t: "Stay at $40", side: "banker", amount: 40 }
          ]
        }
      ]
    },
    {
      id: "fibonacci",
      name: "Fibonacci",
      short: "Fibonacci",
      book: "Fibonacci",
      free: false,
      side: "banker",
      blurb: "One step forward on a loss. Two steps back on a win. The spiral, not a double.",
      challenge: "The Spiral — follow Fibonacci for 15 verified hands, then leave at your goal or your stop.",
      quiz: [
        {
          prompt: "You are on the first 1 and you lose. Next bet in units?",
          setup: { index: 0 },
          after: { outcome: "lose", stake: 10 },
          choices: [
            { t: "1 unit, $10", side: "banker", amount: 10 },
            { t: "2 units, $20", side: "banker", amount: 20 },
            { t: "3 units, $30", side: "banker", amount: 30 }
          ]
        },
        {
          prompt: "Sequence so far, you are on 3 units and you win. Two steps back lands on?",
          setup: { index: 3 },
          after: { outcome: "win", stake: 30 },
          choices: [
            { t: "1 unit, $10", side: "banker", amount: 10 },
            { t: "2 units, $20", side: "banker", amount: 20 },
            { t: "3 units, $30", side: "banker", amount: 30 }
          ]
        },
        {
          prompt: "A tie. You were betting 2 units. Next bet?",
          setup: { index: 2 },
          after: { outcome: "push", stake: 20 },
          choices: [
            { t: "2 units, $20", side: "banker", amount: 20 },
            { t: "1 unit, $10", side: "banker", amount: 10 },
            { t: "3 units, $30", side: "banker", amount: 30 }
          ]
        }
      ]
    },
    {
      id: "1326",
      name: "1-3-2-6",
      short: "1-3-2-6",
      book: "1-3-2-6",
      free: false,
      side: "banker",
      blurb: "A four-step ladder: 1, then 3, then 2, then 6. Any loss, or the top, sends you home to 1.",
      challenge: "The Ladder — win the 6-unit step, completing the 1-3-2-6, in a verified session.",
      quiz: [
        {
          prompt: "You won the opening 1 unit. Next bet?",
          setup: { index: 0 },
          after: { outcome: "win", stake: 10 },
          choices: [
            { t: "3 units, $30", side: "banker", amount: 30 },
            { t: "2 units, $20", side: "banker", amount: 20 },
            { t: "6 units, $60", side: "banker", amount: 60 }
          ]
        },
        {
          prompt: "You are on the 3-unit step and you lose. Next bet?",
          setup: { index: 1 },
          after: { outcome: "lose", stake: 30 },
          choices: [
            { t: "Back to 1 unit, $10", side: "banker", amount: 10 },
            { t: "On to 2 units, $20", side: "banker", amount: 20 },
            { t: "Repeat $30", side: "banker", amount: 30 }
          ]
        },
        {
          prompt: "You won the 2-unit step. The last rung is?",
          setup: { index: 2 },
          after: { outcome: "win", stake: 20 },
          choices: [
            { t: "6 units, $60", side: "banker", amount: 60 },
            { t: "4 units, $40", side: "banker", amount: 40 },
            { t: "3 units, $30", side: "banker", amount: 30 }
          ]
        }
      ]
    },
    {
      id: "dalembert",
      name: "D'Alembert",
      short: "D'Alembert",
      book: "D'Alembert",
      free: false,
      side: "banker",
      blurb: "Add one unit after a loss. Take one unit off after a win. Never below the base.",
      challenge: "Back to One — climb four units above the base, then ride wins all the way home to one unit.",
      quiz: [
        {
          prompt: "You lost a one-unit bet. Next bet?",
          setup: { level: 1 },
          after: { outcome: "lose", stake: 10 },
          choices: [
            { t: "2 units, $20", side: "banker", amount: 20 },
            { t: "1 unit, $10", side: "banker", amount: 10 },
            { t: "4 units, $40", side: "banker", amount: 40 }
          ]
        },
        {
          prompt: "You are at 4 units and you win. Next bet?",
          setup: { level: 4 },
          after: { outcome: "win", stake: 40 },
          choices: [
            { t: "3 units, $30", side: "banker", amount: 30 },
            { t: "2 units, $20", side: "banker", amount: 20 },
            { t: "4 units, $40", side: "banker", amount: 40 }
          ]
        },
        {
          prompt: "You are at 1 unit and you win. Next bet?",
          setup: { level: 1 },
          after: { outcome: "win", stake: 10 },
          choices: [
            { t: "Stay at 1 unit, $10", side: "banker", amount: 10 },
            { t: "Drop the bet", side: "banker", amount: 0 },
            { t: "Press to $20", side: "banker", amount: 20 }
          ]
        }
      ]
    },
    {
      id: "oscar",
      name: "Oscar's Grind",
      short: "Oscar",
      book: "Oscar's Grind",
      free: false,
      side: "banker",
      blurb: "One unit after the 5% commission ends the cycle. A loss repeats. A win raises one unit, never past the smallest bet that would finish the cycle.",
      challenge: "Three cycles — win three cycles of one unit in one night, then walk away at the goal.",
      quiz: [
        {
          prompt: "New cycle. The unit is $10. What do you bet?",
          setup: { cyc: 0, bet: 10, cycles: 0, why: "new" },
          choices: [
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Banker $20", side: "banker", amount: 20 },
            { t: "Player $10", side: "player", amount: 10 }
          ]
        },
        {
          prompt: "You lost $10. The cycle is −$10. Next bet?",
          setup: { cyc: 0, bet: 10, cycles: 0, why: "new" },
          after: { outcome: "lose", stake: 10 },
          choices: [
            { t: "Repeat Banker $10", side: "banker", amount: 10 },
            { t: "Raise to $20", side: "banker", amount: 20 },
            { t: "Banker $30", side: "banker", amount: 30 }
          ]
        },
        {
          prompt: "A new cycle. The $10 Banker bet wins $9.50, which is one unit after commission. Next bet?",
          setup: { cyc: 0, bet: 10, cycles: 0, why: "new" },
          after: { outcome: "win", stake: 10 },
          choices: [
            { t: "New cycle, Banker $10", side: "banker", amount: 10 },
            { t: "Press to $20", side: "banker", amount: 20 },
            { t: "Press to $30", side: "banker", amount: 30 }
          ]
        }
      ]
    },
    {
      id: "round",
      name: "Round",
      short: "Round",
      book: "Brad's grind",
      free: false,
      side: "banker",
      blurb: "Brad's grind. Win one unit on Banker, then start the round over. Losses repeat. The Dragon follows the count.",
      challenge: "Oscar's Night — finish three winning rounds, then walk away at your goal.",
      quiz: [
        {
          prompt: "New round. Where do you start?",
          setup: { cyc: 0, bet: 10, rounds: 0 },
          choices: [
            { t: "Banker $10", side: "banker", amount: 10 },
            { t: "Banker $20", side: "banker", amount: 20 },
            { t: "Player $10", side: "player", amount: 10 }
          ]
        },
        {
          prompt: "You lost $10. The round is −$10. Next Banker bet?",
          setup: { cyc: 0, bet: 10, rounds: 0 },
          after: { outcome: "lose", stake: 10 },
          choices: [
            { t: "Repeat $10", side: "banker", amount: 10 },
            { t: "Raise to $20", side: "banker", amount: 20 },
            { t: "Drop to $5", side: "banker", amount: 5 }
          ]
        },
        {
          prompt: "You won $10 and the round just reached +$10. Next bet?",
          setup: { cyc: 0, bet: 10, rounds: 0 },
          after: { outcome: "win", stake: 10 },
          choices: [
            { t: "New round, $10", side: "banker", amount: 10 },
            { t: "Press to $20", side: "banker", amount: 20 },
            { t: "Parlay $40", side: "banker", amount: 40 }
          ]
        }
      ]
    },
    {
      id: "walkaway",
      name: "Walk-away",
      short: "Walk",
      book: "Win goal, stop-loss, and time",
      kind: "exit",
      free: false,
      side: null,
      blurb: "Bet however you like. The discipline is leaving at the goal or the stop.",
      challenge: "Leave on time — twelve hands, then walk away at the goal.",
      quiz: [
        {
          prompt: "You are up to the win goal. What does the book say?",
          choices: [
            { t: "Walk away", side: null, amount: 0 },
            { t: "Press the bet", side: "banker", amount: 20 },
            { t: "Start a new progression", side: "banker", amount: 40 }
          ]
        },
        {
          prompt: "You hit the stop-loss. Next move?",
          choices: [
            { t: "The night is over", side: null, amount: 0 },
            { t: "One more double", side: "banker", amount: 20 },
            { t: "Switch sides", side: "player", amount: 10 }
          ]
        },
        {
          prompt: "Which bets does this strategy pick for you?",
          choices: [
            { t: "None. You pick. Then you leave on time.", side: null, amount: 0 },
            { t: "Always Banker $10", side: "banker", amount: 10 },
            { t: "Always the double", side: "banker", amount: 20 }
          ]
        }
      ]
    }
  ];

  var FIB = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55];
  var LADDER = [1, 3, 2, 6];

  function casino(id) {
    for (var i = 0; i < CASINOS.length; i++) if (CASINOS[i].id === id) return CASINOS[i];
    return CASINOS[0];
  }
  function systemDef(id) {
    for (var i = 0; i < SYSTEMS.length; i++) if (SYSTEMS[i].id === id) return SYSTEMS[i];
    return SYSTEMS[0];
  }

  function cardValue(rank) {
    if (rank === "A") return 1;
    if (rank === "10" || rank === "J" || rank === "Q" || rank === "K") return 0;
    return +rank;
  }
  function countTag(v) {
    if (v === 8 || v === 9) return 2;
    if (v >= 4 && v <= 7) return -1;
    return 0;
  }
  function makeCard(rank, suit) {
    var v = cardValue(rank);
    return { r: rank, s: suit, v: v, red: !!RED[suit], tag: countTag(v) };
  }
  function total(cards) {
    var s = 0;
    for (var i = 0; i < cards.length; i++) s += cards[i].v;
    return s % 10;
  }
  function bankerDraws(bankerTotal, playerThird) {
    if (playerThird == null) return bankerTotal <= 5;
    var p = playerThird;
    if (bankerTotal <= 2) return true;
    if (bankerTotal === 3) return p !== 8;
    if (bankerTotal === 4) return p >= 2 && p <= 7;
    if (bankerTotal === 5) return p >= 4 && p <= 7;
    if (bankerTotal === 6) return p === 6 || p === 7;
    return false;
  }

  function freshShoe(decks, rng) {
    decks = decks || 8;
    var random = rng || Math.random;
    var cards = [];
    for (var d = 0; d < decks; d++) {
      for (var s = 0; s < SUITS.length; s++) {
        for (var r = 0; r < RANKS.length; r++) cards.push(makeCard(RANKS[r], SUITS[s]));
      }
    }
    for (var i = cards.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var tmp = cards[i];
      cards[i] = cards[j];
      cards[j] = tmp;
    }
    var burn = cards[0];
    var n = burn.v === 0 ? 10 : burn.v;
    return {
      cards: cards,
      pos: 1 + n,
      cut: cards.length - 14,
      rc: 0,
      burn: burn,
      burnN: n,
      decks: decks
    };
  }

  function scriptedShoe(ranks) {
    var cards = [];
    for (var i = 0; i < ranks.length; i++) {
      var r = ranks[i];
      var suit = "♠";
      if (typeof r !== "string") {
        suit = r.s;
        r = r.r;
      }
      cards.push(makeCard(r, suit));
    }
    return { cards: cards, pos: 0, cut: 99999, rc: 0, burn: null, burnN: 0, decks: 8 };
  }

  function decksLeft(shoe) {
    var left = Math.max(0, shoe.cards.length - shoe.pos);
    return Math.max(0.5, Math.round((left / 52) * 2) / 2);
  }
  function trueCount(shoe) {
    return shoe.rc / decksLeft(shoe);
  }
  function dragonStake(tc, unit, step) {
    var mult = 0;
    if (tc >= 8) mult = 1.5;
    else if (tc >= 6) mult = 1;
    else if (tc >= 4) mult = 0.5;
    if (!mult) return 0;
    var raw = unit * mult;
    var amt = Math.round(raw / step) * step;
    if (amt < step) amt = step;
    return amt;
  }

  function draw(shoe) {
    if (shoe.pos >= shoe.cards.length) return null;
    var c = shoe.cards[shoe.pos++];
    shoe.rc += c.tag;
    return c;
  }

  function playHand(shoe) {
    var P = [draw(shoe)];
    var B = [draw(shoe)];
    P.push(draw(shoe));
    B.push(draw(shoe));
    var pt = total(P);
    var bt = total(B);
    var natural = pt >= 8 || bt >= 8;
    if (!natural) {
      var p3 = null;
      if (pt <= 5) {
        p3 = draw(shoe);
        P.push(p3);
        pt = total(P);
      }
      if (bankerDraws(bt, p3 ? p3.v : null)) {
        B.push(draw(shoe));
        bt = total(B);
      }
    }
    var res = bt > pt ? "B" : pt > bt ? "P" : "T";
    var dragon = res === "B" && bt === 7 && B.length === 3;
    var panda = res === "P" && pt === 8 && P.length === 3;
    var deal = [];
    var n = Math.max(P.length, B.length);
    for (var i = 0; i < n; i++) {
      if (P[i]) deal.push({ side: "P", card: P[i], index: i });
      if (B[i]) deal.push({ side: "B", card: B[i], index: i });
    }
    return {
      P: P,
      B: B,
      pt: pt,
      bt: bt,
      res: res,
      dragon: dragon,
      panda: panda,
      natural: natural,
      deal: deal
    };
  }

  function emptyBets() {
    return { banker: 0, player: 0, tie: 0, dragon: 0, panda: 0 };
  }

  /* Same rule as the trip calculator: 5% commission, fractions of a cent dropped. */
  function bankerProfit(stake) {
    var cents = Math.round(Number(stake) * 100);
    return Math.floor((cents * 95) / 100) / 100;
  }

  function payout(hand, bets) {
    var net = 0;
    var notes = [];
    function add(label, delta) {
      net += delta;
      if (delta > 0) notes.push(label + " +" + delta);
      else if (delta < 0) notes.push(label + " −" + Math.abs(delta));
      else notes.push(label + " push");
    }
    if (bets.dragon) {
      if (hand.dragon) add("Dragon", 40 * bets.dragon);
      else add("Dragon", -bets.dragon);
    }
    if (bets.panda) {
      if (hand.panda) add("Panda", 25 * bets.panda);
      else add("Panda", -bets.panda);
    }
    if (bets.banker) {
      if (hand.res === "B") add("Banker", bankerProfit(bets.banker));
      else if (hand.res === "P") add("Banker", -bets.banker);
      else add("Banker", 0);
    }
    if (bets.player) {
      if (hand.res === "P") add("Player", bets.player);
      else if (hand.res === "B") add("Player", -bets.player);
      else add("Player", 0);
    }
    if (bets.tie) {
      if (hand.res === "T") add("Tie", 8 * bets.tie);
      else add("Tie", -bets.tie);
    }
    return { net: net, notes: notes };
  }

  function mainOutcome(hand, side) {
    if (!hand) return "push";
    if (hand.res === "T") return "push";
    if (side === "banker") {
      if (hand.dragon) return "push";
      if (hand.res === "B") return "win";
      if (hand.res === "P") return "lose";
      return "push";
    }
    if (hand.res === "P") return "win";
    if (hand.res === "B") return "lose";
    return "push";
  }

  function roundToStep(n, step) {
    return Math.max(step, Math.round(n / step) * step);
  }

function capAmount(wanted, ctx, bank) {
  var amount = wanted;
  var byTable = false;
  if (amount > ctx.max) {
    amount = ctx.max;
    byTable = true;
  }
  var room = Math.floor(Math.max(0, bank) / ctx.step) * ctx.step;
  if (amount > room) amount = Math.max(0, room);
  return {
    amount: amount,
    wanted: wanted,
    capped: amount !== wanted,
    byTable: byTable
  };
}

  function initialState(id, ctx) {
    if (id === "martingale") return { stake: ctx.unit, streak: 0, respected: false };
    if (id === "paroli") return { level: 0, stake: ctx.unit, cycles: 0 };
    if (id === "fibonacci") return { index: 0 };
    if (id === "1326") return { index: 0, ladders: 0 };
    if (id === "dalembert") return { level: 1, high: false, home: false };
    if (id === "oscar") return { cyc: 0, bet: ctx.unit, cycles: 0, why: "new" };
    if (id === "round") return { cyc: 0, bet: ctx.unit, rounds: 0, why: "new" };
    return {};
  }

  function money(n) {
    var sign = n < 0 ? "−" : "";
    var v = Math.abs(Math.round(Number(n) * 100) / 100);
    var text = Math.abs(v - Math.round(v)) < 0.001
      ? Math.round(v).toLocaleString("en-US")
      : v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return sign + "$" + text;
  }

  function suggest(id, state, ctx, bank, shoe) {
    var def = systemDef(id);
    if (def.kind === "free") {
      return { side: null, amount: 0, freePlay: true, wanted: 0, capped: false, byTable: false, dragon: null, tie: null, panda: null, why: "Play it your way.", dragonWhy: "" };
    }
    if (def.kind === "exit") {
      return { side: null, amount: 0, exit: true, wanted: 0, capped: false, byTable: false, dragon: null, tie: null, panda: null, why: "Any bet you like. Leave at the goal, or at the stop.", dragonWhy: "" };
    }
    var wanted = ctx.unit;
    var why = "Flat " + (def.side === "player" ? "Player" : "Banker") + ". Same unit, " + money(ctx.unit) + ".";
    if (id === "martingale") {
      if (state.stake > ctx.max) {
        wanted = ctx.unit;
        why = "The double would pass the " + money(ctx.max) + " table max, so the next bet is " + money(ctx.unit) + ".";
      } else {
        wanted = state.stake;
        why = state.streak
          ? "Loss streak of " + state.streak + ". The double is " + money(state.stake) + "."
          : "Martingale starts at " + money(ctx.unit) + ".";
      }
    } else if (id === "paroli") {
      wanted = state.stake;
      why = state.level === 0
        ? "Paroli base. Bet " + money(ctx.unit) + "."
        : "Press " + (state.level + 1) + " of 3. Bet " + money(state.stake) + ".";
    } else if (id === "fibonacci") {
      wanted = FIB[state.index] * ctx.unit;
      why = "Fibonacci step " + FIB[state.index] + ". Bet " + money(wanted) + ".";
    } else if (id === "1326") {
      wanted = LADDER[state.index] * ctx.unit;
      why = "Ladder " + LADDER.join("-") + ", rung " + LADDER[state.index] + ". Bet " + money(wanted) + ".";
    } else if (id === "dalembert") {
      wanted = state.level * ctx.unit;
      why = "D'Alembert at " + state.level + (state.level === 1 ? " unit." : " units.") + " Bet " + money(wanted) + ".";
    } else if (id === "oscar") {
      wanted = state.bet;
      if (state.why === "loss") why = "A loss repeats the bet. Banker " + money(state.bet) + ". The cycle is " + money(state.cyc) + ".";
      else if (state.why === "push") why = "A tie changes nothing. Keep Banker " + money(state.bet) + ".";
      else if (state.why === "raise") why = "A win raises one unit. Banker " + money(state.bet) + ". The cycle is " + money(state.cyc) + ".";
      else if (state.why === "finish") why = "Banker " + money(state.bet) + ", only what this cycle needs to finish at +1 unit.";
      else if (state.why === "done") why = "That cycle won one unit. The next starts at " + money(ctx.unit) + ".";
      else why = "Oscar's Grind. New cycle. Bet " + money(ctx.unit) + " on Banker.";
    } else if (id === "round") {
      wanted = state.bet;
      if (state.why === "new") why = "New round, so start at " + money(ctx.unit) + ".";
      else if (state.why === "loss") why = "You lost, so repeat " + money(state.bet) + ".";
      else if (state.why === "push") why = "Last hand pushed, so keep " + money(state.bet) + ".";
      else if (state.why === "raise") why = "You won, so raise to " + money(state.bet) + ".";
      else if (state.why === "finish") why = "Bet " + money(state.bet) + ", just enough to finish the round.";
      else if (state.why === "done") why = "Round won. A new one starts at " + money(ctx.unit) + ".";
      else why = "Banker " + money(state.bet) + ".";
    }
    var capped = capAmount(wanted, ctx, bank);
    if (capped.capped && capped.amount > 0 && capped.amount < wanted) {
      why += " Table limit. Bet " + money(capped.amount) + ", not " + money(wanted) + ".";
    } else if (capped.amount <= 0) {
      why = "Not enough on the rail for the next bet.";
    }
    var dragon = 0;
    var dragonWhy = "";
    if (id === "round" && shoe) {
      var tc = trueCount(shoe);
      dragon = dragonStake(tc, ctx.unit, ctx.step);
      if (dragon > bank - capped.amount) {
        var room = Math.floor((bank - capped.amount) / ctx.step) * ctx.step;
        dragon = Math.max(0, room);
      }
      var shown = Math.round(tc * 10) / 10;
      if (dragon) dragonWhy = "True count " + (shown > 0 ? "+" : "") + shown + ". Bet " + money(dragon) + " on the Dragon.";
      else dragonWhy = "True count " + (shown > 0 ? "+" : "") + shown + ". Under +4, so skip the Dragon.";
    }
    return {
      side: def.side,
      amount: capped.amount,
      wanted: wanted,
      capped: capped.capped,
      dragon: id === "round" ? dragon : null,
      tie: id === "round" ? 0 : null,
      panda: id === "round" ? 0 : null,
      why: why,
      dragonWhy: dragonWhy,
      byTable: capped.byTable
    };
  }

  function applyResult(id, state, ctx, outcome, stake) {
    var next = JSON.parse(JSON.stringify(state));
    var unit = ctx.unit;
    var step = ctx.step;
    if (id === "martingale") {
      if (outcome === "win") {
        next.stake = unit;
        next.streak = 0;
        next.respected = false;
      } else if (outcome === "lose") {
        next.streak += 1;
        var doubled = (stake || next.stake) * 2;
        if (doubled > ctx.max) {
          next.respected = true;
          next.stake = unit;
        } else next.stake = doubled;
      }
    } else if (id === "paroli") {
      if (outcome === "win") {
        if (next.level >= 2) {
          next.cycles += 1;
          next.level = 0;
          next.stake = unit;
        } else {
          next.level += 1;
          next.stake = unit * Math.pow(2, next.level);
        }
      } else if (outcome === "lose") {
        next.level = 0;
        next.stake = unit;
      }
    } else if (id === "fibonacci") {
      if (outcome === "lose") next.index = Math.min(FIB.length - 1, next.index + 1);
      else if (outcome === "win") next.index = Math.max(0, next.index - 2);
    } else if (id === "1326") {
      if (outcome === "win") {
        if (next.index >= 3) {
          next.ladders += 1;
          next.index = 0;
        } else next.index += 1;
      } else if (outcome === "lose") next.index = 0;
    } else if (id === "dalembert") {
      if (outcome === "lose") next.level += 1;
      else if (outcome === "win") next.level = Math.max(1, next.level - 1);
      if (next.level >= 5) next.high = true;
      if (next.high && next.level === 1) next.home = true;
    } else if (id === "oscar") {
      var oscarBetC = Math.round(Number(stake || next.bet) * 100);
      var unitC = Math.round(unit * 100);
      var goalC = Math.floor((unitC * 95) / 100);
      var cycC = Math.round(Number(next.cyc) * 100);
      if (outcome === "win") cycC += Math.floor((oscarBetC * 95) / 100);
      else if (outcome === "lose") cycC -= oscarBetC;
      if (outcome === "win" && cycC >= goalC) {
        next.cycles += 1;
        next.cyc = 0;
        next.bet = unit;
        next.why = "done";
      } else if (outcome === "win") {
        var raisedC = oscarBetC + unitC;
        var needC = Math.floor(((goalC - cycC) * 100 + 94) / 95);
        var nextC = Math.max(unitC, Math.min(raisedC, needC));
        next.why = nextC < raisedC ? "finish" : "raise";
        next.bet = Math.min(nextC / 100, ctx.max);
        next.cyc = cycC / 100;
      } else if (outcome === "lose") {
        next.bet = Math.min(oscarBetC / 100, ctx.max);
        next.cyc = cycC / 100;
        next.why = "loss";
      } else {
        next.bet = Math.min(oscarBetC / 100, ctx.max);
        next.why = "push";
      }
    } else if (id === "round") {
      var bet = stake || next.bet;
      if (outcome === "win") next.cyc += bet;
      else if (outcome === "lose") next.cyc -= bet;
      if (next.cyc >= unit) {
        next.rounds += 1;
        next.cyc = 0;
        next.bet = unit;
        next.why = "done";
      } else if (outcome === "win") {
        var nb = bet + unit;
        if (next.cyc + nb > unit) {
          nb = Math.max(unit, Math.ceil((unit - next.cyc) / step) * step);
          next.why = "finish";
        } else next.why = "raise";
        next.bet = Math.min(nb, ctx.max);
      } else if (outcome === "lose") {
        next.bet = Math.min(bet, ctx.max);
        next.why = "loss";
      } else {
        next.bet = Math.min(bet, ctx.max);
        next.why = "push";
      }
    }
    return next;
  }

  function betsMatch(suggestion, bets) {
    if (!suggestion) return false;
    if (suggestion.exit) {
      var staked = (bets.banker || 0) + (bets.player || 0) + (bets.tie || 0) + (bets.dragon || 0) + (bets.panda || 0);
      return staked > 0;
    }
    if (suggestion.freePlay || !suggestion.amount) return false;
    if ((bets[suggestion.side] || 0) !== suggestion.amount) return false;
    var other = suggestion.side === "banker" ? "player" : "banker";
    if ((bets[other] || 0) !== 0) return false;
    /* A null side means the strategy does not allow that bet. Round names an exact amount. */
    if (suggestion.dragon == null) {
      if ((bets.dragon || 0) || (bets.tie || 0) || (bets.panda || 0)) return false;
    } else {
      if ((bets.dragon || 0) !== suggestion.dragon) return false;
      if ((bets.tie || 0) !== (suggestion.tie || 0)) return false;
      if ((bets.panda || 0) !== (suggestion.panda || 0)) return false;
    }
    return true;
  }

  function freshFlags() {
    return {
      verifiedHands: 0,
      flatHands: 0,
      fibHands: 0,
      paroliCycles: 0,
      ladders: 0,
      dalembertHome: false,
      oscarCycles: 0,
      rounds: 0,
      martingaleSurvived: false,
      martingaleStreak: 0
    };
  }

  function noteVerified(id, before, after, flags, bankAfter, capped) {
    flags.verifiedHands += 1;
    if (id === "flat-banker" || id === "flat-player") flags.flatHands += 1;
    if (id === "fibonacci") flags.fibHands += 1;
    if (id === "paroli") flags.paroliCycles = after.cycles || 0;
    if (id === "1326") flags.ladders = after.ladders || 0;
    if (id === "dalembert" && after.home) flags.dalembertHome = true;
    if (id === "oscar") flags.oscarCycles = after.cycles || 0;
    if (id === "round") flags.rounds = after.rounds || 0;
    if (id === "martingale") {
      if (after.streak >= 6 && bankAfter > 0 && (before.respected || after.respected)) {
        flags.martingaleSurvived = true;
      }
      flags.martingaleStreak = after.streak;
    }
    return flags;
  }

  function challengeMet(id, flags, ending) {
    if (id === "flat-banker" || id === "flat-player") return flags.flatHands >= 12 && ending === "goal";
    if (id === "martingale") return !!flags.martingaleSurvived;
    if (id === "paroli") return flags.paroliCycles >= 3;
    if (id === "fibonacci") return flags.fibHands >= 15 && (ending === "goal" || ending === "stop");
    if (id === "1326") return flags.ladders >= 1;
    if (id === "dalembert") return !!flags.dalembertHome;
    if (id === "oscar") return flags.oscarCycles >= 3 && ending === "goal";
    if (id === "round") return flags.rounds >= 3 && ending === "goal";
    if (id === "walkaway") return flags.verifiedHands >= 12 && ending === "goal";
    return false;
  }

  function sessionRules(c) {
    return {
      goal: Math.round(c.buyIn * c.goalPct),
      stop: Math.round(c.buyIn * c.stopPct),
      trail: Math.round(c.buyIn * c.trailPct)
    };
  }

  function quizCorrect(systemId, question) {
    var ctx = { unit: 10, step: 5, max: 100 };
    var state = initialState(systemId, ctx);
    if (question.setup) {
      for (var k in question.setup) state[k] = question.setup[k];
    }
    if (question.after) {
      state = applyResult(systemId, state, ctx, question.after.outcome, question.after.stake);
    }
    var sug = suggest(systemId, state, ctx, 1000, null);
    var hit = null;
    question.choices.forEach(function (ch, i) {
      if (ch.side === sug.side && ch.amount === sug.amount) hit = i;
    });
    return { index: hit, suggestion: sug, state: state };
  }

  function chipDenoms(c) {
    if (c.id === "vegas") return [5, 10, 25, 100];
    if (c.id === "atlantic") return [10, 25, 100, 500];
    if (c.id === "singapore") return [25, 100, 500, 1000];
    if (c.id === "macau") return [50, 100, 500, 1000];
    return [100, 500, 1000, 5000];
  }

  var api = {
    RANKS: RANKS,
    SUITS: SUITS,
    CASINOS: CASINOS,
    SYSTEMS: SYSTEMS,
    FIB: FIB,
    LADDER: LADDER,
    casino: casino,
    systemDef: systemDef,
    cardValue: cardValue,
    countTag: countTag,
    makeCard: makeCard,
    total: total,
    bankerDraws: bankerDraws,
    freshShoe: freshShoe,
    scriptedShoe: scriptedShoe,
    decksLeft: decksLeft,
    trueCount: trueCount,
    dragonStake: dragonStake,
    draw: draw,
    playHand: playHand,
    emptyBets: emptyBets,
    payout: payout,
    bankerProfit: bankerProfit,
    mainOutcome: mainOutcome,
    initialState: initialState,
    suggest: suggest,
    applyResult: applyResult,
    betsMatch: betsMatch,
    freshFlags: freshFlags,
    noteVerified: noteVerified,
    challengeMet: challengeMet,
    sessionRules: sessionRules,
    quizCorrect: quizCorrect,
    chipDenoms: chipDenoms,
    money: money
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.WabEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
