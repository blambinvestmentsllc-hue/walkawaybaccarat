/* 30-day experiment: daily anonymous counters, no IDs, no cookies, and no ad pixels. */
(function () {
  'use strict';
  var w = window, d = document;
  if (String(navigator.doNotTrack || w.doNotTrack) === '1' || navigator.globalPrivacyControl === true) return;
  if (new Date().getTime() >= Date.UTC(2027, 0, 11)) return;
  var site = location.origin === 'https://prodecapublishing.com' ? 'prodeca'
    : location.origin === 'https://walkawaybaccarat.com' ? 'baccarat' : '';
  if (!site) return;
  var params = new URLSearchParams(location.search);
  if (params.get('traffic_optout') === '1') return;
  var isApp = site === 'prodeca' && /^\/app\/(faa-part-107|series-65|series-66)\/quiz\/?$/.test(location.pathname);
  var game = site === 'baccarat' && /^\/(?:es\/)?play\/?$/.test(location.pathname);
  var page = (d.body && d.body.dataset.trafficPage) || '';
  if (isApp) page = location.pathname.split('/')[2];
  if (game && /^\/es\/play\/?$/.test(location.pathname)) page = 'es-play';
  var pages = site === 'prodeca' ? ['part-107','series-65','series-66'] :
      ['home','calculator','es-home','es-calculator','play','es-play'];
  function normalize(p) { return p === 'faa-part-107' ? 'part-107' : p; }
  page = normalize(page);
  if (!pages.includes(page)) return;

  // Only fixed campaign labels leave the browser; never send a referrer URL.
  var tagged = ['instagram','youtube','partner'];
  var allowedSource = tagged.concat(['search','direct','internal','other']);
  var source = 'direct';
  var utm = (params.get('utm_source') || '').toLowerCase();
  var via = (params.get('via') || '').toLowerCase();
  if (tagged.includes(utm)) source = utm;
  else if (allowedSource.includes(via)) source = via;
  else if (d.referrer) {
    source = 'other';
    try {
      var ref = new URL(d.referrer), h = ref.hostname.toLowerCase();
      if (ref.origin === location.origin) source = 'internal';
      else if (/(^|\.)instagram\.com$/.test(h)) source = 'instagram';
      else if (/(^|\.)(youtube\.com|youtu\.be)$/.test(h)) source = 'youtube';
      else if (/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(h)) source = 'search';
    } catch (ignore) {}
  }
  var events = site === 'prodeca' ? ['landing','prep_launch','quiz_complete','amazon_click'] :
      ['landing','play_launch','first_hand','amazon_click','card_download','calculator_launch'];
  var sent = Object.create(null);
  function record(action, options) {
    var targetPage = normalize(options && options.page || page);
    if (targetPage !== page || !events.includes(action) || sent[action]) return;
    sent[action] = true;
    try {
      w.fetch('https://ygdgtocfjqdosijytkjl.supabase.co/rest/v1/rpc/record_site_sprint_v1', {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        headers: {'Content-Type':'application/json', apikey: 'sb_publishable_szr6eIJvkglLL-lxcC65Mg_7IKhLrDB'},
        body: JSON.stringify({p_site:site,p_page:page,p_source:source,p_action:action})
      }).catch(function () {});
    } catch (ignore) {}
  }
  w.prodecaTraffic = {record:record};
  if (site === 'prodeca' && !isApp) {
    var previousTrack = w.prodecaTrack;
    w.prodecaTrack = function (name, props) {
      if (typeof previousTrack === 'function') previousTrack.apply(this, arguments);
      if (name === 'quiz_complete') record('quiz_complete', {page:props && props.exam});
      if (name === 'quiz_book_click') record('amazon_click', {page:props && props.exam});
    };
  }
  // The landing denominator excludes linked app workspaces and in-funnel game visits.
  if (!isApp && (!game || !params.has('via'))) record('landing');
  d.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[data-traffic-action]');
    if (a) record(a.dataset.trafficAction);
  }, true);
  // Carry only the fixed source label on relevant same-origin links; no visitor IDs.
  d.querySelectorAll('a[data-traffic-action]').forEach(function (a) {
    if (!['prep_launch','play_launch','calculator_launch'].includes(a.dataset.trafficAction)) return;
    try {
      var u = new URL(a.href);
      if (u.origin !== location.origin) return;
      u.searchParams.set('via',source);
      a.href = u.toString();
    } catch (ignore) {}
  });
})();
