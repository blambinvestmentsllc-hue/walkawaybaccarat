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

  function payUrl(url, plan, promo) {
    if (!url) return url;
    try {
      var next = new URL(url, window.location.href);
      next.searchParams.set("client_reference_id", plan);
      if (promo) next.searchParams.set("prefilled_promo_code", promo);
      return next.toString();
    } catch (e) { return url; }
  }

  apply("[data-cta='monthly']", payUrl(cfg.stripe.monthlyUrl, "monthly"));
  apply("[data-cta='lifetime']", payUrl(cfg.stripe.lifetimeUrl, "lifetime"));
  apply("[data-cta='walk71']", payUrl(cfg.stripe.walk71Url || cfg.stripe.monthlyUrl, "monthly", cfg.trialCode || "WALK71"));
  var spanish = (document.documentElement.lang || "").toLowerCase().indexOf("es") === 0;
  var bookUrl = spanish
    ? (cfg.bookUrlEs || cfg.bookUrl)
    : (cfg.bookUrl || (cfg.book && cfg.book.url));
  apply("[data-cta='book']", bookUrl);
  if (bookUrl && /^https?:/i.test(bookUrl)) {
    var books = document.querySelectorAll("[data-cta='book']");
    for (var b = 0; b < books.length; b++) {
      books[b].target = "_blank";
      books[b].rel = "noopener";
    }
  }

  var prices = document.querySelectorAll("[data-price='monthly']");
  for (var p = 0; p < prices.length; p++) prices[p].textContent = cfg.stripe.monthlyPrice;
  prices = document.querySelectorAll("[data-price='lifetime']");
  for (p = 0; p < prices.length; p++) prices[p].textContent = cfg.stripe.lifetimePrice;

  var codes = document.querySelectorAll("[data-trial-code]");
  for (var c = 0; c < codes.length; c++) codes[c].textContent = cfg.trialCode;

  var wait = cfg.waitlist;
  if (wait && wait.action) {
    var forms = document.querySelectorAll("form[data-waitlist]");
    for (var f = 0; f < forms.length; f++) {
      forms[f].action = wait.action;
      forms[f].method = "POST";
      setHidden(forms[f], "_subject", wait.subject);
      setHidden(forms[f], "_template", wait.template);
      setHidden(forms[f], "_captcha", wait.captcha);
      setHidden(forms[f], "_next", wait.next);
    }
  }

  function setHidden(form, name, value) {
    if (value == null) return;
    var field = form.querySelector('input[name="' + name + '"]');
    if (!field) {
      field = document.createElement("input");
      field.type = "hidden";
      field.name = name;
      form.insertBefore(field, form.firstChild);
    }
    field.value = value;
  }

  var mails = document.querySelectorAll("[data-cta='mail']");
  for (var m = 0; m < mails.length; m++) {
    mails[m].href = "mailto:" + cfg.contactEmail;
    if (mails[m].getAttribute("data-fill") === "email") mails[m].textContent = cfg.contactEmail;
  }
})();
