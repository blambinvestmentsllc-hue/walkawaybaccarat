#!/usr/bin/env node
"use strict";

const fs = require("fs");
const puppeteer = require("/tmp/pw/node_modules/puppeteer-core");

const BASE = "http://127.0.0.1:8765";
const OUT = "/opt/cursor/artifacts";
fs.mkdirSync(OUT, { recursive: true });

const ANCHORS = [
  "leave-ahead",
  "deal",
  "house-edge",
  "streaks",
  "goals",
  "bankroll",
  "flat-banker",
  "martingale",
  "paroli",
  "fibonacci",
  "compare",
  "card",
  "time-cap",
  "plan"
];

const LESSONS = {
  "leave-ahead": ["flat_banker", "10", "50"],
  goals: ["flat_banker", "10", "50"],
  "flat-banker": ["flat_banker", "10", "50"],
  martingale: ["martingale", "10", "100"],
  paroli: ["paroli", "10", "50"],
  fibonacci: ["fibonacci", "10", "50"],
  "time-cap": ["flat_banker", "10", "50"]
};

function fail(msg) {
  console.error("FAIL:", msg);
  process.exitCode = 1;
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: "new",
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });

  const shot = await browser.newPage();
  await shot.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await shot.goto("file:///workspace/tools/og-card.html", { waitUntil: "networkidle0" });
  await shot.screenshot({ path: "/workspace/assets/og.png" });
  await shot.setViewport({ width: 180, height: 180, deviceScaleFactor: 1 });
  await shot.goto("file:///workspace/tools/icon-card.html", { waitUntil: "networkidle0" });
  await shot.screenshot({ path: "/workspace/assets/apple-touch-icon.png", clip: { x: 0, y: 0, width: 180, height: 180 } });
  await shot.setViewport({ width: 32, height: 32, deviceScaleFactor: 1 });
  await shot.evaluate(() => {
    const svg = document.querySelector("svg");
    svg.setAttribute("width", "32");
    svg.setAttribute("height", "32");
  });
  await shot.screenshot({ path: "/workspace/assets/favicon-32.png", clip: { x: 0, y: 0, width: 32, height: 32 } });
  await shot.close();

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });

  const redirect = await page.goto(BASE + "/try", { waitUntil: "networkidle0" });
  const finalUrl = page.url();
  console.log("GET /try final", finalUrl, "status", redirect && redirect.status());
  if (!finalUrl.endsWith("/try/") && !finalUrl.endsWith("/try")) fail(" /try did not resolve: " + finalUrl);

  await page.goto(BASE + "/try/", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-result='leave-ahead']", { timeout: 30000 });
  const ahead = await page.$eval("[data-result='leave-ahead']", (el) => el.textContent);
  console.log("default leave-ahead", ahead);
  const aheadN = parseFloat(ahead);
  if (!(aheadN > 65 && aheadN < 76)) fail("default leave-ahead out of range: " + ahead);

  const emails = await page.$$eval("input[type=email]", (nodes) => nodes.length);
  if (emails !== 0) fail("email field on /try/: " + emails);
  const forms = await page.$$eval("form", (nodes) => nodes.map((n) => n.className + " " + (n.getAttribute("data-waitlist") || "")));
  console.log("forms", forms);
  if (forms.some((f) => /waitlist/i.test(f))) fail("waitlist form on /try/");

  const links = await page.evaluate(() => ({
    monthly: document.querySelector("[data-cta='walk71']").href,
    lifetime: document.querySelector("[data-cta='lifetime']").href,
    signupTop: document.getElementById("signup").getBoundingClientRect().top + window.scrollY,
    cardTop: document.getElementById("card").getBoundingClientRect().top + window.scrollY,
    gambler: document.body.innerText.includes("1-800-GAMBLER"),
    age: document.body.innerText.includes("21+")
  }));
  console.log("stripe", links.monthly, links.lifetime);
  if (!links.monthly.includes("buy.stripe.com/cNieV6aQda793Hfgh2bjW06")) fail("monthly link");
  if (!links.lifetime.includes("buy.stripe.com/fZudR2e2pcfhelT4ykbjW05")) fail("lifetime link");
  if (!(links.signupTop > links.cardTop)) fail("signup is not below the card");
  if (!links.gambler || !links.age) fail("missing 21+ or helpline");

  await page.screenshot({ path: OUT + "/try-desktop.png" });

  for (const id of ANCHORS) {
    await page.goto("about:blank");
    await page.goto(BASE + "/try/#" + id, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#" + id);
    await page.waitForFunction((anchor) => {
      const top = document.getElementById(anchor).getBoundingClientRect().top;
      return top > -30 && top < 200;
    }, { timeout: 5000 }, id).catch(() => {});
    const pos = await page.evaluate((anchor) => {
      const el = document.getElementById(anchor);
      const rect = el.getBoundingClientRect();
      return {
        hash: location.hash,
        top: Math.round(rect.top),
        height: Math.round(rect.height),
        strategy: document.getElementById("wab-strategy") && document.getElementById("wab-strategy").value,
        win: document.getElementById("wab-win") && document.getElementById("wab-win").value,
        stop: document.getElementById("wab-stop") && document.getElementById("wab-stop").value
      };
    }, id);
    const visible = pos.top > -30 && pos.top < 360;
    console.log("#" + id, JSON.stringify(pos), visible ? "visible" : "NOT-AT-TOP");
    if (pos.hash !== "#" + id) fail("hash mismatch " + id);
    if (!visible) fail("#" + id + " not scrolled into view, top=" + pos.top);
    if (LESSONS[id]) {
      const [strategy, win, stop] = LESSONS[id];
      if (pos.strategy !== strategy || pos.win !== win || pos.stop !== stop) {
        fail("#" + id + " preset " + JSON.stringify(pos));
      }
    }
  }

  await page.goto("about:blank");
  await page.goto(BASE + "/try/#deal", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => /natural|draws|stands/i.test(document.getElementById("deal-rule").textContent), { timeout: 8000 });
  const cards = await page.$$eval(".card", (nodes) => nodes.length);
  const rule = await page.$eval("#deal-rule", (el) => el.textContent);
  console.log("deal cards", cards, "rule", rule.slice(0, 80));
  if (cards < 4) fail("dealer did not show cards");
  if (!/natural|draws|stands/i.test(rule)) fail("dealer rule text missing");
  await page.screenshot({ path: OUT + "/try-deal-desktop.png" });

  await page.goto("about:blank");
  await page.goto(BASE + "/try/#streaks", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#beads i").length > 20, { timeout: 8000 });
  const beads = await page.$$eval("#beads i", (nodes) => nodes.length);
  console.log("streak beads", beads);
  if (beads < 30) fail("streak shoe too short");

  await page.goto("about:blank");
  await page.goto(BASE + "/try/#house-edge", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => /This draw/.test(document.getElementById("edge-live").textContent), { timeout: 15000 });
  console.log("edge", await page.$eval("#edge-live", (el) => el.textContent.slice(0, 140)));

  await page.goto("about:blank");
  await page.goto(BASE + "/try/#compare", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#compare-body tr").length >= 6, { timeout: 30000 });
  const compareText = await page.$eval("#compare-body", (el) => el.innerText);
  console.log("compare\n" + compareText);
  if (!/Flat Banker/.test(compareText) || !/Martingale/.test(compareText) || !/1-3-2-6/.test(compareText)) fail("compare table incomplete");

  await page.goto("about:blank");
  await page.goto(BASE + "/try/#time-cap", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#time-body tr").length >= 4 && document.querySelectorAll("#time-open-body tr").length >= 4, { timeout: 30000 });
  console.log("time cap rows", await page.$$eval("#time-body tr", (n) => n.length));

  await page.goto("about:blank");
  await page.goto(BASE + "/try/#plan", { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 300));
  const plan = await page.$eval("#plan-summary", (el) => el.textContent);
  console.log("plan", plan);
  if (!/\$1,000/.test(plan) || !/200 hands/.test(plan)) fail("plan did not reflect settings: " + plan);

  await page.goto("about:blank");
  await page.goto(BASE + "/try/#card", { waitUntil: "domcontentloaded" });
  const card = await page.evaluate(() => ({
    bank: document.getElementById("card-bank").value,
    help: document.querySelector("#wallet-card .helpline").innerText,
    strategy: document.getElementById("card-strategy").value
  }));
  console.log("card", card);
  if (!/1-800-GAMBLER/.test(card.help)) fail("card missing helpline");
  if (!card.bank) fail("card bankroll empty");
  await page.screenshot({ path: OUT + "/try-card-desktop.png" });

  const pdfPage = await browser.newPage();
  await pdfPage.goto(BASE + "/try/#card", { waitUntil: "domcontentloaded" });
  await pdfPage.waitForSelector("#card-bank");
  const client = await pdfPage.createCDPSession();
  await client.send("Browser.setDownloadBehavior", {
    behavior: "allow",
    downloadPath: OUT,
    eventsEnabled: true
  });
  await pdfPage.click("#download-pdf");
  const dest = OUT + "/walk-away-card.pdf";
  let bytes = null;
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 200));
    const names = fs.readdirSync(OUT).filter((name) => name.endsWith(".pdf"));
    if (names.length) {
      bytes = fs.readFileSync(OUT + "/" + names[0]);
      if (names[0] !== "walk-away-card.pdf") fs.renameSync(OUT + "/" + names[0], dest);
      break;
    }
  }
  if (!bytes) fail("PDF was not downloaded");
  else {
    console.log("pdf", bytes.slice(0, 8).toString(), bytes.length);
    if (!bytes.slice(0, 5).toString().startsWith("%PDF")) fail("download is not a PDF");
  }

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.goto(BASE + "/try/", { waitUntil: "networkidle0" });
  await page.waitForSelector("#wab-bankroll");
  const fold = await page.evaluate(() => {
    const calc = document.getElementById("bankroll").getBoundingClientRect();
    const signup = document.getElementById("signup").getBoundingClientRect();
    return { calcTop: calc.top, signupTop: signup.top, inner: window.innerHeight };
  });
  console.log("mobile fold", fold);
  if (fold.calcTop > 420) fail("calculator starts too low on mobile: " + fold.calcTop);
  if (fold.signupTop < fold.inner) fail("signup should not be in the first mobile screen");
  await page.screenshot({ path: OUT + "/try-mobile.png" });

  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 20000 });
  await page.screenshot({ path: OUT + "/home-desktop.png" });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.screenshot({ path: OUT + "/home-mobile.png" });

  const help = await browser.newPage();
  await help.goto(BASE + "/help/", { waitUntil: "load", timeout: 20000 });
  const helpInfo = await help.evaluate(() => ({
    forms: document.forms.length,
    mail: document.querySelector("[data-cta='mail']").href,
    text: document.body.innerText.includes("1-800-GAMBLER")
  }));
  console.log("help", helpInfo);
  if (helpInfo.forms !== 0) fail("help page has a form");
  if (!helpInfo.mail.startsWith("mailto:hello@walkawaybaccarat.com")) fail("help mailto");
  if (!helpInfo.text) fail("help missing helpline");

  const welcome = await browser.newPage();
  await welcome.goto(BASE + "/lab/welcome?session_id=cs_test_abc123XYZ", { waitUntil: "load", timeout: 20000 });
  const welcomeUrl = welcome.url();
  const ref = await welcome.evaluate(() => ({
    hidden: document.getElementById("checkout-ref").hidden,
    text: document.getElementById("ref-value").textContent,
    missingHidden: document.getElementById("checkout-missing").hidden
  }));
  console.log("welcome", welcomeUrl, ref);
  if (!ref.text.includes("cs_test_abc123XYZ")) fail("session id not shown: " + JSON.stringify(ref) + " url " + welcomeUrl);
  await welcome.goto(BASE + "/lab/welcome/", { waitUntil: "load", timeout: 20000 });
  const bare = await welcome.evaluate(() => ({
    refHidden: document.getElementById("checkout-ref").hidden,
    missingHidden: document.getElementById("checkout-missing").hidden
  }));
  console.log("welcome bare", bare);
  if (!bare.refHidden || bare.missingHidden) fail("bare welcome page should not show a reference");

  await browser.close();
  if (!process.exitCode) console.log("BROWSER CHECKS PASSED");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
