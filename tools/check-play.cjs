#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const E = require("../js/play/engine.js");
const P = require("../js/play/progress.js");
const L = require("../js/play/lines.js");

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error("FAIL:", msg);
  }
}

const ctx = { unit: 10, step: 5, max: 100 };

/* shoe and count */
const shoe = E.freshShoe(8, () => 0.5);
assert(shoe.cards.length === 416, "8 decks");
assert(shoe.rc === 0, "burn is not counted");
assert(shoe.pos === 1 + (shoe.burn.v === 0 ? 10 : shoe.burn.v), "burn depth");
assert(shoe.cut === 416 - 14, "cut card 14 from the end");
assert(E.countTag(9) === 2 && E.countTag(8) === 2, "8 and 9 are +2");
assert(E.countTag(4) === -1 && E.countTag(7) === -1, "4 to 7 are −1");
assert(E.countTag(1) === 0 && E.countTag(0) === 0 && E.countTag(3) === 0, "the rest are 0");
assert(E.dragonStake(3.9, 10, 5) === 0, "dragon off under +4");
assert(E.dragonStake(4, 10, 5) === 5, "dragon $5 at +4");
assert(E.dragonStake(6, 10, 5) === 10, "dragon $10 at +6");
assert(E.dragonStake(8, 10, 5) === 15, "dragon $15 at +8");

/* naturals tie */
let h = E.playHand(E.scriptedShoe(["9", "9", "K", "K", "5"]));
assert(h.natural && h.res === "T" && h.P.length === 2 && h.B.length === 2, "natural tie, no draw");
let pay = E.payout(h, { banker: 10, player: 10, tie: 10, dragon: 5, panda: 5 });
assert(pay.net === 80 - 5 - 5, "tie pays 8:1, mains push, sides lose");

/* banker win, two cards, not a dragon */
h = E.playHand(E.scriptedShoe(["6", "7", "K", "K"]));
assert(h.res === "B" && !h.dragon && h.B.length === 2 && h.bt === 7, "banker two-card 7 is not a dragon");
pay = E.payout(h, { banker: 10, player: 0, tie: 0, dragon: 0, panda: 0 });
assert(pay.net === 9.5, "banker pays 0.95:1");
assert(E.bankerProfit(25) === 23.75, "a $25 banker win pays $23.75");
assert(E.bankerProfit(5) === 4.75, "commission drops nothing on a $5 win");

/* player stands, banker stands */
h = E.playHand(E.scriptedShoe(["7", "6", "K", "K", "5"]));
assert(h.P.length === 2 && h.B.length === 2 && h.res === "P", "both stand, player wins");

/* banker stands on 3 when the player's third card is 8 */
h = E.playHand(E.scriptedShoe(["4", "3", "K", "K", "8", "9"]));
assert(h.P.length === 3 && h.B.length === 2, "banker stands on 3 vs an 8");
assert(E.total(h.P) === 2 && E.total(h.B) === 3 && h.res === "B", "banker 3 beats player 2");

/* dragon: banker three-card 7 still wins the main bet at 0.95:1, and the side pays 40:1 */
h = E.playHand(E.scriptedShoe(["4", "K", "K", "K", "2", "7"]));
assert(h.dragon && h.bt === 7 && h.B.length === 3 && h.res === "B", "dragon 7");
pay = E.payout(h, { banker: 10, player: 0, tie: 0, dragon: 5, panda: 0 });
assert(pay.net === 9.5 + 200, "dragon pays 40:1 and banker still pays 0.95:1");

/* panda: player three-card 8, player still paid 1:1, panda 25:1 */
h = E.playHand(E.scriptedShoe(["3", "2", "K", "K", "5", "4"]));
assert(h.panda && h.pt === 8 && h.P.length === 3 && h.res === "P", "panda 8");
pay = E.payout(h, { banker: 0, player: 10, tie: 0, dragon: 0, panda: 5 });
assert(pay.net === 10 + 125, "panda pays 25:1 and player still wins");

