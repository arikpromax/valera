/* ============================================================
   Значки: сторінки. Яку саме малювати, каже <body data-page="…">.
   ============================================================ */
(function () {
  'use strict';
  var Z = window.Z, $ = Z.$, $$ = Z.$$, esc = Z.esc, T = Z.T, money = Z.money, icon = Z.icon;
  var P = {};
  var put = function (sel, html, root) { var e = typeof sel === 'string' ? $(sel, root) : sel; if (e && e.dataset.html !== html) { e.dataset.html = html; e.innerHTML = html; return true; } return false; };
  var findSeries = function (id) { return Z.seriesAll().find(function (s) { return s.id === Number(id); }); };
  // «Князі Київської Русі, №1»
  var line = function (s) { return [s.x.theme, s.x.no && '№' + String(s.x.no).replace(/^№\s*/, '')].filter(Boolean).join(', '); };
  var head = function (h, p) { return '<div class="wrap head"><h1>' + esc(T(h)) + '</h1>' + (T(p) ? '<div class="head__p">' + Z.paras(T(p)) + '</div>' : '') + '</div>'; };
  // скільки лишилось, словами
  function stock(s) {
    if (s.state === 'closed') return 'Продаж завершено';
    if (s.state === 'sold') return 'Тираж розкуплено';
    if (s.state === 'next') return 'Першу партію розкуплено';
    if (s.state === 'queue') return 'Усі значки відкладено, ще не оплачено ' + s.unpaid;
    if (s.state === 'plan') return 'Тираж ' + s.run + ', дату старту оголосимо';
    if (s.state === 'soon') return 'Старт ' + Z.when(s.starts);
    return (s.more ? 'Перша партія: залишилось ' : 'Залишилось ') + s.left + ' з ' + s.total;
  }
  // коли відкриється решта номерів
  var second = function (s) { return 'Друга партія, № ' + (s.part + 1) + '–' + s.run + ': ' + (s.part2 ? 'старт ' + Z.when(s.part2) : 'дату оголосимо') + '.'; };

  /* ---------- мапа номерів: увесь тираж, клітинка за клітинкою ---------- */
  var reg = {}; // реєстр номерів значка: продані, музейні, постійні, чи відкладені сотні
  function loadSold(s) { return Z.api('zn_numbers', { p_slug: 'znachky', p_series: s.id }).then(function (r) { if (r && r.ok) reg[s.id] = r; }); }
  var WALL = { lot: ', на аукціоні', sold: ', продано', mus: ', музейний фонд', set: ', у повному наборі після серії', keep: ', чекає на постійного власника', later: ', друга партія', '': ', вільний' };
  function wall(s) {
    if (!s || s.run < 1 || s.run > 3000) return '';
    var R = reg[s.id] || {}, has = function (a) { var o = {}; (a || []).forEach(function (n) { o[n] = 1; }); return o; };
    var sold = has(R.sold), kept = has(R.kept), mus = has(R.museum), lot = {};
    Z.lotsOf(s.id).forEach(function (l) { lot[l.num] = l; });
    var out = ''; for (var n = 1; n <= s.run; n++) {
      if (lot[n]) { out += '<a href="' + Z.lotUrl(lot[n]) + '" class="n n--lot' + (Z.isOpen(lot[n]) ? '' : ' n--past') + '" data-n="' + n + '" data-k="lot">' + Z.pad(n, s.run) + '</a>'; continue; }
      var k = sold[n] ? 'sold' : mus[n] ? 'mus' : R.hundreds && n % 100 === 0 ? 'set' : n > s.open ? 'later' : kept[n] ? 'keep' : '';
      out += '<i class="n' + (k ? ' n--' + k : '') + '" data-n="' + n + '" data-k="' + k + '"></i>';
    }
    return out;
  }
  function wallBox(s) {
    var R = reg[s.id] || {}, keys = [['', 'Вільний'], ['sold', 'Продано'], ['lot', 'Аукціон']];
    if ((R.museum || []).some(function (n) { return n <= s.run; })) keys.push(['mus', 'Музейний фонд']);
    if (R.hundreds && s.run >= 100) keys.push(['set', 'Сотні: у повний набір']);
    if ((R.kept || []).some(function (n) { return n <= s.open; })) keys.push(['keep', 'Постійний номер']);
    if (s.more) keys.push(['later', 'Друга партія']);
    return '<div class="wall-box"><p class="wall-cap" aria-live="off">' + keys.map(function (k) { return '<span class="key' + (k[0] ? ' key--' + k[0] : '') + '">' + k[1] + '</span>'; }).join('') + '<output></output></p>' +
      '<div class="wall" data-series="' + s.id + '">' + wall(s) + '</div></div>';
  }
  function wireWall(root) {
    root.addEventListener('pointerover', function (e) {
      var c = e.target.closest('.n'); if (!c) return;
      var s = findSeries(c.parentNode.dataset.series);
      $('output', c.closest('.wall-box')).textContent = '№ ' + Z.no(c.dataset.n, s.run) + WALL[c.dataset.k || ''];
    });
  }

  /* ---------- головна ---------- */
  var STATE = { open: 'В наявності', soon: 'Незабаром', plan: 'Незабаром', queue: 'Є черга', next: 'Друга партія', sold: 'Розкуплено', closed: 'Завершено', set: 'Аукціон' };
  var lineHead = function (title, link) { return '<div class="lh"><h2>' + esc(title) + '</h2><i></i>' + (link || '') + '</div>'; };
  // куди веде плитка: сторінка або перший виріб із таким кодом («poslugy» — давній код сторінки виробів)
  function target(v) {
    if (/^svc:/.test(v)) { var s = Z.list('services').find(function (i) { return i.extra.catkey === v.slice(4); }); return s ? 'vyrib.html?id=' + s.id : 'vyroby.html'; }
    if (v === 'poslugy') return 'vyroby.html';
    return !v || v === 'serii' ? '#katalog' : /^[a-z-]+$/.test(v) ? v + '.html' : '#katalog'; // каталог — на цій самій сторінці
  }
  var people = function (n) { return Z.plural(n, 'людина', 'людини', 'людей'); };
  var ahead = function (n) { return n ? 'Перед вами ' + people(n) + '.' : 'Ви перші в черзі.'; };
  // купити з картки або зі сторінки випуску: значок одразу відкладається, далі оплата; розібрали — місце в черзі
  function buy(id, b, num) {
    if (!Z.state.me) return Z.login();
    if (Z.state.verify && !Z.state.me.verified) { location.href = 'kabinet.html#profil'; return; }
    var own = !num && (findSeries(id) || {}).keep;
    if (own && own.later && !b.dataset.sure) { // його номер ще попереду: зараз випаде інший
      Z.ask('Купити зараз?', 'Ваш постійний № ' + own.num + ' буде в другій партії. Якщо купите зараз, номер випаде випадковий, а постійний піде в продаж.', 'Так, купити').then(function (y) { if (y) { b.dataset.sure = '1'; buy(id, b, num); } });
      return;
    }
    b.disabled = true;
    Z.my('zn_buy', num ? { p_series: id, p_num: num } : { p_series: id }).then(function (r) {
      if (r.queue) {
        if (document.body.dataset.page !== 'seriia') { location.href = Z.serUrl({ id: id }); return; }
        b.disabled = false; Z.say('Ви в черзі. ' + ahead(r.queue.ahead)); Z.refresh(); return;
      }
      if (r.ok || r.error === 'already') { location.href = 'zamovlennia.html?ref=' + r.ref + (r.ok ? '&new=1' : ''); return; }
      b.disabled = false; Z.say(Z.message(r), true); Z.refresh();
    });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-buy]'); if (b) buy(Number(b.dataset.buy), b); });
  P.home = {
    title: function () { return Z.q('q').trim() ? 'Пошук' : ''; },
    draw: function (root) {
      if (Z.q('q').trim()) { root.innerHTML = '<div class="wrap found"><h1>Пошук: ' + esc(Z.q('q').trim()) + '</h1><div id="katalog"></div></div>'; shop.mount($('#katalog')); return; }
      var hero = Z.list('site_photos').find(function (i) { return i.extra.slot === 'hero'; }) || {};
      var text = function (t) { return esc(t).replace(/\n/g, ' <br>'); };
      var slide = function (img, body) { return '<div class="slide' + (img ? ' slide--photo' : '') + '"><div class="hero__pic">' + Z.pic(img) + '</div><div class="wrap"><div class="hero__t">' + body + '</div></div></div>'; };
      // перший банер спільний; решту видно лише на телефоні, їх гортають пальцем
      var more = Z.list('slides').map(function (s) { return slide(s.image, '<h2>' + text(s.title) + '</h2>' + Z.paras(s.text) + '<div class="hero__b"><a class="btn" href="' + target(s.extra.link) + '">' + esc(s.extra.btn || 'Докладніше') + icon('arrow') + '</a></div>'); });
      var ICO = { serii: 'cart', aukcion: 'gavel', 'svc:sheet': 'printer', 'svc:book': 'printer' };
      root.innerHTML = '<section class="hero"><div class="hero__track">' + slide(hero.image, '<h1>' + text(T('home_title')) + '</h1><div class="hero__p">' + Z.paras(T('home_text')) + '</div>' + (T('home_text_m') ? '<div class="hero__p hero__p--m">' + Z.paras(T('home_text_m')) + '</div>' : '') +
          '<div class="hero__b"><a class="btn" href="#katalog">' + esc(T('home_btn1')) + icon('arrow') + '</a></div>') + more.join('') + '</div>' +
          (more.length ? '<div class="dots">' + [0].concat(more).map(function (x, i) { return '<button type="button" aria-label="Банер ' + (i + 1) + '"' + (i ? '' : ' aria-current="true"') + '></button>'; }).join('') + '</div>' : '') + '</section>' +
        '<section class="wrap block block--dirs">' + lineHead(T('dirs_title')) + '<div class="dirs">' + Z.list('dirs').map(function (d) {
          return '<a class="dir" href="' + target(d.extra.link) + '"><span class="dir__i">' + icon(d.extra.icon || ICO[d.extra.link] || 'pen') + '</span><span class="dir__t"><h3>' + esc(d.title) + '</h3>' + Z.paras(d.text) + '</span>' + icon('arrow') + '</a>';
        }).join('') + '</div></section>' +
        '<section class="wrap block" id="katalog">' + lineHead(T('news_title')) + '<div id="shop"></div></section>' +
        '<section class="trust"><div class="wrap"><ul>' + Z.list('trust').map(function (t) { return '<li>' + icon(t.extra.icon) + esc(t.title) + '</li>'; }).join('') + '</ul></div></section>';
      shop.mount($('#shop'));
      var track = $('.hero__track'), dots = $$('.dots button');
      dots.forEach(function (d, i) { d.addEventListener('click', function () { track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); }); });
      track.addEventListener('scroll', function () {
        var n = Math.round(track.scrollLeft / track.clientWidth); dots.forEach(function (d, i) { if (i === n) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      }, { passive: true });
    },
    live: function () { shop.live(); }
  };
  function services() {
    return '<div class="svcs">' + Z.list('services').map(function (i) {
      return '<a class="svc" href="vyrib.html?id=' + i.id + '">' + Z.pic(i.image) + '<span class="svc__t"><h3>' + esc(i.title) + '</h3>' + Z.paras(String(i.text).split('\n')[0]) + '<span class="svc__go">' + (Z.on(i.extra.calc) ? 'Порахувати ціну' : 'Описати виріб') + icon('arrow') + '</span></span></a>';
    }).join('') + '</div>';
  }

  /* ---------- каталог на головній: вкладки тем, рядок із фільтрами й квадратні картки ---------- */
  var SALE = { open: 'Можна купити', soon: 'Незабаром', over: 'Розкуплено або завершено' }, SALE_OF = { open: 'open', queue: 'open', soon: 'soon', next: 'soon', plan: 'soon', sold: 'over', closed: 'over', set: '' };
  var shop = {
    mount: function (root) {
      var self = this, w = this.w = Z.q('q').trim().toLowerCase();
      this.f = { theme: '', metal: '', state: '' }; this.sort = 'first';
      root.innerHTML = '<div class="cat"><div class="seg" id="themes"></div>' +
        '<div class="catbar"><button type="button" class="catbar__f" id="fopen">' + icon('filter') + 'Фільтри<b hidden></b></button><span class="mute" id="count" aria-live="polite"></span>' +
        '<label class="sel"><span>Порядок</span><select id="sort"><option value="first">Спершу доступні</option><option value="low">Дешевші</option><option value="high">Дорожчі</option></select>' + icon('down') + '</label></div>' +
        '<div class="act" id="act"></div><div class="tiles" id="cards"></div></div><dialog class="drawer" id="drawer" aria-label="Фільтри"></dialog>';
      $('#sort').addEventListener('change', function () { self.sort = this.value; self.live(); });
      $('#themes').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { self.f.theme = b.dataset.v; self.live(); } });
      $('#act').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { self.f[b.dataset.k] = ''; self.live(); } });
      $('#fopen').addEventListener('click', function () { self.drawer(); $('#drawer').showModal(); });
      $('#drawer').addEventListener('click', function (e) {
        if (e.target === this || e.target.closest('[data-close]')) return this.close(); // клік повз панель теж закриває
        if (e.target.closest('[data-reset]')) { self.f.metal = self.f.state = ''; self.drawer(); self.live(); }
      });
      $('#drawer').addEventListener('change', function (e) { self.f[e.target.name] = e.target.value; self.live(); self.total(); });
      if (w) this.find();
    },
    // пошук із шапки: випуски, номери на аукціоні й вироби
    find: function () {
      var w = this.w, num = /^\d{1,6}$/.test(w) ? Number(w) : 0;
      var lots = num ? Z.lotsOf().filter(function (l) { return l.num === num; }) : [];
      var svc = Z.list('services').filter(function (i) { return (i.title + ' ' + i.text).toLowerCase().indexOf(w) >= 0; });
      $('#cards').insertAdjacentHTML('afterend', (lots.length ? '<h2 class="past">Номер на аукціоні</h2><div class="lots">' + lots.map(function (l) { var s = findSeries(l.series); return Z.lotCard(l, s.run, s.title); }).join('') + '</div>' : '') +
        (svc.length ? '<h2 class="past">Вироби на замовлення</h2><ul class="links">' + svc.map(function (i) { return '<li><a href="vyrib.html?id=' + i.id + '">' + esc(i.title) + '</a></li>'; }).join('') + '</ul>' : ''));
    },
    // випуски за фільтрами; skip — фільтр, який не враховуємо (для лічильників на вкладках)
    pick: function (skip) {
      var f = this.f, w = this.w;
      return Z.seriesAll().filter(function (s) {
        return (!w || (s.title + ' ' + s.text + ' ' + s.x.theme + ' ' + s.x.metal).toLowerCase().indexOf(w) >= 0) &&
          (skip === 'theme' || !f.theme || s.x.theme === f.theme) && (!f.metal || s.x.metal === f.metal) && (!f.state || SALE_OF[s.state] === f.state);
      });
    },
    values: function (k) { return Z.seriesAll().map(function (s) { return k === 'state' ? SALE_OF[s.state] : s.x[k]; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }); },
    total: function () { var b = $('#drawer [data-close].btn'); if (b) b.textContent = 'Показати ' + Z.plural(this.pick().length, 'випуск', 'випуски', 'випусків'); },
    drawer: function () {
      var self = this, group = function (k, name, text) {
        var v = self.values(k); if (v.length < 2) return '';
        return '<fieldset><legend>' + name + '</legend><div class="opts">' + [''].concat(v).map(function (x) { return '<label class="opt"><input type="radio" name="' + k + '" value="' + esc(x) + '"' + (self.f[k] === x ? ' checked' : '') + '><span>' + esc(x ? (text ? text[x] : x) : 'Усі') + '</span></label>'; }).join('') + '</div></fieldset>';
      };
      $('#drawer').innerHTML = '<div class="drawer__in"><div class="drawer__h"><h2>Фільтри</h2><button type="button" data-close aria-label="Закрити">' + icon('x') + '</button></div>' +
        group('metal', 'Метал') + group('state', 'Продаж', SALE) + '<div class="drawer__b"><button type="button" class="btn" data-close></button><button type="button" class="link" data-reset>Скинути</button></div></div>';
      this.total();
    },
    live: function () {
      var f = this.f, w = this.w, themes = this.values('theme'), base = this.pick('theme'), seg = $('#themes');
      var rank = { open: 0, queue: 0, soon: 1, next: 1, plan: 2, set: 2, sold: 3, closed: 4 }, by = { first: function (a, b) { return rank[a.state] - rank[b.state]; }, low: function (a, b) { return a.price - b.price; }, high: function (a, b) { return b.price - a.price; } }[this.sort];
      seg.hidden = !themes.length;
      put(seg, [''].concat(themes).map(function (t) { return '<button type="button" data-v="' + esc(t) + '" aria-pressed="' + (f.theme === t) + '">' + esc(t || 'Усі') + '<i>' + base.filter(function (s) { return !t || s.x.theme === t; }).length + '</i></button>'; }).join(''));
      var a = this.pick().sort(by), on = (f.metal ? 1 : 0) + (f.state ? 1 : 0), b = $('#fopen b');
      b.hidden = !on; b.textContent = on;
      $('#fopen').hidden = this.values('metal').length < 2 && this.values('state').length < 2;
      $('#count').textContent = Z.plural(a.length, 'випуск', 'випуски', 'випусків');
      put('#act', [['metal', f.metal], ['state', SALE[f.state]]].filter(function (x) { return x[1]; }).map(function (x) { return '<button type="button" data-k="' + x[0] + '">' + esc(x[1]) + icon('x') + '</button>'; }).join(''));
      put('#cards', a.map(function (s) {
        return '<article class="tile"><span class="tile__pic"><span class="badge badge--' + s.state + '">' + (s.pre && s.state === 'open' ? 'Передзамовлення' : STATE[s.state]) + '</span>' + Z.pic(s.image, s.title) + '</span>' +
          '<span class="tile__k">' + esc(line(s)) + '</span><h3><a href="' + Z.serUrl(s) + '">' + esc(s.title) + '</a></h3><div class="tile__b">' + (s.set ? '<span class="mute">Лише на аукціоні</span>' : s.price ? '<b>' + money(s.price) + '</b>' : '<span class="mute">Ціну оголосимо</span>') +
          (s.mine ? '<a class="tile__go tile__go--mine" href="zamovlennia.html?ref=' + s.mine + '" title="Ви вже придбали" aria-label="Ви вже придбали: ' + esc(s.title) + '">' + icon('check') + '</a>' : s.state === 'open' ? '<button type="button" class="tile__go" data-buy="' + s.id + '" title="Додати в кошик" aria-label="Додати в кошик: ' + esc(s.title) + '">' + icon('cart') + '</button>' : '') + '</div></article>';
      }).join('') || '<p class="empty">' + (w ? 'Серед випусків нічого не знайдено.' : 'За цими умовами випусків немає.') + '</p>');
    }
  };

  /* ---------- сторінка значка: зверху «Купити», нижче номери з аукціону рядками ---------- */
  P.seriia = {
    // тисячі відкритих сторінок: питаємо базу рідше, коли торгів немає, і не всі разом
    every: function () { var s = findSeries(P.seriia.id); return (s && s.lots && Z.lotsOf(s.id).some(Z.isOpen) ? 5000 : s && s.state === 'open' ? 9000 : s && s.state === 'queue' ? 14000 : 20000) * (0.85 + Math.random() * 0.3); },
    title: function () { var s = findSeries(Z.q('id')); return s ? s.title : 'Значок'; },
    draw: function (root) {
      var s = findSeries(Z.q('id')), self = this; this.id = s && s.id;
      if (!s) { root.innerHTML = '<div class="wrap empty"><h1>Такого значка немає</h1><a class="btn" href="index.html#katalog">До випусків</a></div>'; return; }
      var pics = (Array.isArray(s.x.photos) ? s.x.photos : []).filter(Boolean), main = s.image ? [s.image].concat(pics) : pics;
      var spec = [['Серія', line(s)], ['Метал', s.x.metal], ['Емаль', s.x.enamel], ['Покриття', s.x.finish], ['Розмір', s.x.size], ['Кріплення', s.x.pin], ['Рік', s.x.year], ['Тираж', s.run ? s.run + ' шт., кожен зі своїм номером' : ''], ['Партії', s.part < s.run && !s.set ? '№ 1–' + s.part + ', потім № ' + (s.part + 1) + '\u2060–\u2060' + s.run : '']].filter(function (r) { return r[1]; });
      root.innerHTML = '<div class="wrap prod prod--item"><div class="prod__col"><div class="prod__pic"><div class="prod__main">' + Z.pic(s.image, s.title) + '</div>' +
        (main.length > 1 ? '<div class="thumbs">' + main.map(function (u, i) { return '<button type="button" data-u="' + esc(u) + '" aria-label="Фото ' + (i + 1) + '"><img src="' + esc(u) + '" alt=""></button>'; }).join('') + '</div>' : '') + '</div>' +
        '<div class="prod__about"><div class="prod__text">' + Z.paras(s.text) + '</div><dl class="spec">' + spec.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl></div></div>' +
        '<div class="prod__col"><div class="prod__info"><p class="crumbs"><a href="index.html#katalog">' + esc(s.x.theme || 'Усі випуски') + '</a></p><h1>' + esc(s.title) + '</h1><div id="buy" class="buy"></div><div id="pick"></div></div>' +
        '<section class="bids" id="auc" aria-labelledby="auch"><h2 id="auch">Номери з аукціону</h2><div class="bids__p">' + Z.paras(T('lots_text')) + '</div><div id="lots"></div></section></div></div>' +
        '<section class="wrap sec" id="numbers"><div class="sec__h"><h2>' + esc(T('numbers_title')) + '</h2><div>' + Z.paras(T('numbers_text')) + '</div></div><div id="wall"></div></section>';
      $$('.thumbs button', root).forEach(function (b) { b.addEventListener('click', function () { $('.prod__main').innerHTML = Z.pic(b.dataset.u, s.title); }); });
      if (s.run > 0 && s.run <= 3000 && !s.set) { wireWall($('#wall')); loadSold(s).then(function () { $('#wall').innerHTML = wallBox(findSeries(s.id)); }); } else $('#numbers').remove();
      $('#buy').addEventListener('click', function (e) { var b = e.target.closest('[data-do="buy"]'); if (b) buy(self.id, b);
        if (e.target.closest('[data-do="leave"]')) Z.ask('Вийти з черги?', 'Місце не збережеться: якщо передумаєте, станете в кінець.', 'Так, вийти').then(function (y) { if (y) Z.my('zn_leave', { p_series: self.id }).then(function (r) { if (!r.ok) Z.say(Z.message(r), true); Z.refresh(); }); });
      });
      var pick = $('#pick');
      pick.addEventListener('click', function (e) {
        var x = findSeries(self.id);
        if (e.target.closest('[data-do="pick"]')) {
          pick.innerHTML = '<form class="pickf" novalidate><label class="fld">Ваш номер, від 1 до ' + x.open + '<input name="n" inputmode="numeric" autocomplete="off" placeholder="' + Z.pad(x.run > 24 ? 24 : 1, x.run) + '"></label>' +
            '<div class="pickf__b"><button class="btn" type="submit">Купити за ' + money(x.price + Z.state.pick) + '</button><button class="btn btn--line" type="button" data-do="unpick">Скасувати</button></div>' +
            '<p class="buy__n">Дата народження, номер групи, рік випуску. Музейні й аукціонні номери, сотні та вже продані не обираються: сайт скаже одразу.</p></form>';
          $('input', pick).focus();
        }
        if (e.target.closest('[data-do="unpick"]')) { pick.dataset.html = ''; self.live(); }
      });
      pick.addEventListener('submit', function (e) {
        e.preventDefault(); var x = findSeries(self.id), v = Number(($('input', pick).value || '').replace(/\D/g, ''));
        if (!(v >= 1 && v <= x.open)) { Z.say(v > x.open && v <= x.run ? 'Цей номер буде в другій партії. Зараз доступні від 1 до ' + x.open + '.' : 'Вкажіть номер від 1 до ' + x.open + '.', true); return; }
        buy(self.id, $('button[type=submit]', pick), v);
      });
      // клік по золотій клітинці мапи відкриває цей номер тут же, без перезавантаження
      $('#numbers') && $('#numbers').addEventListener('click', function (e) { var a = e.target.closest('.n--lot'); if (a) { e.preventDefault(); bidding.open(Number(new URL(a.href).searchParams.get('lot')), true); } });
      bidding.mount($('#lots'), s);
      var want = Number(Z.q('lot')); if (want) setTimeout(function () { bidding.open(want, true); }, 0); // посилання з аукціону чи кабінету
    },
    live: function () {
      var s = this.id && findSeries(this.id); if (!s) return;
      var me = Z.state.me, btn, note = [], own = s.keep, k = own && !own.later ? own : null, kn = k && Z.pad(k.num, s.run); // own.later: його номер у другій партії
      if (s.set) { // повний набір: лише торги, без «Купити»
        var part = Z.seriesAll().filter(function (x) { return !x.set && s.x.theme && x.x.theme === s.x.theme; });
        put('#buy', '<p class="price"><span class="price__no">Лише на аукціоні</span></p><p class="buy__n">Повний набір: усі значки серії «' + esc(s.x.theme || '') + '» з однаковим номером, у дерев\'яному футлярі. Номери набору торгуються нижче.</p>' +
          (part.length ? '<ul class="set-list">' + part.map(function (x) { return '<li><a href="' + Z.serUrl(x) + '">' + esc(x.title) + '</a></li>'; }).join('') + '</ul>' : ''));
        put('#pick', ''); bidding.live(); return;
      }
      var wait = s.state === 'queue', lineUp = (s.waiting ? 'У черзі ' + people(s.waiting) + '.' : 'Черги ще немає, ви будете першими.') + ' Якщо хтось не оплатить вчасно, значок перейде наступному.';
      if (s.mine && s.hold) { btn = '<p class="count">Значок відкладено для вас. На оплату лишилось ' + Z.until(s.hold) + '</p><a class="btn btn--big" href="zamovlennia.html?ref=' + s.mine + '">Перейти до оплати</a>'; note.push('Не оплатите вчасно, значок перейде наступному в черзі.'); }
      else if (s.mine) { btn = '<a class="btn btn--big" href="zamovlennia.html?ref=' + s.mine + '">Ви вже придбали цей значок</a>'; note.push('Торгуватися за номери можна й далі.'); }
      else if (s.queue && s.state !== 'closed') {
        btn = '<div class="queue"><p class="queue__n"><b>' + (s.queue.ahead + 1) + '</b><span>ваше місце в черзі</span></p><p>' + ahead(s.queue.ahead) + (s.queue.unpaid ? '' : ' Чекаємо, чи викуплять закріплені постійні номери.') + '</p>' +
          '<p>Щойно хтось не оплатить вчасно, значок перейде наступному. Коли підійде ваша черга, він відкладеться для вас.</p>' + (s.queue.unpaid && s.queue.ahead >= s.queue.unpaid ? '<p>Перед вами більше людей, ніж неоплачених значків, тож шанс невеликий.</p>' : '') + '<button type="button" class="link" data-do="leave">Вийти з черги</button></div>';
        note.push('Сторінку можна закрити, місце збережеться. Заглядайте в <a href="kabinet.html">кабінет</a>.');
      }
      else if (s.state === 'closed' || s.state === 'sold') btn = '<button class="btn btn--big" disabled>' + stock(s) + '</button>';
      else if (s.state === 'next') {
        btn = s.part2 ? '<p class="count">До другої партії ' + Z.until(s.part2) + '</p><button class="btn btn--big" disabled>Старт ' + Z.when(s.part2) + '</button>' : '<button class="btn btn--big" disabled>Першу партію розкуплено</button>';
        note.push(s.part2 ? 'У другій партії № ' + (s.part + 1) + '–' + s.run + '.' : second(s)); if (!me) note.push('<a href="kabinet.html?reg=1">Зареєструйтесь заздалегідь</a>: це робиться один раз.');
      }
      else if (s.state === 'plan') { btn = '<button class="btn btn--big" disabled>Дату старту оголосимо</button>'; if (!me) note.push('<a href="kabinet.html?reg=1">Зареєструйтесь заздалегідь</a>, щоб у день старту лишалось тільки натиснути «Купити».'); }
      else if (s.state === 'soon') { btn = '<p class="count">До старту ' + Z.until(s.starts) + '</p><button class="btn btn--big" disabled>Старт ' + Z.when(s.starts) + '</button>'; note.push(me ? (me.verified || !Z.state.verify ? 'Ваш профіль готовий, чекаємо старту.' : 'Встигніть <a href="kabinet.html#profil">підтвердити особу</a> до старту.') : '<a href="kabinet.html?reg=1">Зареєструйтесь заздалегідь</a>: це робиться один раз.'); }
      else if (!me) { btn = '<button class="btn btn--big" data-do="buy">Увійти, щоб ' + (wait ? 'стати в чергу' : 'купити') + '</button>'; note.push(wait ? lineUp : 'Один такий значок в одні руки. Номер випаде випадково.'); }
      else if (Z.state.verify && !me.verified) { btn = '<a class="btn btn--big" href="kabinet.html#profil">Підтвердити особу</a>'; note.push('Купити можуть лише підтверджені покупці. Це робиться один раз.'); }
      else { btn = '<button class="btn btn--big" data-do="buy">' + (k ? 'Купити свій № ' + kn : wait ? 'Стати в чергу' : 'Купити') + '</button>'; note.push(!k && wait ? lineUp : k ? 'Цей номер закріплений за вами з першого значка серії.' : 'Один такий значок в одні руки. Номер випаде випадково.'); }
      if (own && own.later && !s.mine && s.state !== 'closed') note.unshift('Ваш постійний № ' + Z.no(own.num, s.run) + ' буде в другій партії' + (own.until ? ' і чекатиме на вас до ' + Z.when(own.until) : '') + '.' + (s.state === 'next' ? '' : ' Якщо купите зараз, номер випаде випадковий.'));
      else if (s.more && s.state !== 'next' && s.state !== 'closed' && !s.mine) note.push(second(s));
      if (k && !s.mine && s.state !== 'closed' && s.state !== 'sold') note.unshift('Ваш постійний № ' + Z.no(k.num, s.run) + ' чекає на вас до ' + Z.when(k.until) + '.');
      if (s.pre && !s.mine && s.state !== 'closed') note.push('Передзамовлення: відправимо ' + esc(s.pre) + '.');
      put('#buy', '<p class="price">' + (s.price ? money(s.price) : '<span class="price__no">Ціну оголосимо</span>') + '</p>' + (s.state === 'open' || s.state === 'sold' || wait ? '<p class="left"><span class="bar"><i style="width:' + (s.total ? Math.round((s.total - s.left) / s.total * 100) : 0) + '%"></i></span>' + stock(s) + '</p>' : '') + btn + note.map(function (n) { return '<p class="buy__n">' + n + '</p>'; }).join(''));
      // свій номер за доплату: форма живе в #pick, тож оновлення залишку її не стирає
      var canPick = Z.state.pick > 0 && s.state === 'open' && !s.mine && me && (me.verified || !Z.state.verify);
      put('#pick', canPick ? '<button type="button" class="pick-l" data-do="pick">Обрати свій номер за +' + money(Z.state.pick) + '</button>' : '');
      bidding.live();
    }
  };

  /* Торги рядками: номер, стартова, найвища, час і «Поставити». Розкривається один номер:
     він оновлюється раз на 2 секунди (в останні хвилини щосекунди), решта — разом зі сторінкою */
  var bidding = {
    mount: function (box, s) { this.box = box; this.s = s; this.key = ''; this.id = 0; this.h = null; this.was = {}; var self = this;
      box.addEventListener('click', function (e) {
        var go = e.target.closest('[data-open]'), add = e.target.closest('[data-add]');
        if (go) self.id === Number(go.dataset.open) ? self.close() : self.open(Number(go.dataset.open));
        if (add) { $('#amount').value = add.dataset.add; self.label(); }
      });
      box.addEventListener('input', function () { self.label(); });
      box.addEventListener('submit', function (e) { e.preventDefault(); self.bid(); });
    },
    all: function () { return Z.lotsOf(this.s.id).sort(function (a, b) { return a.num - b.num; }); },
    lot: function () { var id = this.id; return this.all().find(function (l) { return l.id === id; }); },
    need: function (l) { return l.price ? l.price + l.step : l.start; },
    live: function () {
      var self = this, lots = this.all(), key = lots.map(function (l) { return l.id; }).join();
      $('#auc').hidden = !lots.length;
      if (key !== this.key) { // номери додали або зняли — малюємо каркас заново
        this.key = key;
        this.box.innerHTML = lots.map(function (l) { return '<article class="br" id="lot-' + l.id + '">' + Z.tag(l.num, self.s.run) + '<p class="br__c br__start"></p><p class="br__c br__top"></p><p class="br__c br__time"></p><div class="br__go"></div><div class="br__in" hidden></div></article>'; }).join('');
      }
      lots.forEach(function (l) {
        var r = $('#lot-' + l.id), live = Z.isOpen(l), soon = live && new Date(l.starts_at) > Z.now(), on = self.id === l.id;
        r.classList.toggle('br--over', !live); r.classList.toggle('br--lead', live && l.lead); r.classList.toggle('br--on', on);
        put($('.br__start', r), '<small>Стартова</small><b>' + money(l.start) + '</b>');
        put($('.br__top', r), '<small>' + (l.bids ? 'Найвища, ' + Z.plural(l.bids, 'ставка', 'ставки', 'ставок') : 'Найвища') + '</small><b>' + (l.price ? money(l.price) : 'ставок немає') + '</b>');
        put($('.br__time', r), soon ? '<small>Старт</small><b>' + Z.when(l.starts_at) + '</b>' : live ? '<small>До кінця</small><b>' + Z.until(l.ends_at) + '</b>' : '<small>Торги завершено</small><b>' + ({ won: 'чекаємо оплату', sold: 'продано', unsold: 'не продано' }[l.status] || 'підбиваємо підсумок') + '</b>');
        put($('.br__go', r), soon || (!live && !l.bids) ? '' : '<button type="button" class="btn ' + (!live || on || l.lead ? 'btn--line' : 'btn--brass') + '" data-open="' + l.id + '" aria-expanded="' + on + '">' + (on ? 'Згорнути' : !live ? (l.lead && l.status !== 'unsold' ? 'Ви виграли' : 'Ставки') : l.lead ? 'Ваша найвища' : l.joined ? 'Перебити' : 'Поставити') + '</button>');
        // перебили ставку на будь-який із моїх номерів, навіть не розкритий
        if (self.was[l.id] && live && !l.lead) Z.say('№ ' + Z.no(l.num, self.s.run) + ': вашу ставку перебили, зараз ' + money(l.price) + '.', true);
        self.was[l.id] = live && l.lead;
      });
      this.panel();
    },
    open: function (id, show) {
      if (!this.all().some(function (l) { return l.id === id; })) return;
      this.close(true); this.id = id; this.h = null; this.live(); this.poll(id);
      if (show) $('#lot-' + id).scrollIntoView({ behavior: 'instant', block: 'center' });
    },
    close: function (quiet) {
      if (this.id) { var p = $('#lot-' + this.id + ' .br__in'); if (p) { p.hidden = true; p.innerHTML = ''; delete p.dataset.key; } }
      this.id = 0; if (!quiet) this.live();
    },
    take: function (r) { // свіжі дані розкритого номера — одразу в загальний стан, щоб оновився й рядок
      Z.skew = new Date(r.now).getTime() - Date.now(); this.h = r.history;
      var l = this.lot(); if (!l) return;
      if (l.ends_at !== r.lot.ends_at && l.bids !== r.lot.bids) Z.say('Торги за № ' + Z.no(l.num, this.s.run) + ' продовжено.');
      Object.assign(l, r.lot, { joined: l.joined || r.history.some(function (b) { return b.me; }) }); this.live(); Z.tick();
    },
    poll: function (id) {
      var self = this; if (this.id !== id) return;
      Z.my('zn_lot', { p_lot: id }).then(function (r) {
        if (self.id !== id) return; if (r.ok) self.take(r);
        var l = self.lot(), ms = l ? new Date(l.ends_at) - Z.now() : 0;
        setTimeout(function () { self.poll(id); }, document.hidden ? 8000 : !l || l.status !== 'open' ? 20000 : ms < 180000 ? 1000 : 2000);
      });
    },
    panel: function () {
      var l = this.lot(); if (!l) return;
      var p = $('#lot-' + l.id + ' .br__in'), me = Z.state.me, open = Z.isOpen(l), need = this.need(l), html;
      if (!p.dataset.key) { p.hidden = false; p.innerHTML = '<div class="br__f"></div><p class="buy__n br__n"></p><div class="br__h"></div>'; }
      if (!open) html = l.lead && l.status !== 'unsold' ? '<a class="btn btn--brass btn--big" href="kabinet.html">' + (l.status === 'sold' ? 'Номер ваш' : 'Ви виграли. Перейти до оплати') + '</a>' : '';
      else if (!me) html = '<a class="btn btn--brass btn--big" href="kabinet.html?back=' + encodeURIComponent(Z.lotUrl(l)) + '">Увійти, щоб зробити ставку</a>';
      else if (Z.state.verify && !me.verified) html = '<a class="btn btn--brass btn--big" href="kabinet.html#profil">Підтвердити особу, щоб торгуватися</a>';
      else if (me.blocked || me.auction_blocked) html = '<p class="warn">Вам закрито участь в аукціонах, бо виграний лот не було оплачено. Якщо це помилка, напишіть нам.</p>';
      else if (l.lead) html = '<p class="ok">' + icon('check') + 'Ваша ставка найвища</p>';
      else html = '<form class="bid" novalidate><label for="amount">Ваша ставка, ₴</label><div class="bid__row"><input id="amount" inputmode="numeric" autocomplete="off" value="' + need + '"><button class="btn btn--brass" type="submit"></button></div><div class="bid__q">' +
        [need, need + l.step, need + l.step * 4].map(function (n) { return '<button type="button" data-add="' + n + '">' + money(n) + '</button>'; }).join('') + '</div></form>';
      // поки людина вписує суму, поле не чіпаємо; піднімаємо лише, якщо її вже перебили
      var f = $('#amount'), typed = f ? Z.num(f.value) : 0, focus = f && document.activeElement === f, key = 'k' + html;
      if (p.dataset.key !== key) { p.dataset.key = key; $('.br__f', p).innerHTML = html; if ((f = $('#amount'))) { if (typed > need) f.value = typed; if (focus) f.focus(); } }
      this.label();
      put($('.br__n', p), open ? 'Крок ' + money(l.step) + '.' + (Z.state.snipe ? ' Ставка в останні ' + Z.plural(Z.state.snipe, 'хвилину', 'хвилини', 'хвилин') + ' продовжує торги на ' + Z.plural(Z.state.extend, 'хвилину', 'хвилини', 'хвилин') + '.' : '') : '');
      put($('.br__h', p), !this.h ? '' : this.h.length ? '<table class="hist">' + this.h.map(function (b) { return '<tr' + (b.me ? ' class="me"' : '') + '><td>' + (b.me ? 'Ви' : 'Учасник ' + b.who) + '</td><td>' + money(b.amount) + '</td><td>' + Z.when(b.at) + '</td></tr>'; }).join('') + '</table>' : '<p class="mute">Ставок ще немає, будьте першим.</p>');
    },
    label: function () { var i = $('#amount'); if (i) $('.bid .btn').textContent = Z.num(i.value) ? 'Поставити ' + money(Z.num(i.value)) : 'Поставити'; },
    bid: function () {
      var self = this, l = this.lot(), n = Z.num($('#amount').value), need = this.need(l);
      if (!n || n % 1) return Z.say('Впишіть суму цілим числом.', true);
      if (n < need) return Z.say('Найменша ставка зараз: ' + money(need) + '.', true);
      var big = n > need * 5 ? ' Це значно більше за найменшу ставку (' + money(need) + '), перевірте суму.' : '';
      Z.ask('Поставити ' + money(n) + ' на № ' + Z.no(l.num, this.s.run) + '?', 'Скасувати ставку не можна. Якщо вона переможе, номер треба оплатити протягом доби.' + big, 'Так, поставити').then(function (yes) {
        if (!yes) return;
        Z.my('zn_bid', { p_lot: l.id, p_amount: n }).then(function (r) {
          if (r.ok) Z.say(r.extended ? 'Ставку прийнято, торги продовжено.' : 'Ставку прийнято. Вона зараз найвища.'); else Z.say(Z.message(r), true);
          Z.my('zn_lot', { p_lot: l.id }).then(function (x) { if (x.ok && self.id === l.id) self.take(x); });
        });
      });
    }
  };

  /* ---------- аукціон ---------- */
  P.aukcion = {
    every: 4000,
    title: function () { return T('auction_title'); },
    draw: function (root) {
      var self = this; this.f = { series: '', sort: 'end', mine: false };
      root.innerHTML = head('auction_title', 'auction_text') + '<div class="auc"><div class="wrap sec"><div class="filters" id="filters"></div><div class="lots" id="lots"></div><div id="past"></div></div></div>';
      var ser = Z.seriesAll().filter(function (s) { return s.lots; });
      $('#filters').innerHTML = (ser.length > 1 ? '<label>Значок<select data-k="series"><option value="">Усі</option>' + ser.map(function (s) { return '<option value="' + s.id + '">' + esc(s.title) + '</option>'; }).join('') + '</select></label>' : '') +
        '<label>Спершу<select data-k="sort"><option value="end">ті, що скоро завершаться</option><option value="low">дешевші</option><option value="high">дорожчі</option><option value="num">за номером</option></select></label>' +
        (Z.state.me ? '<label class="tick"><input type="checkbox" data-k="mine">Лише мої ставки</label>' : '');
      $('#filters').addEventListener('change', function (e) { self.f[e.target.dataset.k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; self.live(); });
    },
    live: function () {
      var f = this.f, p = function (l) { return l.price || l.start; };
      var by = { end: function (a, b) { return new Date(a.ends_at) - new Date(b.ends_at); }, low: function (a, b) { return p(a) - p(b); }, high: function (a, b) { return p(b) - p(a); }, num: function (a, b) { return a.num - b.num; } }[f.sort];
      var a = Z.lotsOf().filter(function (l) { return (!f.series || l.series === Number(f.series)) && (!f.mine || l.joined); }), many = Z.seriesAll().filter(function (s) { return s.lots; }).length > 1;
      var card = function (l) { var s = findSeries(l.series); return Z.lotCard(l, s.run, many ? s.title : ''); };
      var live = a.filter(Z.isOpen).sort(by), past = a.filter(function (l) { return !Z.isOpen(l); }).reverse();
      put('#lots', live.map(card).join('') || '<p class="empty">' + esc(f.mine ? 'Ви ще не робили ставок.' : T('auction_empty')) + '</p>');
      put('#past', past.length ? '<h2 class="past">Завершені</h2><div class="lots">' + past.slice(0, 48).map(card).join('') + '</div>' : '');
    }
  };

  /* ---------- вироби на замовлення ---------- */
  P.vyroby = { title: function () { return T('services_title'); }, draw: function (root) { root.innerHTML = head('services_title', 'services_text') + '<div class="wrap">' + services() + '</div>'; } };

  P.vyrib = {
    title: function () { return (this.get() || {}).title || 'Виріб'; },
    get: function () { return Z.list('services').find(function (i) { return i.id === Number(Z.q('id')); }); },
    draw: function (root) {
      var s = this.s = this.get(), self = this;
      if (!s) { root.innerHTML = '<div class="wrap empty"><h1>Такого виробу немає</h1><a class="btn" href="vyroby.html">Усі вироби</a></div>'; return; }
      var code = s.extra.catkey, calc = Z.on(s.extra.calc), me = Z.state.me || {}, pics = (Array.isArray(s.extra.photos) ? s.extra.photos : []).filter(Boolean);
      this.all = Z.list('svc_opts').filter(function (o) { return o.extra.svc === code; }); this.tiers = Z.list('svc_tiers').filter(function (o) { return o.extra.svc === code; });
      var groups = []; this.all.forEach(function (o) { if (groups.indexOf(o.extra.group) < 0) groups.push(o.extra.group); });
      var inp = function (k, name, v, hint) { return '<label class="fld">' + name + '<input name="' + k + '" inputmode="decimal" autocomplete="off" value="' + esc(v) + '">' + (hint ? '<small>' + hint + '</small>' : '') + '</label>'; };
      var small = code === 'badge' ? ['30', '30'] : ['100', '60'];
      root.innerHTML = '<div class="wrap serv"><div class="serv__main"><p class="crumbs"><a href="vyroby.html">Вироби на замовлення</a></p><h1>' + esc(s.title) + '</h1>' + Z.paras(s.text) +
        (s.image ? '<img class="serv__img" src="' + esc(s.image) + '" alt="">' : '') + (pics.length ? '<div class="serv__pics">' + pics.map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="Приклад виробу" loading="lazy"></a>'; }).join('') + '</div>' : '') +
        (calc ? '<form class="calc" id="calc" novalidate><div class="calc__row">' +
          (Z.on(s.extra.size) ? inp('w', 'Ширина, мм', small[0]) + inp('h', 'Висота, мм', small[1]) : '') + (Z.on(s.extra.pages) ? inp('pages', 'Сторінок', '24') : '') + (Z.on(s.extra.meters) ? inp('meters', 'Довжина різу на штуку, м', '0,5', 'Периметр усіх ліній разом') : '') +
          inp('qty', 'Кількість, шт', s.extra.def_qty || s.extra.min_qty || '1', Number(s.extra.min_qty) > 1 ? 'Від ' + esc(s.extra.min_qty) : '') + '</div>' +
          groups.map(function (g, gi) {
            return '<fieldset><legend>' + esc(g) + '</legend><div class="opts">' + self.all.filter(function (o) { return o.extra.group === g; }).map(function (o, i) { return '<label class="opt"><input type="radio" name="g' + gi + '" value="' + o.id + '"' + (i ? '' : ' checked') + '><span>' + esc(o.title) + '</span></label>'; }).join('') + '</div></fieldset>';
          }).join('') + '</form>' : '') + '</div>' +
        (calc ? '<a class="calc-bar" href="#req"><b></b><span class="btn">До заявки</span></a>' : '') + '<aside class="serv__side"><div id="sum" aria-live="polite"></div>' +
        '<form id="req" class="req" novalidate><h2>' + (calc ? 'Замовити' : 'Опишіть, що потрібно') + '</h2>' +
          '<label class="fld">Імʼя<input name="name" autocomplete="name" value="' + esc([me.last, me.first].filter(Boolean).join(' ')) + '"></label>' +
          '<label class="fld">Телефон<input name="phone" type="tel" autocomplete="tel" placeholder="067 123 45 67" value="' + esc(me.phone ? '+' + me.phone : '') + '"></label>' +
          '<label class="fld">Пошта<input name="email" type="email" autocomplete="email" value="' + esc(me.email || '') + '"><small>Необовʼязково</small></label>' +
          '<label class="fld">Організація<input name="org" autocomplete="organization"><small>Якщо потрібен рахунок на університет або компанію</small></label>' +
          '<label class="fld">' + (calc ? 'Побажання' : 'Який виріб потрібен') + '<textarea name="note" rows="4"></textarea></label>' +
          '<label class="file">' + icon('clip') + '<span>Додати макет або фото</span><input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.ai,.eps,.cdr,.dxf,.psd,.zip,.docx"></label><ul class="files"></ul>' +
          '<button class="btn btn--big" type="submit">' + (calc ? 'Надіслати заявку' : 'Надіслати') + '</button><p class="buy__n">Надсилаючи, ви погоджуєтесь з <a href="umovy.html#dani">обробкою персональних даних</a>.</p></form></aside></div>';
      this.files = [];
      if (calc) { $('#calc').addEventListener('input', function () { self.sum(); }); $('#calc').addEventListener('submit', function (e) { e.preventDefault(); }); this.sum(); }
      $('.file input').addEventListener('change', function () {
        Array.prototype.forEach.call(this.files, function (f) {
          if (f.size > 25 * 1048576) return Z.say('«' + f.name + '» більший за 25 МБ. Надішліть його посиланням у побажаннях.', true);
          if (self.files.length >= 8) return Z.say('Можна додати до 8 файлів.', true);
          self.files.push(f);
        });
        this.value = ''; self.list();
      });
      $('.files').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { self.files.splice(Number(b.dataset.i), 1); self.list(); } });
      $('#req').addEventListener('submit', function (e) { e.preventDefault(); self.send(this); });
    },
    list: function () { $('.files').innerHTML = this.files.map(function (f, i) { return '<li>' + esc(f.name) + '<button type="button" data-i="' + i + '" aria-label="Прибрати файл">' + icon('x') + '</button></li>'; }).join(''); },
    input: function () {
      var f = $('#calc'), v = { opts: [] }; if (!f) return v;
      $$('.calc__row input', f).forEach(function (i) { v[i.name] = i.value; });
      $$('input[type=radio]:checked', f).forEach(function (i) { v.opts.push(Number(i.value)); });
      return v;
    },
    sum: function () {
      var v = this.input(), picked = this.all.filter(function (o) { return v.opts.indexOf(o.id) >= 0; }), r = window.CALC.quote(this.s, picked, this.all, this.tiers, v), rows = '', bar = $('.calc-bar b');
      bar.textContent = r.error ? '' : r.total === null ? 'Порахуємо вручну' : money(r.total);
      if (r.error) { $('#sum').innerHTML = '<p class="sum__no">' + esc(Z.message(r)) + '</p>'; return; }
      if (r.total === null) { $('#sum').innerHTML = '<p class="price">Порахуємо вручну</p><p class="left">Для цього варіанта ціну назве менеджер. Надішліть заявку.</p>'; return; }
      var per = r.unit * (1 - r.disc / 100);
      if (!r.floor) {
        rows += '<div><dt>' + Z.plural(r.qty, 'штука', 'штуки', 'штук') + ' по ' + Z.price2(Math.round(r.unit * 100) / 100) + '</dt><dd>' + money(r.unit * r.qty) + '</dd></div>';
        if (r.disc) rows += '<div><dt>Знижка за тираж ' + r.disc + '%</dt><dd>−' + money(r.unit * r.qty * r.disc / 100) + '</dd></div>';
        if (r.once) rows += '<div><dt>Форма й підготовка, один раз</dt><dd>' + money(r.once) + '</dd></div>';
      } else rows = '<div><dt>Найменша сума замовлення</dt><dd>' + money(r.floor) + '</dd></div>';
      var next = this.tiers.map(function (t) { return { from: window.CALC.num(t.extra.from), p: window.CALC.num(t.price) }; }).filter(function (t) { return t.from > r.qty && t.p > r.disc; }).sort(function (a, b) { return a.from - b.from; })[0];
      $('#sum').innerHTML = '<p class="price">' + money(r.total) + '</p><p class="left">' + (r.floor ? '' : Z.price2(Math.round((per + r.once / r.qty) * 100) / 100) + ' за готовий виріб') + '</p><dl class="sum">' + rows + '</dl>' +
        (next ? '<p class="buy__n">Від ' + next.from + ' штук знижка ' + next.p + '%.</p>' : '') + '<p class="buy__n">' + esc(T('calc_note')) + '</p>';
    },
    send: function (form) {
      var self = this, c = {}; $$('input[name], textarea', form).forEach(function (i) { c[i.name] = i.value; });
      if (!Z.on(this.s.extra.calc) && c.note.trim().length < 5 && !this.files.length) return Z.say('Напишіть кілька слів про виріб.', true);
      var b = $('button[type=submit]', form); b.disabled = true; b.textContent = 'Надсилаємо…';
      Z.my('zn_request', { p_service: this.s.id, p_input: this.input(), p_contact: c }).then(function (r) {
        if (!r.ok) { b.disabled = false; b.textContent = 'Надіслати заявку'; return Z.say(Z.message(r), true); }
        var lost = [];
        return self.files.reduce(function (p, f, i) {
          return p.then(function () {
            // назва лише латиницею: сховище не приймає кирилиці
            var ext = (/\.[a-z0-9]{1,5}$/i.exec(f.name) || [''])[0].toLowerCase(), name = (i + 1) + '-' + (f.name.replace(/\.[^.]*$/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40) || 'maket') + ext;
            return fetch(Z.BASE + '/storage/v1/object/zn-files/' + r.upload + '/' + name, { method: 'POST', headers: { apikey: Z.KEY, authorization: 'Bearer ' + Z.KEY, 'content-type': f.type || 'application/octet-stream' }, body: f })
              .then(function (x) { if (!x.ok) lost.push(f.name); }, function () { lost.push(f.name); });
          });
        }, Promise.resolve()).then(function () {
          if ($('.calc-bar')) $('.calc-bar').remove();
          $('.serv__side').innerHTML = '<div class="done"><h2>Заявку ' + r.ref + ' надіслано</h2>' + (r.total ? '<p class="price">' + money(r.total) + '</p>' : '') + '<p>Менеджер подзвонить вам, щоб уточнити деталі.</p>' +
            (lost.length ? '<p class="warn">Не завантажились файли: ' + esc(lost.join(', ')) + '. Надішліть їх менеджеру окремо.</p>' : '') + '<a class="btn btn--line" href="vyroby.html">Інші вироби</a></div>';
          $('.serv__side').scrollIntoView({ block: 'center' });
        });
      });
    }
  };

  /* ---------- кабінет ---------- */
  var OST = { wait: 'Чекає оплати', paid: 'Оплачено, готуємо до відправки', sent: 'Відправлено', done: 'Отримано', cancelled: 'Скасовано' };
  var WHY = { buyer: 'Скасовано вами', expired: 'Скасовано: не оплачено вчасно', owner: 'Скасовано магазином' };
  var RST = { new: 'Нова', work: 'У роботі', done: 'Виконано', cancelled: 'Скасовано' };
  var KEY = '<p>Підтвердьте її своїм КЕП. Це безкоштовно й робиться один раз.</p><form id="kkey" class="kkey" novalidate>' +
    '<div class="fld">Файл ключа<label class="kkey__f"><input type="file" id="kkey-file" multiple><span class="btn btn--line">Обрати файл</span><b id="kkey-name">Key-6.dat, .jks, .pfx, .p12, .zs2 або .pk8</b></label></div>' +
    '<label class="fld">Пароль до ключа<input type="password" id="kkey-pass" autocomplete="off"></label>' +
    '<button class="btn btn--big" type="submit">Підтвердити особу</button><p class="kep__n" id="kkey-note" role="status"></p>' +
    '<p class="mute">Файл ключа та пароль обробляються лише у вашому браузері й не передаються на наш сервер. Ми отримуємо готовий підпис, а з нього ваші ПІБ і податковий номер. Від номера зберігаємо відбиток і чотири останні цифри.</p></form>';
  var GOV = '<details class="gov"><summary>Підпис у Дії чи SmartID, а не у файлі?</summary><ol class="kep">' +
    '<li><b>Завантажте файл із вашим кодом</b><button class="btn btn--line" type="button" id="kep-take">Завантажити файл</button></li>' +
    '<li><b>Підпишіть його на id.gov.ua</b><p>Це державний сайт. Формат підпису лишіть той, який там запропоновано.</p><a class="btn btn--line" href="https://id.gov.ua/sign" target="_blank" rel="noopener">Відкрити id.gov.ua</a></li>' +
    '<li><b>Додайте підписаний файл сюди</b><label class="btn">Обрати файл<input type="file" id="kep-put" class="kep__f"></label><p class="kep__n" id="kep-note" role="status"></p></li></ol></details>';
  // ПІБ бере сайт із ключа, тож при реєстрації його не питаємо
  var fromKey = function () { return T('kep_on') === '1' && !!Z.state.verify; };

  /* ---------- адреса доставки: однакова форма в профілі й у замовленні ---------- */
  var TO = { branch: 'Відділення', locker: 'Поштомат', door: 'Курʼєр за адресою' };
  var ship = {
    fields: function (sh) {
      var radio = function (n, v, t, def) { return '<label class="opt"><input type="radio" name="' + n + '" value="' + v + '"' + ((sh[n] || def) === v ? ' checked' : '') + '><span>' + t + '</span></label>'; };
      return '<div class="opts">' + radio('by', 'np', 'Нова пошта', 'np') + radio('by', 'up', 'Укрпошта', 'np') + '</div><div class="opts">' + Object.keys(TO).map(function (k) { return radio('to', k, TO[k], 'branch'); }).join('') + '</div>' +
        '<div class="where"></div><label class="fld">Коментар<input name="comment" value="' + esc(sh.comment) + '"><small>Необовʼязково</small></label>';
    },
    // область, місто й відділення малює js/np.js
    wire: function (f, sh) {
      var where = f.where = Z.where($('.where', f), sh), look = function () {
        var up = $('[name=by][value=up]', f).checked, lock = $('[name=to][value=locker]', f); lock.closest('.opt').hidden = up; if (up && lock.checked) $('[name=to][value=branch]', f).checked = true;
        where.kind(up ? 'up' : 'np', $('[name=to]:checked', f).value);
      };
      look(); f.addEventListener('change', function (e) { if (e.target.name === 'by' || e.target.name === 'to') look(); });
    },
    read: function (f) { return Object.assign({ by: $('[name=by]:checked', f).value, to: $('[name=to]:checked', f).value, comment: f.comment.value }, f.where.read()); },
    text: function (sh) { return '<p class="addr"><b>' + (sh.by === 'up' ? 'Укрпошта' : 'Нова пошта') + ', ' + (TO[sh.to] || '').toLowerCase() + '</b><br>' + esc(sh.city) + ', ' + esc(sh.place) + (sh.comment ? '<br><span class="mute">' + esc(sh.comment) + '</span>' : '') + '</p>'; }
  };

  P.kabinet = {
    title: function () { return Z.state.me ? 'Кабінет' : 'Вхід'; },
    draw: function (root) { this.root = root; Z.state.me ? this.inside() : this.door(Z.q('reg') === '1'); },
    back: function () { var b = Z.q('back'); location.href = /^[a-z]+\.html(\?[\w=&-]*)?$/.test(b) ? b : 'kabinet.html'; }, // лише сторінки цього сайту
    door: function (reg) {
      var self = this;
      this.root.innerHTML = '<div class="wrap door"><div class="door__box"><div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="' + !reg + '">Вхід</button><button type="button" role="tab" aria-selected="' + reg + '">Реєстрація</button></div><form id="door" novalidate>' +
        (reg && !fromKey() ? '<div class="two"><label class="fld">Прізвище<input name="last" autocomplete="family-name"></label><label class="fld">Імʼя<input name="first" autocomplete="given-name"></label></div><label class="fld">По батькові<input name="middle" autocomplete="additional-name"><small>Як у паспорті: на це імʼя піде посилка</small></label>' : '') +
        (reg ? '<label class="fld">Телефон<input name="phone" type="tel" autocomplete="tel" placeholder="067 123 45 67"></label>' : '') +
        '<label class="fld">Електронна пошта<input name="email" type="email" autocomplete="email"></label><label class="fld">Пароль<input name="password" type="password" autocomplete="' + (reg ? 'new-password' : 'current-password') + '">' + (reg ? '<small>Щонайменше 8 знаків</small>' : '') + '</label>' +
        (reg && fromKey() ? '<p class="mute">ПІБ вписувати не треба: воно підставиться з вашого ключа, коли підтвердите особу.</p>' : '') +
        '<button class="btn btn--big" type="submit">' + (reg ? 'Зареєструватися' : 'Увійти') + '</button>' +
        (reg ? '<p class="buy__n">Реєструючись, ви погоджуєтесь з <a href="umovy.html">правилами</a> та <a href="umovy.html#dani">обробкою персональних даних</a>.</p>' : '<p class="buy__n">Забули пароль? Подзвоніть нам' + (T('phone') ? ': <a href="' + Z.tel(T('phone')) + '">' + esc(T('phone')) + '</a>' : '') + ', видамо тимчасовий.</p>') + '</form></div></div>';
      $$('.tabs button', this.root).forEach(function (b, i) { b.addEventListener('click', function () { self.door(i === 1); }); });
      $('#door').addEventListener('submit', function (e) {
        e.preventDefault(); var v = {}, b = $('button[type=submit]', this); $$('input', this).forEach(function (i) { v[i.name] = i.value; }); b.disabled = true;
        (reg ? Z.api('zn_register', { p_slug: 'znachky', p_data: v }) : Z.api('zn_login', { p_slug: 'znachky', p_email: v.email, p_password: v.password })).then(function (r) {
          b.disabled = false; if (!r.ok) return Z.say(Z.message(r), true);
          Z.setToken(r.token); if (!reg) return self.back();
          // перехід на kabinet.html#profil із самого кабінету нічого не міняє, тому малюємо профіль тут же
          var bk = Z.q('back'); history.replaceState(null, '', 'kabinet.html' + (bk ? '?back=' + encodeURIComponent(bk) : '') + '#profil');
          self.just = true; Z.refresh().then(function () { self.inside(); window.scrollTo(0, 0); });
        });
      });
    },
    inside: function () {
      var self = this;
      Z.my('zn_me').then(function (r) {
        if (!r.ok) return self.door(false);
        var me = r.me, queue = r.queue || [], tabs = [['zamovlennia', 'Замовлення', r.orders.length + queue.length], ['stavky', 'Мої ставки', r.bids.length], ['zaiavky', 'Заявки', r.requests.length], ['profil', 'Профіль', 0]];
        var cur = tabs.some(function (t) { return '#' + t[0] === location.hash; }) ? location.hash.slice(1) : 'zamovlennia';
        var fresh = self.fresh, seen = fresh || { last: me.last, first: me.first, middle: me.middle, issuer: me.issuer, code: me.code && '••••••' + me.code }; // повний номер є лише одразу після підпису
        var facts = [['ПІБ', [seen.last, seen.first, seen.middle].filter(Boolean).join(' ')], ['Податковий номер', seen.code], ['Ключ видав', seen.issuer], ['Підтверджено', me.verified_at && Z.day(me.verified_at)]].filter(function (x) { return x[1]; });
        var auto = !me.verified && fromKey(), hi = [me.first, me.last].filter(Boolean).join(' ') || 'Ваш кабінет';
        var ttl = function (id) { var s = findSeries(id); return s ? s.title : ''; }, run = function (id) { var s = findSeries(id); return s ? s.run : 1000; };
        var view = {
          zamovlennia: queue.map(function (x) {
            return '<a class="line" href="' + Z.serUrl({ id: x.series }) + '"><span class="line__n">' + (x.ahead + 1) + '-й</span><span class="line__t"><b>' + esc(x.title) + '</b><small>Черга на значок. ' + ahead(x.ahead) + '</small></span><span class="line__s">Чекаємо, чи звільниться</span><b class="line__p"></b></a>';
          }).join('') + r.orders.map(function (o) {
            return '<a class="line" href="zamovlennia.html?ref=' + o.ref + '"><span class="line__n">' + (o.num ? '№ ' + Z.no(o.num, run(o.series)) : '№ ?') + '</span><span class="line__t"><b>' + esc(o.title) + '</b><small>' + (o.kind === 'lot' ? 'Аукціон, ' : o.how === 'keep' ? 'Постійний номер, ' : o.how === 'pick' ? 'Обраний номер, ' : '') + o.ref + ' від ' + Z.day(o.created_at) + '</small></span><span class="line__s">' + (o.status === 'cancelled' ? WHY[o.reason] || OST.cancelled : OST[o.status]) + (o.status === 'wait' ? '<small>лишилось ' + Z.until(o.pay_until) + '</small>' : '') + '</span><b class="line__p">' + money(o.amount) + '</b></a>';
          }).join('') || (queue.length ? '' : '<p class="empty">Замовлень ще немає. <a href="index.html#katalog">До випусків</a></p>'),
          stavky: r.bids.map(function (b) {
            return '<a class="line" href="' + Z.lotUrl({ id: b.lot, series: b.series }) + '"><span class="line__n line__n--lot">' + Z.no(b.num, run(b.series)) + '</span><span class="line__t"><b>' + esc(ttl(b.series)) + '</b><small>Ваша ставка ' + money(b.my) + '</small></span><span class="line__s">' + (b.status === 'open' ? (b.lead ? 'Ваша найвища' : 'Перебили') + '<small>' + Z.until(b.ends_at) + '</small>' : b.lead && b.status !== 'unsold' ? 'Ви виграли' : 'Завершено') + '</span><b class="line__p">' + money(b.price) + '</b></a>';
          }).join('') || '<p class="empty">Ви ще не торгувалися. <a href="aukcion.html">До аукціону</a></p>',
          zaiavky: r.requests.map(function (q) {
            return '<div class="line"><span class="line__n">' + q.ref + '</span><span class="line__t"><b>' + esc(q.service) + '</b><small>' + (q.qty ? Z.plural(q.qty, 'штука', 'штуки', 'штук') + '. ' : '') + esc((q.choice || []).map(function (c) { return c.v; }).join(', ')) + '</small></span><span class="line__s">' + RST[q.status] + '</span><b class="line__p">' + (q.total ? money(q.total) : 'Рахуємо') + '</b></div>';
          }).join('') || '<p class="empty">Заявок на вироби ще немає. <a href="vyroby.html">Порахувати ціну</a></p>',
          profil: '<div class="prof">' + (self.just && !me.verified ? '<p class="ok">' + icon('check') + 'Профіль створено. Лишився один крок: підтвердити особу.</p>' : '') + '<div class="verif' + (me.verified ? ' verif--ok' : '') + '"><h2>' + (me.verified ? icon('check') + 'Особу підтверджено' : 'Особу ще не підтверджено') + '</h2>' + (me.verified ? '<dl class="spec facts">' + facts.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>' + (fresh ? '<p class="mute">Повний номер видно лише зараз. У нас лишаються відбиток і чотири останні цифри.</p>' : '') +
              '<p>Можна купувати значки й торгуватися. ПІБ змінити не можна: на нього приходить посилка.</p>' + (fresh ? '<a class="btn" href="' + (/^[a-z]+\.html(\?[\w=&-]*)?$/.test(Z.q('back')) ? esc(Z.q('back')) + '">Повернутися до покупки' : 'index.html#katalog">До випусків') + '</a>' : '') : (T('kep_on') === '1' ? KEY + (T('kep_gov') === '1' ? GOV : '') + (T('verify_text') ? '<h3>Немає файлу ключа?</h3>' : '') : '') + Z.paras(T('verify_text'))) + '</div>' +
            (me.blocked ? '<p class="warn">Профіль заблоковано. Напишіть нам, якщо це помилка.</p>' : me.auction_blocked ? '<p class="warn">Участь в аукціонах закрито: виграний лот не було оплачено.</p>' : '') +
            (r.keeps && r.keeps.length ? '<div class="keeps"><h2>Постійні номери</h2><p>Ці номери чекають на вас на старті кожного наступного значка серії.</p><ul>' + r.keeps.map(function (k) { return '<li><span>' + esc(k.theme) + '</span><b>№ ' + Z.no(k.num, k.run) + '</b></li>'; }).join('') + '</ul></div>' : '') +
            '<form id="prof" novalidate><h2>Ваші дані</h2>' + (auto ? '<p class="mute">Прізвище, імʼя та по батькові заповняться самі, коли підтвердите особу ключем. Якщо файлу ключа немає, впишіть їх тут.</p>' : '') + '<div class="two">' + [['last', 'Прізвище'], ['first', 'Імʼя'], ['middle', 'По батькові']].map(function (f) { return '<label class="fld">' + f[1] + '<input name="' + f[0] + '" value="' + esc(me[f[0]]) + '"' + (me.verified ? ' readonly' : '') + '></label>'; }).join('') + '<label class="fld">Телефон<input name="phone" type="tel" value="+' + esc(me.phone) + '"></label></div><p class="mute">Пошта для входу: ' + esc(me.email) + '</p><button class="btn" type="submit">Зберегти</button></form>' +
            '<form id="send" novalidate><h2>Куди відправляти</h2><p class="mute">Ця адреса сама підставиться в кожне нове замовлення. У замовленні її можна змінити.</p>' + ship.fields(me.ship || {}) + '<button class="btn" type="submit">Зберегти адресу</button></form>' +
            '<label class="news"><input type="checkbox" id="news"' + (me.news ? ' checked' : '') + '> Повідомляти листом про нові випуски</label>' +
            '<form id="pass" novalidate><h2>Змінити пароль</h2><div class="two"><label class="fld">Теперішній<input name="password" type="password" autocomplete="current-password"></label><label class="fld">Новий<input name="new_password" type="password" autocomplete="new-password"><small>Щонайменше 8 знаків</small></label></div><button class="btn btn--line" type="submit">Змінити</button></form></div>'
        };
        self.root.innerHTML = '<div class="wrap cabin"><div class="cabin__h"><h1>' + esc(hi) + '</h1><button class="btn btn--line" id="out" type="button">Вийти</button></div>' +
          (me.verified || cur === 'profil' ? '' : '<p class="warn">Особу ще не підтверджено, тому купувати й торгуватися поки не можна. <a href="#profil">Як підтвердити</a></p>') +
          '<div class="tabs" role="tablist">' + tabs.map(function (t) { return '<a role="tab" href="#' + t[0] + '" aria-selected="' + (t[0] === cur) + '">' + t[1] + (t[2] ? ' <span>' + t[2] + '</span>' : '') + '</a>'; }).join('') + '</div><div class="cabin__v">' + view[cur] + '</div></div>';
        Z.tick();
        $('#out').addEventListener('click', function () { Z.api('zn_logout', { p_token: Z.token() }).then(function () { Z.setToken(null); location.href = 'index.html'; }); });
        var save = function (id, okText) {
          var f = $(id); if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var v = {}; $$('input', f).forEach(function (i) { v[i.name] = i.value; }); Z.my('zn_profile', { p_data: v }).then(function (x) { Z.say(x.ok ? okText : x.error === 'login' ? 'Теперішній пароль не збігається.' : Z.message(x), !x.ok); if (x.ok) { Z.refresh(); if (id === '#pass') f.reset(); } }); });
        };
        self.key(); self.kep();
        var send = $('#send'); if (send) {
          ship.wire(send, me.ship || {});
          send.addEventListener('submit', function (e) {
            e.preventDefault(); Z.my('zn_profile', { p_data: { ship: ship.read(send) } }).then(function (x) {
              Z.say(x.ok ? 'Адресу збережено.' + (x.orders ? ' Додали її й до замовлень, де адреси ще не було.' : '') : Z.message(x), !x.ok);
            });
          });
        }
        save('#prof', 'Збережено.'); save('#pass', 'Пароль змінено.');
        var nw = $('#news'); if (nw) nw.addEventListener('change', function () { Z.my('zn_profile', { p_data: { news: nw.checked } }).then(function (x) { Z.say(x.ok ? (nw.checked ? 'Повідомлятимемо про нові випуски.' : 'Більше не повідомлятимемо.') : Z.message(x), !x.ok); }); });
        window.onhashchange = function () { self.inside(); };
      });
    },
    proven: function (person) { var self = this; this.fresh = person || null; Z.say('Особу підтверджено. Тепер можна купувати й торгуватися.'); Z.refresh().then(function () { self.inside(); }); },
    // файл ключа й пароль → підпис у браузері → перевірка
    key: function () {
      var self = this, form = $('#kkey'); if (!form) return;
      var file = $('#kkey-file'), pass = $('#kkey-pass'), note = $('#kkey-note'), go = $('button[type=submit]', form), hint = $('#kkey-name').textContent;
      var tell = function (t, bad) { note.className = 'kep__n' + (bad ? ' kep__n--bad' : ''); note.textContent = t; };
      file.addEventListener('change', function () { $('#kkey-name').textContent = Array.prototype.slice.call(file.files).map(function (f) { return f.name; }).join(', ') || hint; tell(''); });
      form.addEventListener('submit', function (e) {
        e.preventDefault(); if (go.disabled) return;
        if (!file.files.length) return tell('Оберіть файл ключа.', true);
        if (!pass.value) { pass.focus(); return tell('Введіть пароль до ключа.', true); }
        go.disabled = true;
        Z.kepKey(Array.prototype.slice.call(file.files), pass.value, tell).then(function (r) {
          go.disabled = false; if (!r.ok) return tell(Z.message(r), true);
          form.reset(); self.proven(r.person);
        });
      });
    },
    // файл із кодом → підпис на id.gov.ua → назад сюди
    kep: function () {
      var self = this, take = $('#kep-take'), put = $('#kep-put'), note = $('#kep-note'); if (!take) return;
      take.addEventListener('click', function () {
        take.disabled = true;
        Z.my('zn_kep_start').then(function (r) {
          take.disabled = false; if (!r.ok) return Z.say(Z.message(r), true);
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.text], { type: 'text/plain' })); a.download = r.name;
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
          Z.say('Файл завантажено. Код діє до ' + Z.when(r.until) + '.');
        });
      });
      put.addEventListener('change', function () {
        var f = put.files[0]; if (!f) return;
        put.disabled = true; put.parentNode.classList.add('is-busy'); note.className = 'kep__n'; note.textContent = 'Перевіряємо підпис…';
        Z.kep(f).then(function (r) {
          put.disabled = false; put.value = ''; put.parentNode.classList.remove('is-busy');
          if (!r.ok) { note.className = 'kep__n kep__n--bad'; note.textContent = Z.message(r); return; }
          self.proven(r.person);
        });
      });
    }
  };

  /* ---------- перевірка справжності за кодом із QR ---------- */
  var CHK = { owned: ['В колекції', 'Значок продано, він у колекції власника.'], museum: ['Музейний фонд', 'Цей номер зберігається в музейному фонді й не продається.'],
    sale: ['Ще не продано', 'Номер ще в продажу на сайті.'], lot: ['На аукціоні', 'Цей номер продається на аукціоні.'], set: ['Для повного набору', 'Цей номер увійде в повний набір серії.'],
    kept: ['Чекає на власника', 'Номер закріплений за постійним власником.'], none: ['Без статусу', ''] };
  P.perevirka = {
    title: function () { return 'Перевірка справжності'; },
    draw: function (root) {
      var k = Z.q('k').trim();
      root.innerHTML = '<div class="wrap check"><h1>Перевірка справжності</h1><p class="lead">Наведіть камеру телефона на QR-код на блістері чи сертифікаті або впишіть код, надрукований під ним.</p>' +
        '<form id="chk" class="chk-f" novalidate><label class="fld">Код<input name="k" value="' + esc(k) + '" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="7K3M Q9XT 2HPA"></label><button class="btn" type="submit">Перевірити</button></form><div id="res" aria-live="polite"></div></div>';
      $('#chk').addEventListener('submit', function (e) { e.preventDefault(); var v = $('#chk input').value.replace(/[^0-9a-z]/gi, ''); if (v) location.href = 'perevirka.html?k=' + encodeURIComponent(v.toUpperCase()); });
      if (!k) return;
      $('#res').innerHTML = '<p class="mute">Перевіряю…</p>';
      Z.api('zn_check', { p_slug: 'znachky', p_code: k }).then(function (r) {
        if (!r.ok) { $('#res').innerHTML = '<p class="warn">' + (r.error === 'code' ? 'Такого коду в нашому реєстрі немає. Перевірте, чи правильно вписано. Якщо код точно з вашого значка, <a href="pro-nas.html">напишіть нам</a>.' : esc(Z.message(r))) + '</p>'; return; }
        var x = r.extra || {}, st = CHK[r.status] || CHK.none, spec = [['Серія', line({ x: x })], ['Метал', x.metal], ['Емаль', x.enamel], ['Покриття', x.finish], ['Розмір', x.size], ['Рік', x.year]].filter(function (q) { return q[1]; });
        $('#res').innerHTML = '<article class="cert"><div class="cert__pic">' + Z.pic(r.image, r.title) + '</div><div class="cert__b"><p class="ok">' + icon('check') + 'Справжній значок ' + esc(T('brand')) + '</p>' +
          '<h2>' + esc(r.title) + '</h2><p class="cert__no">№ ' + Z.no(r.num, r.run) + '</p><p><span class="badge badge--' + r.status + '">' + st[0] + '</span> ' + st[1] + '</p>' +
          '<dl class="spec">' + spec.map(function (q) { return '<div><dt>' + q[0] + '</dt><dd>' + esc(q[1]) + '</dd></div>'; }).join('') + '</dl><a href="seriia.html?id=' + r.series + '">Сторінка значка</a></div></article>';
      });
    }
  };

  P.zamovlennia = {
    title: function () { return 'Замовлення'; },
    draw: function (root) {
      var self = this; this.root = root; if (!Z.state.me) return Z.login();
      Z.my('zn_me').then(function (r) { var o = r.ok && r.orders.find(function (x) { return x.ref === Z.q('ref'); }); if (!o) { root.innerHTML = '<div class="wrap empty"><h1>Замовлення не знайдено</h1><a class="btn" href="kabinet.html">До кабінету</a></div>'; return; } self.me = r.me; self.paint(o); });
    },
    paint: function (o) {
      var self = this, me = this.me, s = findSeries(o.series) || { x: {}, run: 1000, title: o.title }, sh = o.ship || {}, base = !!(me.ship || {}).city, step = { wait: 0, paid: 1, sent: 2, done: 3 }[o.status], can = o.status === 'wait' || o.status === 'paid';
      var to = '<p class="mute">Отримувач: ' + esc([me.last, me.first, me.middle].filter(Boolean).join(' ')) + ', +' + esc(me.phone) + '</p>';
      this.root.innerHTML = '<div class="wrap prod"><div class="prod__pic"><div class="prod__main">' + Z.pic(s.image, s.title) + '</div>' + Z.tag(o.num, s.run, true) + (o.num ? '' : '<p class="prod__note">Номер відкриється після оплати</p>') + '</div>' +
        '<div class="prod__info"><p class="crumbs"><a href="kabinet.html">Кабінет</a></p><h1>' + (Z.q('new') === '1' && o.status === 'wait' ? 'Значок відкладено для вас' : 'Замовлення ' + o.ref) + '</h1><p>' + esc(o.title) + (o.kind === 'lot' ? ', виграний лот' : '') + '</p>' +
        (o.status === 'cancelled' ? '<p class="warn">' + (WHY[o.reason] || OST.cancelled) + '</p><a class="btn" href="' + Z.serUrl({ id: o.series }) + '">До значка</a>' :
          '<ol class="track">' + ['Оплата', 'Готуємо', 'В дорозі', 'Отримано'].map(function (t, i) { return '<li' + (i < step ? ' class="was"' : i === step ? ' class="is" aria-current="step"' : '') + '>' + t + '</li>'; }).join('') + '</ol>' +
          '<div class="buy"><p class="price">' + money(o.amount) + '</p>' + (o.status === 'wait' ? '<p class="count">На оплату лишилось ' + Z.until(o.pay_until) + '</p><button class="btn btn--big" disabled>Оплатити карткою</button>' + Z.paras(T('pay_text')).replace(/<p>/g, '<p class="buy__n">') : '<p class="ok">' + icon('check') + OST[o.status] + '</p>' + (o.ttn ? '<p>Накладна: <b>' + esc(o.ttn) + '</b></p>' : '')) + '</div>' +
          (can && sh.city ? '<div class="sent" id="sent"><h2>Куди відправити</h2>' + ship.text(sh) + to + '<button class="btn btn--line" type="button" id="move">Змінити</button></div>' : '') +
          (can ? '<form id="ship" novalidate' + (sh.city ? ' hidden' : '') + '><h2>Куди відправити</h2>' + ship.fields(sh.city ? sh : me.ship || {}) + (sh.city ? '' : to) +
            '<label class="news"><input type="checkbox" name="keep"' + (base ? '' : ' checked') + '> ' + (base ? 'Зробити основною адресою в профілі' : 'Запамʼятати для наступних замовлень') + '</label><button class="btn" type="submit">Зберегти адресу</button></form>' : sh.city ? '<div class="sent">' + ship.text(sh) + '</div>' : '') +
          (o.status === 'wait' && o.kind === 'series' ? '<p class="cancel"><button type="button" class="link" id="cancel">Скасувати замовлення</button></p>' : '')) + '</div></div>';
      Z.tick();
      var f = $('#ship');
      if (f) {
        ship.wire(f, sh.city ? sh : me.ship || {});
        if ($('#move')) $('#move').addEventListener('click', function () { $('#sent').hidden = true; f.hidden = false; f.where.focus(); });
        f.addEventListener('submit', function (e) {
          e.preventDefault(); var v = ship.read(f); v.keep = f.keep.checked;
          Z.my('zn_order', { p_ref: o.ref, p_action: 'ship', p_data: v }).then(function (r) { Z.say(r.ok ? 'Адресу збережено.' : Z.message(r), !r.ok); if (r.ok) self.draw(self.root); });
        });
      }
      if ($('#cancel')) $('#cancel').addEventListener('click', function () {
        Z.ask('Скасувати замовлення?', 'Значок перейде наступному в черзі або повернеться в продаж. Якщо купуватимете знову, номер випаде інший.', 'Так, скасувати').then(function (y) { if (y) Z.my('zn_order', { p_ref: o.ref, p_action: 'cancel', p_data: {} }).then(function (r) { if (!r.ok) Z.say(Z.message(r), true); self.draw(self.root); }); });
      });
    }
  };

  /* ---------- умови й контакти ---------- */
  P.umovy = {
    title: function () { return 'Умови'; },
    draw: function (root) {
      var a = [['prodazh', 'Продаж значків', 'rules_sale'], ['aukcion', 'Аукціон', 'rules_auction'], ['dostavka', 'Доставка й оплата', 'rules_delivery'], ['dani', 'Персональні дані', 'rules_data']].filter(function (x) { return T(x[2]); });
      root.innerHTML = '<div class="wrap docs"><nav aria-label="Зміст">' + a.map(function (x) { return '<a href="#' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</nav><div><h1>Умови</h1>' + a.map(function (x) { return '<section id="' + x[0] + '"><h2>' + x[1] + '</h2>' + Z.rich(T(x[2])) + '</section>'; }).join('') + '</div></div>';
    }
  };
  P.pronas = {
    title: function () { return T('about_title'); },
    draw: function (root) {
      var soc = [['telegram', 'Telegram'], ['viber', 'Viber'], ['instagram', 'Instagram']].filter(function (s) { return /^(https?|viber):/.test(T(s[0])); });
      root.innerHTML = head('about_title', 'about_text') + '<section class="wrap sec"><h2>' + esc(T('steps_title')) + '</h2><ol class="steps">' + Z.list('steps').map(function (i) { return '<li><h3>' + esc(i.title) + '</h3>' + Z.paras(i.text) + '</li>'; }).join('') + '</ol></section>' +
        '<section class="wrap sec faq"><h2>' + esc(T('faq_title')) + '</h2><div>' + Z.list('faq').map(function (i) { return '<details><summary>' + esc(i.title) + '</summary>' + Z.paras(i.text) + '</details>'; }).join('') + '</div></section>' +
        '<section class="wrap sec cont" id="kontakty"><h2>Контакти</h2>' + (T('phone') ? '<a class="cont__tel" href="' + Z.tel(T('phone')) + '">' + esc(T('phone')) + '</a>' : '') + (T('hours') ? '<p>' + esc(T('hours')) + '</p>' : '') + (T('email') ? '<p><a href="mailto:' + esc(T('email')) + '">' + esc(T('email')) + '</a></p>' : '') +
        (T('address') ? '<p>' + esc(T('address')) + '</p>' : '') + (soc.length ? '<p class="cont__s">' + soc.map(function (s) { return '<a class="btn btn--line" href="' + esc(T(s[0])) + '" rel="noopener">' + s[1] + '</a>'; }).join('') + '</p>' : '') + (T('seller') ? '<h3>Продавець</h3>' + Z.paras(T('seller')) : '') + '</section>';
    }
  };

  Z.num = window.CALC.num;
  Z.start(P[document.body.dataset.page]);
})();
