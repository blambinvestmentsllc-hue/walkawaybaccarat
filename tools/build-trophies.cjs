/* Static trophy pages and preview images.
   The share link is /t/<system>-<tier>/ so a text-message crawler can see
   the right picture without running JavaScript. /t/?id= still opens the
   same card for a person. */
const fs = require("fs");
const path = require("path");
const puppeteer = require("/tmp/pw/node_modules/puppeteer-core");

const ROOT = path.join(__dirname, "..");
const SYSTEMS = [
  ["martingale", "Martingale"],
  ["flat-banker", "Flat bet"],
  ["paroli", "Paroli"],
  ["fibonacci", "Fibonacci"],
  ["1326", "1-3-2-6"],
  ["dalembert", "D'Alembert"],
  ["oscar", "Oscar's Grind"]
];
const TIERS = [
  ["bronze", "Bronze", "#8a4b24", "#f6d3b0"],
  ["silver", "Silver", "#6d7b86", "#f7fafc"],
  ["gold", "Gold", "#8d6412", "#ffe7a3"],
  ["master", "Master", "#4c2f86", "#ead9ff"]
];

function esc(s) {
  return String(s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
  });
}

function pageHtml(id, system, tier) {
  const title = tier[1] + " · " + system[1];
  const image = "https://walkawaybaccarat.com/assets/og/trophies/" + id + ".jpg";
  const url = "https://walkawaybaccarat.com/t/" + id + "/";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · Walk Away Baccarat</title>
  <meta name="description" content="The ${esc(tier[1])} ${esc(system[1])} trophy at Walk Away Baccarat.">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(title)} · Walk Away Baccarat">
  <meta property="og:description" content="A trophy from the Walk Away Baccarat table.">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)} · Walk Away Baccarat">
  <meta name="twitter:description" content="A trophy from the Walk Away Baccarat table.">
  <meta name="twitter:image" content="${image}">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">
  <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png">
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px; background: radial-gradient(circle at 50% 0%, #1f5a34, #0c2416 55%); color: #f6edd4; font: 18px/1.4 Georgia, "Times New Roman", serif; }
    .card { width: min(420px, 100%); border: 3px solid #e0c56a; border-radius: 22px; padding: 28px 22px 22px; text-align: center; background: rgba(8, 28, 16, .72); box-shadow: 0 24px 60px rgba(0,0,0,.35); }
    .kicker { margin: 0; letter-spacing: .16em; text-transform: uppercase; font: 600 12px/1.2 "Source Sans 3", sans-serif; color: #e0c56a; }
    .medal { width: 148px; height: 148px; margin: 18px auto 8px; border-radius: 50%; display: grid; place-items: center; background: radial-gradient(circle at 38% 32%, ${tier[3]}, ${tier[2]}); box-shadow: 0 0 0 8px rgba(224,197,106,.2), 0 12px 30px rgba(0,0,0,.35); }
    .medal b { font-size: 42px; color: #2a2416; }
    h1 { margin: 8px 0 0; font-size: 40px; line-height: 1; }
    h2 { margin: 6px 0 0; font-weight: 500; font-size: 22px; color: #e7d7a4; }
    .who { min-height: 1.4em; margin: 14px 0 0; font-size: 18px; }
    a.cta { display: inline-block; margin-top: 18px; padding: 12px 18px; border-radius: 999px; background: #e0c56a; color: #2a2416; font: 700 16px/1 "Source Sans 3", sans-serif; text-decoration: none; }
    p.fine { margin: 14px 0 0; color: #cbb98a; font: 14px/1.4 "Source Sans 3", sans-serif; }
  </style>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-JTS0P93C1Z"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());

    gtag('config', 'G-JTS0P93C1Z');
  </script>
</head>
<body>
  <article class="card">
    <p class="kicker">Walk Away Baccarat</p>
    <div class="medal" aria-hidden="true"><b>${esc(tier[1].slice(0, 1))}</b></div>
    <h1>${esc(tier[1])}</h1>
    <h2>${esc(system[1])}</h2>
    <p class="who" id="who">Earned on the table.</p>
    <a class="cta" href="/play/">Play the free table</a>
    <p class="fine">Play money. No cash-out. 21+.</p>
  </article>
  <script>
    (function () {
      var raw = new URLSearchParams(location.search).get("n") || "";
      var name = String(raw).trim().replace(/\\s+/g, " ").slice(0, 24);
      if (!name || /@/.test(name) || /\\d/.test(name) || !/^[A-Za-z][A-Za-z .'\\-]*$/.test(name)) return;
      document.getElementById("who").textContent = name + " earned the ${esc(tier[1])} ${esc(system[1])} trophy.";
    })();
  </script>
</body>
</html>
`;
}

function previewHtml(system, tier) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1200px;height:630px}
  body{display:grid;place-items:center;background:radial-gradient(circle at 50% 20%, #1f5a34, #0c2416 62%); color:#f6edd4; font-family:Georgia,serif}
  .card{width:1040px;height:500px;border:6px solid #e0c56a;border-radius:36px;display:grid;grid-template-columns:320px 1fr;align-items:center;padding:36px 48px;background:rgba(8,28,16,.78)}
  .medal{width:240px;height:240px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 38% 32%, ${tier[3]}, ${tier[2]});box-shadow:0 0 0 12px rgba(224,197,106,.22)}
  .medal b{font-size:92px;color:#2a2416}
  .kicker{margin:0;letter-spacing:.18em;text-transform:uppercase;font:600 22px/1 sans-serif;color:#e0c56a}
  h1{margin:12px 0 0;font-size:84px;line-height:.95}
  h2{margin:10px 0 0;font-size:40px;font-weight:500;color:#e7d7a4}
  p{margin:18px 0 0;font:28px/1.3 sans-serif;color:#f6edd4}
</style></head>
<body><div class="card"><div class="medal"><b>${esc(tier[1].slice(0, 1))}</b></div><div><p class="kicker">Walk Away Baccarat</p><h1>${esc(tier[1])}</h1><h2>${esc(system[1])}</h2><p>A trophy from the table.</p></div></div></body></html>`;
}

function indexHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Trophies · Walk Away Baccarat</title>
  <meta name="description" content="Trophies from the Walk Away Baccarat table.">
  <link rel="canonical" href="https://walkawaybaccarat.com/t/">
  <meta property="og:title" content="Trophies · Walk Away Baccarat">
  <meta property="og:description" content="A trophy from the Walk Away Baccarat table.">
  <meta property="og:image" content="https://walkawaybaccarat.com/assets/og/trophies/flat-banker-gold.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="https://walkawaybaccarat.com/assets/og/trophies/flat-banker-gold.jpg">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">
  <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png">
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <style>
    body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: #0c2416; color: #f6edd4; font: 18px/1.45 Georgia, serif; text-align: center; padding: 24px; }
    a { color: #e0c56a; }
  </style>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-JTS0P93C1Z"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());

    gtag('config', 'G-JTS0P93C1Z');
  </script>
</head>
<body>
  <main>
    <h1>Trophies</h1>
    <p>A shared trophy opens its own card. The table is free to try.</p>
    <p><a href="/play/">Play the free table</a></p>
  </main>
  <script>
    (function () {
      var q = new URLSearchParams(location.search);
      var id = q.get("id") || "";
      if (!/^[a-z0-9-]+$/.test(id)) return;
      var n = q.get("n") || "";
      var name = String(n).trim().slice(0, 24);
      location.replace("/t/" + id + "/" + (name ? "?n=" + encodeURIComponent(name) : ""));
    })();
  </script>
</body>
</html>
`;
}

async function main() {
  const imgDir = path.join(ROOT, "assets", "og", "trophies");
  fs.mkdirSync(imgDir, { recursive: true });
  const locs = ["https://walkawaybaccarat.com/t/"];
  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: "new",
    args: ["--no-sandbox"]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  for (const system of SYSTEMS) {
    for (const tier of TIERS) {
      const id = system[0] + "-" + tier[0];
      const dir = path.join(ROOT, "t", id);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "index.html"), pageHtml(id, system, tier));
      await page.setContent(previewHtml(system, tier), { waitUntil: "domcontentloaded" });
      await page.screenshot({ path: path.join(imgDir, id + ".jpg"), type: "jpeg", quality: 82 });
      locs.push("https://walkawaybaccarat.com/t/" + id + "/");
    }
  }
  await browser.close();
  fs.mkdirSync(path.join(ROOT, "t"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "t", "index.html"), indexHtml());
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://walkawaybaccarat.com/</loc></url>
  <url><loc>https://walkawaybaccarat.com/play/</loc></url>
  <url><loc>https://walkawaybaccarat.com/trip/</loc></url>
  <url><loc>https://walkawaybaccarat.com/card/</loc></url>
  <url><loc>https://walkawaybaccarat.com/try/</loc></url>
  <url><loc>https://walkawaybaccarat.com/lab/</loc></url>
  <url><loc>https://walkawaybaccarat.com/plan/</loc></url>
  <url><loc>https://walkawaybaccarat.com/results/</loc></url>
  <url><loc>https://walkawaybaccarat.com/method/</loc></url>
  <url><loc>https://walkawaybaccarat.com/help/</loc></url>
${locs.map(function (loc) { return "  <url><loc>" + loc + "</loc></url>"; }).join("\n")}
</urlset>
`;
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sitemap);
  console.log("trophies", locs.length);
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