/* round system, Brad's grind */
let st = E.initialState("round", ctx);
let sug = E.suggest("round", st, ctx, 500, null);
assert(sug.side === "banker" && sug.amount === 10, "round opens at 10");
st = E.applyResult("round", st, ctx, "lose", 10);
assert(st.cyc === -10 && st.bet === 10 && st.why === "loss", "a loss repeats");
st = E.applyResult("round", st, ctx, "win", 10);
assert(st.cyc === 0 && st.bet === 10 && st.why === "finish", "a raise that would overshoot is cut");
st = E.applyResult("round", st, ctx, "win", 10);
assert(st.rounds === 1 && st.cyc === 0 && st.bet === 10 && st.why === "done", "a unit won closes the round");

st = E.initialState("round", ctx);
st = E.applyResult("round", st, ctx, "lose", 10);
st = E.applyResult("round", st, ctx, "lose", 10);
assert(st.cyc === -20 && st.bet === 10, "two losses stay at the unit");
st = E.applyResult("round", st, ctx, "win", 10);
assert(st.cyc === -10 && st.bet === 20 && st.why === "raise", "a win from −20 raises");
st = E.applyResult("round", st, ctx, "win", 20);
assert(st.rounds === 1 && st.bet === 10, "the raised win closes the round");

/* flat */
sug = E.suggest("flat-banker", {}, ctx, 500, null);
assert(sug.amount === 10 && sug.side === "banker", "flat banker");
assert(E.betsMatch(sug, { banker: 10, player: 0, tie: 0, dragon: 0, panda: 0 }), "flat match");
assert(!E.betsMatch(sug, { banker: 20, player: 0, tie: 0, dragon: 0, panda: 0 }), "flat rejects a press");

/* martingale cap and the six-loss challenge */
st = E.initialState("martingale", ctx);
const flags = E.freshFlags();
let bank = 500;
for (let i = 0; i < 6; i++) {
  sug = E.suggest("martingale", st, ctx, bank, null);
  assert(sug.amount <= 100, "martingale respects the table max on bet " + (i + 1));
  assert(sug.amount > 0, "martingale still has a bet");
  const before = JSON.parse(JSON.stringify(st));
  bank -= sug.amount;
  st = E.applyResult("martingale", st, ctx, "lose", sug.amount);
  E.noteVerified("martingale", before, st, flags, bank, sug.byTable);
}
assert(flags.martingaleSurvived, "six losses inside the limit, still solvent");
assert(E.challengeMet("martingale", flags, "play"), "martingale master challenge");
assert(bank === 500 - (10 + 20 + 40 + 80 + 10 + 20), "a double past the max goes back to the unit");

st = E.initialState("martingale", ctx);
st = E.applyResult("martingale", st, ctx, "lose", 10);
sug = E.suggest("martingale", st, ctx, 500, null);
assert(sug.amount === 20, "double after a loss");
st = E.applyResult("martingale", st, ctx, "win", 20);
sug = E.suggest("martingale", st, ctx, 500, null);
assert(sug.amount === 10 && st.streak === 0, "a win returns to the unit");

