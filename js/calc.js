/* Ціна виробу на замовлення. Та сама формула, що в базі (zn_quote): тут лише щоб сума
   мінялась одразу під рукою, остаточну рахує база під час заявки.
   Міняєте тут — міняйте й там, dev/test.mjs звіряє обидві. */
(function (root) {
  'use strict';
  var num = function (v) {
    var s = String(v == null ? '' : v).replace(/[\s ]/g, '').replace(',', '.');
    return /^\d{1,12}(\.\d{1,6})?$/.test(s) ? Number(s) : null;
  };
  // з половиною вгору, без хвостів на кшталт 1.0049999
  var round = function (n, p) { var k = Math.pow(10, p || 0); return Math.round(Number((n * k).toPrecision(13))) / k; };

  /* svc — картка виробу, opts — обрані варіанти, all — усі варіанти цього виробу,
     tiers — її знижки, inp — { qty, w, h, pages, meters } */
  function quote(svc, opts, all, tiers, inp) {
    var x = svc.extra || {}, q = num(inp.qty), min = Math.max(1, num(x.min_qty) || 1);
    if (q === null || q < min || q > 1000000 || q % 1) return { error: 'qty', min: min };
    var w = 0, h = 0, pages = 0, meters = 0;
    if (String(x.size) === 'true') {
      w = num(inp.w); h = num(inp.h);
      if (!(w > 0 && h > 0 && w <= 5000 && h <= 5000)) return { error: 'size' };
    }
    if (String(x.pages) === 'true') {
      pages = num(inp.pages);
      if (!(pages >= 1 && pages <= 2000) || pages % 1) return { error: 'pages' };
    }
    if (String(x.meters) === 'true') {
      meters = num(inp.meters);
      if (meters === null || meters > 10000) return { error: 'meters' };
    }
    var groups = {}; all.forEach(function (o) { groups[o.extra.group] = 1; });
    if (opts.length !== Object.keys(groups).length) return { error: 'opts' };

    var unit = num(svc.price) || 0, once = 0, mult = 1, ask = false;
    opts.forEach(function (o) {
      var v = num(o.price) || 0;
      switch (o.extra.mode) {
        case 'order': once += v; break;
        case 'mult': mult *= v; break;
        case 'cm2': unit += v * w * h / 100; break;
        case 'page': unit += v * pages; break;
        case 'meter': unit += v * meters; break;
        case 'ask': ask = true; break;
        default: unit += v;
      }
    });
    var disc = 0;
    tiers.forEach(function (t) { if (num(t.extra.from) !== null && num(t.extra.from) <= q) disc = Math.max(disc, num(t.price) || 0); });
    disc = Math.min(disc, 90);
    unit *= mult;
    var floor = num(x.min_total) || 0, sum = round(unit * q * (1 - disc / 100) + once);
    var total = Math.max(sum, floor);
    return { qty: q, unit: round(unit, 2), once: once, disc: disc, total: !ask && total > 0 ? total : null, floor: total > sum ? floor : 0 };
  }

  var api = { num: num, quote: quote };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CALC = api;
})(typeof self !== 'undefined' ? self : this);
