/* Apply js/config.js to buy buttons, the book link, and the waitlist form. */
(function () {
  var cfg = window.WAB_CONFIG;
  if (!cfg) return;

  function apply(selector, url) {
    if (!url) return;
    var nodes = document.querySelectorAll(selector);
    var i;
    for (i = 0; i < nodes.length; i++) nodes[i].href = url;
  }

  apply("[data-cta='monthly']", cfg.stripe.monthlyUrl);
  apply("[data-cta='lifetime']", cfg.stripe.lifetimeUrl);
  apply("[data-cta='walk71']", cfg.stripe.walk71Url || cfg.stripe.monthlyUrl);
  apply("[data-cta='book']", cfg.book.url);

  var prices = document.querySelectorAll("[data-price='monthly']");
  for (var p = 0; p < prices.length; p++) prices[p].textContent = cfg.stripe.monthlyPrice;
  prices = document.querySelectorAll("[data-price='lifetime']");
  for (p = 0; p < prices.length; p++) prices[p].textContent = cfg.stripe.lifetimePrice;

  var codes = document.querySelectorAll("[data-trial-code]");
  for (var c = 0; c < codes.length; c++) codes[c].textContent = cfg.trialCode;

  var forms = document.querySelectorAll("form[data-waitlist]");
  for (var f = 0; f < forms.length; f++) forms[f].action = cfg.formspreeEndpoint;

  var mails = document.querySelectorAll("[data-cta='mail']");
  for (var m = 0; m < mails.length; m++) {
    mails[m].href = "mailto:" + cfg.contactEmail;
    if (mails[m].getAttribute("data-fill") === "email") mails[m].textContent = cfg.contactEmail;
  }
})();