/* L, L, W, L → the stake before each hand, then the stake after the last loss */
st = E.initialState("martingale", ctx);
const martSeq = [];
["lose", "lose", "win", "lose"].forEach(function (outcome) {
  sug = E.suggest("martingale", st, ctx, 500, null);
  martSeq.push(sug.amount);
  st = E.applyResult("martingale", st, ctx, outcome, sug.wanted || sug.amount);
});
sug = E.suggest("martingale", st, ctx, 500, null);
assert(martSeq.join(",") === "10,20,40,10" && sug.amount === 20, "martingale L,L,W,L is 10,20,40,10,20");
st = E.applyResult("martingale", { stake: 80, streak: 3, respected: false }, ctx, "lose", 80);
assert(E.suggest("martingale", st, ctx, 500, null).amount === 10, "doubling $80 past the $100 max returns to $10");
st = E.applyResult("martingale", { stake: 40, streak: 2, respected: false }, ctx, "push", 40);
assert(E.suggest("martingale", st, ctx, 500, null).amount === 40, "a tie leaves the martingale stake");
st = E.applyResult("martingale", { stake: 40, streak: 2, respected: false }, ctx, "win", 40);
assert(E.suggest("martingale", st, ctx, 500, null).amount === 10, "an off-plan win still resets from the planned stake");
const pushed = E.initialState("paroli", ctx);
assert(E.suggest("paroli", E.applyResult("paroli", pushed, ctx, "push", 10), ctx, 500, null).amount === 10, "paroli tie stays");
assert(E.suggest("1326", E.applyResult("1326", E.initialState("1326", ctx), ctx, "push", 10), ctx, 500, null).amount === 10, "1-3-2-6 tie stays");
assert(E.suggest("fibonacci", E.applyResult("fibonacci", { index: 2 }, ctx, "push", 20), ctx, 500, null).amount === 20, "fibonacci tie stays");
assert(E.suggest("dalembert", E.applyResult("dalembert", { level: 3, high: false, home: false }, ctx, "push", 30), ctx, 500, null).amount === 30, "dalembert tie stays");

/* paroli: three wins complete a cycle */
st = E.initialState("paroli", ctx);
st = E.applyResult("paroli", st, ctx, "win", 10);
assert(E.suggest("paroli", st, ctx, 500, null).amount === 20, "paroli press to 20");
st = E.applyResult("paroli", st, ctx, "win", 20);
assert(E.suggest("paroli", st, ctx, 500, null).amount === 40, "paroli press to 40");
st = E.applyResult("paroli", st, ctx, "win", 40);
assert(st.cycles === 1 && st.stake === 10, "third win resets the paroli");
st = E.applyResult("paroli", st, ctx, "lose", 10);
assert(st.level === 0 && st.stake === 10, "a loss resets the paroli");

/* fibonacci: 1,1,2 and two steps back */
st = E.initialState("fibonacci", ctx);
assert(E.suggest("fibonacci", st, ctx, 500, null).amount === 10, "fib opens at 1");
st = E.applyResult("fibonacci", st, ctx, "lose", 10);
assert(E.suggest("fibonacci", st, ctx, 500, null).amount === 10, "the second 1");
st = E.applyResult("fibonacci", st, ctx, "lose", 10);
assert(E.suggest("fibonacci", st, ctx, 500, null).amount === 20, "then 2");
st = { index: 3 };
st = E.applyResult("fibonacci", st, ctx, "win", 30);
assert(E.suggest("fibonacci", st, ctx, 500, null).amount === 10, "two steps back from 3 is 1");

/* 1-3-2-6 */
st = E.initialState("1326", ctx);
assert(E.suggest("1326", st, ctx, 500, null).amount === 10, "ladder opens at 1");
st = E.applyResult("1326", st, ctx, "win", 10);
assert(E.suggest("1326", st, ctx, 500, null).amount === 30, "then 3");
st = E.applyResult("1326", st, ctx, "lose", 30);
assert(E.suggest("1326", st, ctx, 500, null).amount === 10, "a loss returns to 1");
st = { index: 3, ladders: 0 };
st = E.applyResult("1326", st, ctx, "win", 60);
assert(st.ladders === 1 && st.index === 0, "winning the 6 completes the ladder");

/* D'Alembert homecoming */
st = E.initialState("dalembert", ctx);
assert(E.suggest("dalembert", st, ctx, 500, null).amount === 10, "dalembert opens at 1");
for (let i = 0; i < 4; i++) st = E.applyResult("dalembert", st, ctx, "lose", st.level * 10);
assert(st.level === 5 && st.high, "four losses climb to 5");
while (st.level > 1) st = E.applyResult("dalembert", st, ctx, "win", st.level * 10);
assert(st.level === 1 && st.home, "wins bring D'Alembert home");
const dFlags = E.freshFlags();
E.noteVerified("dalembert", {}, st, dFlags, 400, false);
assert(E.challengeMet("dalembert", dFlags, "play"), "dalembert challenge");

/* Oscar's Grind: commission cycle, repeat a loss, raise a win, cap, ignore a tie */
st = E.initialState("oscar", ctx);
assert(E.suggest("oscar", st, ctx, 500, null).amount === 10, "oscar opens at 1 unit");
st = E.applyResult("oscar", st, ctx, "lose", 10);
assert(st.cyc === -10 && E.suggest("oscar", st, ctx, 500, null).amount === 10, "oscar repeats after a loss");
st = E.applyResult("oscar", st, ctx, "win", 10);
assert(Math.abs(st.cyc - -0.5) < 0.001 && Math.abs(E.suggest("oscar", st, ctx, 500, null).amount - 10.53) < 0.001, "oscar caps at the bet that finishes after commission");
st = E.applyResult("oscar", st, ctx, "push", 10.53);
assert(Math.abs(st.cyc - -0.5) < 0.001 && Math.abs(E.suggest("oscar", st, ctx, 500, null).amount - 10.53) < 0.001, "oscar tie changes nothing");
st = E.applyResult("oscar", st, ctx, "win", 10.53);
assert(st.cycles === 1 && st.cyc === 0 && E.suggest("oscar", st, ctx, 500, null).amount === 10, "oscar resets when one unit after commission is won");
st = E.initialState("oscar", ctx);
st = E.applyResult("oscar", st, ctx, "lose", 10);
st = E.applyResult("oscar", st, ctx, "lose", 10);
st = E.applyResult("oscar", st, ctx, "win", 10);
assert(Math.abs(st.cyc - -10.5) < 0.001 && E.suggest("oscar", st, ctx, 500, null).amount === 20, "oscar raises one unit after a win");
const oFlags = E.freshFlags();
oFlags.oscarCycles = 3;
assert(E.challengeMet("oscar", oFlags, "goal"), "oscar master is three cycles and the goal");
const flatSug = E.suggest("flat-banker", {}, ctx, 500, null);
assert(E.betsMatch(flatSug, { banker: 10, player: 0, tie: 0, dragon: 0, panda: 0 }), "flat accepts the unit on Banker only");
assert(!E.betsMatch(flatSug, { banker: 10, player: 0, tie: 5, dragon: 0, panda: 0 }), "flat rejects a Tie beside the unit");
assert(!E.betsMatch(flatSug, { banker: 20, player: 0, tie: 0, dragon: 0, panda: 0 }), "flat rejects the wrong amount");
const martSug = E.suggest("martingale", E.initialState("martingale", ctx), ctx, 500, null);
assert(!E.betsMatch(martSug, { banker: 10, player: 10, tie: 0, dragon: 0, panda: 0 }), "martingale rejects a Player bet");
assert(E.betsMatch(E.suggest("walkaway", {}, ctx, 500, null), { banker: 0, player: 25, tie: 5, dragon: 0, panda: 0 }), "walk-away allows any stake");

/* quizzes agree with the engine */
E.SYSTEMS.forEach((system) => {
  system.quiz.forEach((q, i) => {
    const hit = E.quizCorrect(system.id, q);
    assert(hit.index !== null, system.id + " quiz " + (i + 1) + " has one right answer (" + JSON.stringify(hit.suggestion) + ")");
  });
});

/* round dragon suggestion uses the true count */
const counted = E.scriptedShoe(["9", "9", "8", "8", "K"]);
counted.rc = 0;
counted.cards.forEach((c) => { counted.rc += c.tag; });
/* leave the cards undrawn so decks-left stays high and the count is the point */
counted.rc = 32;
counted.pos = 0;
const roundSug = E.suggest("round", E.initialState("round", ctx), ctx, 500, counted);
assert(roundSug.dragon > 0, "a hot count suggests the Dragon");
assert(E.betsMatch(roundSug, { banker: 10, player: 0, tie: 0, dragon: roundSug.dragon, panda: 0 }), "round match includes the dragon");
assert(!E.betsMatch(roundSug, { banker: 10, player: 10, tie: 0, dragon: roundSug.dragon, panda: 0 }), "round rejects a Player bet");

/* progress: mastery, daily cap, premium flag */
const store = P.memoryStore();
const prog = P.load(store);
assert(prog.wallet === 500, "opening wallet");
assert(!P.isPremium(store), "free until a checkout session");
assert(P.casinoOpen(prog, "vegas", store) && !P.casinoOpen(prog, "macau", store), "only Vegas is free");
assert(P.strategyOpen(prog, "free", store) && P.strategyOpen(prog, "martingale", store) && P.strategyOpen(prog, "flat-banker", store), "free tier is free play, martingale, and flat bet");
assert(!P.strategyOpen(prog, "paroli", store) && !P.strategyOpen(prog, "fibonacci", store) && !P.strategyOpen(prog, "1326", store) && !P.strategyOpen(prog, "dalembert", store) && !P.strategyOpen(prog, "oscar", store) && !P.strategyOpen(prog, "walkaway", store), "the other systems are locked");
prog.demoHands = 1000;
assert(P.strategyOpen(prog, "martingale", store) && !P.strategyOpen(prog, "dalembert", store), "finishing the demo does not unlock a system");
prog.demoHands = 0;
assert(P.freeHands() === 1000, "demo length is one constant, 1,000 hands");
assert(P.grantPremium("nope", store) === false, "rejects a bad session id");
assert(P.grantPremium("cs_test_abc123", store) === true, "cs_ session unlocks");
assert(P.isPremium(store) && P.casinoOpen(prog, "montecarlo", store), "premium opens the tour");
global.WAB_CONFIG = { auth: { api: "https://wab-auth.example" }, freeHands: 1000 };
store.setItem("wab-entitlement", JSON.stringify({ checked: true, active: false, exp: Date.now() + 600000 }));
assert(P.isPremium(store), "a failed billing check does not re-lock a checkout");
assert(P.strategyOpen(prog, "paroli", store) && P.strategyOpen(prog, "oscar", store), "checkout unlocks the paid strategies");
store.removeItem(P.PREMIUM_KEY);
assert(!P.isPremium(store), "a negative server check stays locked without a checkout");
store.setItem("wab-entitlement", JSON.stringify({ checked: true, active: true, exp: Date.now() + 600000 }));
assert(P.isPremium(store), "a confirmed membership unlocks without the local flag");
store.removeItem("wab-entitlement");
delete global.WAB_CONFIG;
store.removeItem(P.PREMIUM_KEY);
const t0 = Date.now();
store.setItem(P.PREMIUM_KEY, JSON.stringify({ sessionId: "cs_test_abc123", at: t0 - 1000, source: "stripe-checkout" }));
assert(P.settleLocalCheckout({ pending: true }, store, t0) === "keep", "an unpaid session still processing stays unlocked");
assert(P.settleLocalCheckout({ fallback: true }, store, t0) === "keep", "a network error stays unlocked inside the grace");
assert(P.isPremium(store), "the grace flag still counts as premium");
assert(P.settleLocalCheckout({ definitive: true }, store, t0) === "clear", "a definitive miss clears the checkout flag");
assert(!P.isPremium(store), "clearing the flag re-locks");
store.setItem(P.PREMIUM_KEY, JSON.stringify({ sessionId: "cs_test_abc123", at: t0 - 1000, source: "stripe-checkout", confirmed: true }));
assert(P.settleLocalCheckout({ definitive: true }, store, t0) === "keep", "a confirmed checkout is not re-locked");
assert(P.isPremium(store), "confirmed checkout stays premium");
global.WAB_CONFIG = { auth: { api: "https://wab-auth.example" }, freeHands: 1000 };
store.setItem("wab-entitlement", JSON.stringify({ checked: true, active: true, exp: t0 + 600000 }));
store.setItem(P.PREMIUM_KEY, JSON.stringify({ sessionId: "cs_test_fake99", at: t0, source: "stripe-checkout" }));
assert(P.settleLocalCheckout({ definitive: true }, store, t0) === "keep", "a confirmed member is not re-locked");
assert(P.isPremium(store), "membership still unlocks after a bad session id");
store.removeItem("wab-entitlement");
delete global.WAB_CONFIG;
store.setItem(P.PREMIUM_KEY, JSON.stringify({ sessionId: "cs_test_abc123", at: t0 - P.CHECKOUT_GRACE - 1000, source: "stripe-checkout" }));
assert(!P.isPremium(store), "an unconfirmed checkout older than a day is not premium");
assert(P.settleLocalCheckout({ pending: true }, store, t0) === "clear", "grace ends after a day even if billing is still pending");
store.removeItem(P.PREMIUM_KEY);

const daily = P.claimDaily(prog, store);
assert(daily.ok && daily.amount === 100, "free daily is 100");
assert(P.claimDaily(prog, store).ok === false, "daily claims once");
assert(prog.daily.granted === 100, "daily counts toward the cap");

let room = 900;
const refill = P.grantBonus(prog, 200, "refill", store);
assert(refill === 200, "refill inside the cap");
prog.daily.granted = 1000;
assert(P.grantBonus(prog, 200, "walk", store) === 0, "walk bonus stops at the cap");
assert(P.grantBonus(prog, 200, "refill", store) === 50, "a bust still gets a small refill");
P.grantPremium("cs_live_abc123", store);
assert(P.grantBonus(prog, 500, "daily", store) === 500, "premium has no cap");
store.removeItem(P.PREMIUM_KEY);
prog.daily.granted = 0;

function session(ending, extra) {
  return Object.assign({
    systemId: "flat-banker",
    casinoId: "vegas",
    clean: true,
    hands: 8,
    ending: ending,
    profit: ending === "goal" ? 100 : ending === "stop" ? -200 : -500,
    challenge: false
  }, extra || {});
}

let rec = P.recordSession(prog, session("goal"), store);
assert(!prog.mastery["flat-banker"].tiers.bronze && !prog.mastery["flat-banker"].tiers.silver, "one walk is not a badge yet");
rec = P.recordSession(prog, session("goal"), store);
assert(!prog.mastery["flat-banker"].tiers.bronze, "two walks is not bronze yet");
assert(rec.earned.some((b) => b.tier === "silver"), "second walk-away up at the goal is silver");
rec = P.recordSession(prog, session("goal"), store);
assert(rec.earned.some((b) => b.tier === "bronze"), "third disciplined night is bronze");
assert(prog.mastery["flat-banker"].walks === 3, "walks counted");
assert(prog.mastery["flat-banker"].tiers.silver, "silver stays after it lands");

assert(!prog.mastery["flat-banker"].tiers.gold, "gold waits for the quiz");
prog.mastery["flat-banker"].sessions = 5;
const gold = P.passQuiz(prog, "flat-banker");
assert(gold.some((b) => b.tier === "gold"), "quiz plus five nights is gold");

const early = P.recordSession(prog, session("goal", { hands: 2 }), store);
assert(!early.disciplined, "a two-hand night is not a disciplined session");
const oneMiss = P.recordSession(prog, session("goal", { hands: 3, clean: false, offPlan: 1 }), store);
assert(oneMiss.disciplined, "one off-plan hand still counts");
const twoMiss = P.recordSession(prog, session("goal", { hands: 3, clean: false, offPlan: 2 }), store);
assert(!twoMiss.disciplined, "two off-plan hands do not count");

const kept = P.fresh();
kept.mastery["flat-banker"].sessions = 3;
kept.mastery["flat-banker"].walks = 2;
const grantStore = P.memoryStore();
grantStore.setItem(P.KEY, JSON.stringify(kept));
const reloaded = P.load(grantStore);
assert(reloaded.mastery["flat-banker"].tiers.bronze && reloaded.mastery["flat-banker"].tiers.silver, "saved progress grants tiers the new rules already meet");
const grant = P.takeGrant();
assert(grant.some((b) => b.tier === "bronze") && grant.some((b) => b.tier === "silver"), "the grant is reported once");

assert(P.walkBonus(100, 10, 5) === 15, "walk bonus is 15% of the win, at least a unit");
assert(P.walkBonus(-10, 10, 5) === 0, "no bonus on a loss");

const info = P.levelInfo(0);
assert(info.level === 1, "start at level 1");
const leveled = P.fresh();
const up = P.addXp(leveled, 80);
assert(up.levelUp && up.to === 2, "80 xp is level 2");

/* narration files match the lines, one id each */
const ids = L.LINES.map((row) => row[0]);
assert(new Set(ids).size === ids.length, "narration ids are unique");
ids.forEach((id) => {
  assert(/^[a-z0-9-]+$/.test(id), "id is a filename: " + id);
  assert(L.byId[id] && L.byId[id].length > 8, "line has text: " + id);
});
const need = ["welcome", "walk-away", "bust", "dragon", "level-up", "badge-martingale-master", "badge-round-master"];
need.forEach((id) => assert(L.byId[id], "missing line " + id));

function csvEscape(value) {
  const s = String(value);
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}
const csvPath = path.join(__dirname, "..", "audio", "narration", "lines.csv");
const mdPath = path.join(__dirname, "..", "audio", "narration", "SCRIPT.md");
const csv = fs.readFileSync(csvPath, "utf8").trim().split(/\n/);
assert(csv[0] === "id,text", "csv header");
assert(csv.length === ids.length + 1, "csv has one row per line");
ids.forEach((id, i) => {
  assert(csv[i + 1] === csvEscape(id) + "," + csvEscape(L.byId[id]), "csv row " + id);
});
const md = fs.readFileSync(mdPath, "utf8");
assert(/John Davies/.test(md), "script names the voice");
ids.forEach((id) => {
  assert(md.includes("### " + id), "script heading " + id);
  assert(md.includes(L.byId[id]), "script text " + id);
});

const tryHtml = fs.readFileSync(path.join(__dirname, "..", "try", "index.html"), "utf8");
const tryEs = fs.readFileSync(path.join(__dirname, "..", "es", "try", "index.html"), "utf8");
const homeEs = fs.readFileSync(path.join(__dirname, "..", "es", "index.html"), "utf8");
function lead(page, className) {
  return page.split('class="' + className + '"')[1]?.split('<nav class="chapter-nav"')[0]?.split('<div class="stage"')[0] || "";
}
for (const [page, game, className] of [
  [tryHtml, "/play/", "wrap try-lead"],
  [tryEs, "/es/play/", "wrap try-lead"]
]) {
  const first = lead(page, className);
  assert(first.includes('href="#bankroll"') && first.includes('href="#card"'), "calculator and card are easy to find");
  assert(first.includes('href="' + game + '" data-traffic-action="play_launch"'), "calculator links to free play in the reader’s language");
  assert(page.includes('id="download-pdf" data-traffic-action="card_download"'), "calculator retains its PDF download");
}
const home = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const trophyPage = fs.readFileSync(path.join(__dirname, "..", "t", "flat-banker-bronze", "index.html"), "utf8");
assert(trophyPage.includes('property="og:image"') && trophyPage.includes("flat-banker-bronze.jpg"), "trophy page has its own preview image");
assert(trophyPage.includes('href="/play/"'), "trophy page invites the free table");
assert(!/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(trophyPage), "trophy page carries no email");
assert(fs.existsSync(path.join(__dirname, "..", "assets", "og", "trophies", "oscar-master.jpg")), "each trophy has a preview image");
for (const [page, game, calc, book] of [
  [home, "/play/", "/try/", false],
  [homeEs, "/es/play/", "/es/try/", true]
]) {
  const hero = lead(page, "cine-copy");
  assert(hero.includes('href="' + game + '" data-traffic-action="play_launch"'), "homepage hero leads to the free game");
  assert(hero.includes('href="' + calc + '" data-traffic-action="calculator_launch"'), "homepage hero offers the localized calculator");
  assert(hero.includes('href="' + calc + '#card"'), "homepage hero offers the localized wallet card");
  assert(!hero.includes("paywall="), "no paywall path in the homepage hero");
  if (book) {
    assert(hero.includes('href="/method/"') && hero.includes('href="/plan/"'), "spanish homepage hero links the method and the plan");
    assert(hero.includes("https://www.amazon.com/dp/B0HVMTF8FG"), "spanish homepage hero links the spanish paperback");
    assert(hero.includes("https://www.amazon.com/dp/B0HVN41YV9"), "spanish homepage hero links the english book");
  } else {
    assert(!hero.includes("amazon.com"), "no purchase path in the english homepage hero");
  }
}
const play = fs.readFileSync(path.join(__dirname, "..", "play", "index.html"), "utf8");
const playEs = fs.readFileSync(path.join(__dirname, "..", "es", "play", "index.html"), "utf8");
assert(play.includes('class="exit-line"'), "play table offers the exit path above the felt");
assert(play.includes('href="/method/"') && play.includes('href="/plan/"'), "play table links the method and the plan");
assert(play.includes("https://www.amazon.com/dp/B0HVN41YV9"), "play table links the english book");
assert(play.includes('rel="canonical" href="https://walkawaybaccarat.com/play/"'), "english play canonical stays clean");
assert(play.includes('hreflang="es" href="https://walkawaybaccarat.com/es/play/"'), "english play points at the spanish table");
assert(play.includes("<h1>Free Online Baccarat (EZ Baccarat)</h1>"), "english play heading matches the free-game query");
assert(playEs.includes('<link rel="canonical" href="https://walkawaybaccarat.com/es/play/">'), "spanish play canonical is the spanish table");
assert(playEs.includes('hreflang="en" href="https://walkawaybaccarat.com/play/"'), "spanish play points back at the english table");
assert(playEs.includes("<h1>Bacará Online Gratis (EZ Baccarat)</h1>"), "spanish play heading is in Spanish");
assert(playEs.includes("https://www.amazon.com/dp/B0HVMTF8FG"), "spanish play links the spanish paperback");
assert(!playEs.includes("/play/?lang=es") && !homeEs.includes("/play/?lang=es"), "spanish pages no longer send players through the language query");
assert(home.includes("Unlock the full game"), "homepage offers the full game");
const configHands = fs.readFileSync(path.join(__dirname, "..", "js", "config.js"), "utf8");
assert(/freeHands:\s*1000/.test(configHands), "FREE_HANDS lives in config");
const lab = fs.readFileSync(path.join(__dirname, "..", "lab", "index.html"), "utf8");
assert(lab.includes('href="/play/"'), "lab points at the game");
const welcome = fs.readFileSync(path.join(__dirname, "..", "lab", "welcome", "index.html"), "utf8");
assert(welcome.includes("wab-premium"), "welcome sets the premium flag");
assert(welcome.includes("/play/"), "welcome can send the player to the game");

function walk(dir, acc) {
  fs.readdirSync(dir).forEach((name) => {
    if (name === ".git" || name === "node_modules") return;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(html|js|cjs|md|css|xml|txt|svg|webmanifest)$/.test(name)) acc.push(full);
  });
}
const siteFiles = [];
walk(path.join(__dirname, ".."), siteFiles);
const banned = new RegExp(
  String.fromCharCode(109, 97, 120, 119, 101, 108, 108) + "|" + String.fromCharCode(112, 101, 112, 112, 101, 114),
  "i"
);
siteFiles.forEach((file) => {
  const text = fs.readFileSync(file, "utf8");
  assert(!banned.test(text), "author name remains in " + path.relative(path.join(__dirname, ".."), file));
});

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("play engine, mastery, and narration: ok (" + ids.length + " lines)");
