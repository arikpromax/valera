/* ============================================================
   Значки: сторінки. Яку саме малювати, каже <body data-page="…">.
   ============================================================ */
(function () {
  'use strict';
  var Z = window.Z, $ = Z.$, $$ = Z.$$, esc = Z.esc, T = Z.T, money = Z.money, icon = Z.icon;
  var P = {};
  var put = function (sel, html, root) { var e = typeof sel === 'string' ? $(sel, root) : sel; if (e && e.dataset.html !== html) { e.dataset.html = html; e.innerHTML = html; return true; } return false; };
  var findSeries = function (id) { return Z.seriesAll().find(function (s) { return s.id === Number(id); }); };
  var facts = function (s) { return [s.x.metal, s.x.size, s.x.finish].filter(Boolean).map(function (v, i) { return i ? v.charAt(0).toLowerCase() + v.slice(1) : v; }).join(', '); };
  var head = function (h, p) { return '<div class="wrap head"><h1>' + esc(T(h)) + '</h1>' + (T(p) ? '<div class="head__p">' + Z.paras(T(p)) + '</div>' : '') + '</div>'; };
  // скільки лишилось, словами
  function stock(s) {
    if (s.state === 'closed') return 'Продаж завершено';
    if (s.state === 'sold') return 'Тираж розкуплено';
    if (s.state === 'plan') return 'Тираж ' + s.run + ', дату старту оголосимо';
    if (s.state === 'soon') return 'Старт ' + Z.when(s.starts);
    return 'Залишилось ' + s.left + ' з ' + s.total;
  }

  /* ---------- мапа номерів: увесь тираж, клітинка за клітинкою ---------- */
  var soldBy = {};
  function loadSold(s) { return Z.api('zn_numbers', { p_slug: 'znachky', p_series: s.id }).then(function (r) { if (r.ok) soldBy[s.id] = r.sold; }); }
  function wall(s) {
    if (!s || s.run < 1 || s.run > 3000) return '';
    var sold = {}, lot = {}; (soldBy[s.id] || []).forEach(function (n) { sold[n] = 1; });
    Z.lotsOf(s.id).forEach(function (l) { lot[l.num] = l; });
    var out = ''; for (var n = 1; n <= s.run; n++) {
      out += lot[n] ? '<a href="' + Z.lotUrl(lot[n]) + '" class="n n--lot' + (Z.isOpen(lot[n]) ? '' : ' n--past') + '" data-n="' + n + '">' + Z.pad(n, s.run) + '</a>' : '<i class="n' + (sold[n] ? ' n--sold' : '') + '" data-n="' + n + '"></i>';
    }
    return out;
  }
  function wallBox(s) {
    return '<div class="wall-box"><p class="wall-cap" aria-live="off"><span class="key">Вільний</span><span class="key key--sold">Продано</span><span class="key key--lot">Аукціон</span><output></output></p>' +
      '<div class="wall" data-series="' + s.id + '">' + wall(s) + '</div></div>';
  }
  function wireWall(root) {
    root.addEventListener('pointerover', function (e) {
      var c = e.target.closest('.n'); if (!c) return;
      var s = findSeries(c.parentNode.dataset.series);
      $('output', c.closest('.wall-box')).textContent = '№ ' + Z.pad(c.dataset.n, s.run) + (c.classList.contains('n--lot') ? ', на аукціоні' : c.classList.contains('n--sold') ? ', продано' : ', вільний');
    });
  }

  /* ---------- головна ---------- */
  var STATE = { open: 'В наявності', soon: 'Незабаром', plan: 'Незабаром', sold: 'Розкуплено', closed: 'Завершено' };
  var lineHead = function (title, link) { return '<div class="lh"><h2>' + esc(title) + '</h2><i></i>' + (link || '') + '</div>'; };
  // куди веде плитка: сторінка або перша послуга з таким кодом
  function target(v) {
    if (/^svc:/.test(v)) { var s = Z.list('services').find(function (i) { return i.extra.catkey === v.slice(4); }); return s ? 'posluha.html?id=' + s.id : 'poslugy.html'; }
    return /^[a-z-]+$/.test(v || '') ? v + '.html' : 'serii.html';
  }
  // картка випуску: на комп'ютері квадрат із фото, на телефоні рядок із кнопкою
  function serCard(s) {
    var go = s.mine ? '<a class="btn card__go" href="zamovlennia.html?ref=' + s.mine + '">' + 'Ваш значок' + '</a>' : s.state === 'open' ? '<button type="button" class="btn card__go" data-buy="' + s.id + '">Додати в кошик</button>' : '';
    return '<article class="card"><span class="badge badge--' + s.state + '">' + STATE[s.state] + '</span><span class="card__pic">' + Z.pic(s.image, s.title) + '</span>' +
      '<h3><a class="card__a" href="' + Z.serUrl(s) + '">' + esc(s.title) + '</a></h3><b class="card__p">' + (s.price ? money(s.price) : '') + '</b><span class="card__f">' + esc(facts(s)) + '</span>' + go + '</article>';
  }
  // купити з картки або зі сторінки випуску: значок одразу відкладається, далі оплата
  function buy(id, b) {
    if (!Z.state.me) return Z.login();
    if (Z.state.verify && !Z.state.me.verified) { location.href = 'kabinet.html#profil'; return; }
    b.disabled = true;
    Z.my('zn_buy', { p_series: id }).then(function (r) {
      if (r.ok || r.error === 'already') { location.href = 'zamovlennia.html?ref=' + r.ref + (r.ok ? '&new=1' : ''); return; }
      b.disabled = false; Z.say(Z.message(r), true); Z.refresh();
    });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-buy]'); if (b) buy(Number(b.dataset.buy), b); });
  P.home = {
    draw: function (root) {
      var hero = Z.list('site_photos').find(function (i) { return i.extra.slot === 'hero'; }) || {};
      var text = function (t) { return esc(t).replace(/\n/g, ' <br>'); };
      var slide = function (img, body) { return '<div class="slide' + (img ? ' slide--photo' : '') + '"><div class="hero__pic">' + Z.pic(img) + '</div><div class="wrap"><div class="hero__t">' + body + '</div></div></div>'; };
      // перший банер спільний; решту видно лише на телефоні, їх гортають пальцем
      var more = Z.list('slides').map(function (s) { return slide(s.image, '<h2>' + text(s.title) + '</h2>' + Z.paras(s.text) + '<div class="hero__b"><a class="btn" href="' + target(s.extra.link) + '">' + esc(s.extra.btn || 'Докладніше') + icon('arrow') + '</a></div>'); });
      var ICO = { serii: 'cart', aukcion: 'gavel', 'svc:sheet': 'printer', 'svc:book': 'printer' };
      root.innerHTML = '<section class="hero"><div class="hero__track">' + slide(hero.image, '<h1>' + text(T('home_title')) + '</h1><div class="hero__p">' + Z.paras(T('home_text')) + '</div>' + (T('home_text_m') ? '<div class="hero__p hero__p--m">' + Z.paras(T('home_text_m')) + '</div>' : '') +
          '<div class="hero__b"><a class="btn" href="serii.html">' + esc(T('home_btn1')) + icon('arrow') + '</a></div>') + more.join('') + '</div>' +
          (more.length ? '<div class="dots">' + [0].concat(more).map(function (x, i) { return '<button type="button" aria-label="Банер ' + (i + 1) + '"' + (i ? '' : ' aria-current="true"') + '></button>'; }).join('') + '</div>' : '') + '</section>' +
        '<section class="wrap block block--dirs">' + lineHead(T('dirs_title')) + '<div class="dirs">' + Z.list('dirs').map(function (d) {
          return '<a class="dir" href="' + target(d.extra.link) + '"><span class="dir__i">' + icon(d.extra.icon || ICO[d.extra.link] || 'pen') + '</span><span class="dir__t"><h3>' + esc(d.title) + '</h3>' + Z.paras(d.text) + '</span>' + icon('arrow') + '</a>';
        }).join('') + '</div></section>' +
        '<section class="wrap block">' + lineHead(T('news_title'), '<a class="lh__a" href="serii.html">Усі випуски ' + icon('arrow') + '</a>') + '<div class="cards" id="news"></div></section>' +
        '<section class="trust"><div class="wrap"><ul>' + Z.list('trust').map(function (t) { return '<li>' + icon(t.extra.icon) + esc(t.title) + '</li>'; }).join('') + '</ul></div></section>';
      var track = $('.hero__track'), dots = $$('.dots button');
      dots.forEach(function (d, i) { d.addEventListener('click', function () { track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); }); });
      track.addEventListener('scroll', function () {
        var n = Math.round(track.scrollLeft / track.clientWidth); dots.forEach(function (d, i) { if (i === n) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      }, { passive: true });
    },
    live: function () {
      var rank = { open: 0, soon: 1, plan: 2, sold: 3, closed: 4 }, a = Z.seriesAll().sort(function (x, y) { return rank[x.state] - rank[y.state]; }).slice(0, 4);
      $('#news').classList.toggle('cards--2', a.length < 3); // поки випусків два, стоять більші й по центру
      put('#news', a.map(function (s) {
        return serCard(s);
      }).join('') || '<p class="empty">Перші випуски вже готуємо.</p>');
    }
  };
  function services() {
    return '<div class="svcs">' + Z.list('services').map(function (i) {
      return '<a class="svc" href="posluha.html?id=' + i.id + '">' + Z.pic(i.image) + '<span class="svc__t"><h3>' + esc(i.title) + '</h3>' + Z.paras(String(i.text).split('\n')[0]) + '<span class="svc__go">' + (Z.on(i.extra.calc) ? 'Порахувати ціну' : 'Описати завдання') + icon('arrow') + '</span></span></a>';
    }).join('') + '</div>';
  }

  /* ---------- каталог: вкладки тем, рядок із фільтрами й квадратні картки ---------- */
  var SALE = { open: 'Можна купити', soon: 'Незабаром', over: 'Розкуплено або завершено' }, SALE_OF = { open: 'open', soon: 'soon', plan: 'soon', sold: 'over', closed: 'over' };
  P.serii = {
    title: function () { return Z.q('q').trim() ? 'Пошук' : T('series_title'); },
    draw: function (root) {
      var self = this, w = this.w = Z.q('q').trim().toLowerCase();
      this.f = { theme: '', metal: '', state: '' }; this.sort = 'first';
      root.innerHTML = head('series_title', 'series_text') + '<div class="wrap cat"><div class="seg" id="themes"></div>' +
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
    // пошук із шапки: випуски, номери на аукціоні й послуги
    find: function () {
      var w = this.w, num = /^\d{1,6}$/.test(w) ? Number(w) : 0;
      var lots = num ? Z.lotsOf().filter(function (l) { return l.num === num; }) : [];
      var svc = Z.list('services').filter(function (i) { return (i.title + ' ' + i.text).toLowerCase().indexOf(w) >= 0; });
      $('.head h1').textContent = 'Пошук: ' + Z.q('q').trim(); if ($('.head__p')) $('.head__p').remove();
      $('#cards').insertAdjacentHTML('afterend', (lots.length ? '<h2 class="past">Номер на аукціоні</h2><div class="lots">' + lots.map(function (l) { var s = findSeries(l.series); return Z.lotCard(l, s.run, s.title); }).join('') + '</div>' : '') +
        (svc.length ? '<h2 class="past">Послуги</h2><ul class="links">' + svc.map(function (i) { return '<li><a href="posluha.html?id=' + i.id + '">' + esc(i.title) + '</a></li>'; }).join('') + '</ul>' : ''));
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
      var rank = { open: 0, soon: 1, plan: 2, sold: 3, closed: 4 }, by = { first: function (a, b) { return rank[a.state] - rank[b.state]; }, low: function (a, b) { return a.price - b.price; }, high: function (a, b) { return b.price - a.price; } }[this.sort];
      seg.hidden = themes.length < 2;
      put(seg, [''].concat(themes).map(function (t) { return '<button type="button" data-v="' + esc(t) + '" aria-pressed="' + (f.theme === t) + '">' + esc(t || 'Усі') + '<i>' + base.filter(function (s) { return !t || s.x.theme === t; }).length + '</i></button>'; }).join(''));
      var a = this.pick().sort(by), on = (f.metal ? 1 : 0) + (f.state ? 1 : 0), b = $('#fopen b');
      b.hidden = !on; b.textContent = on;
      $('#fopen').hidden = this.values('metal').length < 2 && this.values('state').length < 2;
      $('#count').textContent = Z.plural(a.length, 'випуск', 'випуски', 'випусків');
      put('#act', [['metal', f.metal], ['state', SALE[f.state]]].filter(function (x) { return x[1]; }).map(function (x) { return '<button type="button" data-k="' + x[0] + '">' + esc(x[1]) + icon('x') + '</button>'; }).join(''));
      put('#cards', a.map(function (s) {
        return '<a class="tile" href="' + Z.serUrl(s) + '"><span class="tile__pic"><span class="badge badge--' + s.state + '">' + STATE[s.state] + '</span>' + Z.pic(s.image, s.title) + '</span>' +
          '<span class="tile__k">' + esc([s.x.theme, s.x.metal].filter(Boolean).join(', ')) + '</span><h3>' + esc(s.title) + '</h3><b>' + (s.price ? money(s.price) : '') + '</b></a>';
      }).join('') || '<p class="empty">' + (w ? 'Серед випусків нічого не знайдено.' : 'За цими умовами випусків немає.') + '</p>');
    }
  };

  /* ---------- сторінка серії ---------- */
  P.seriia = {
    title: function () { var s = findSeries(Z.q('id')); return s ? s.title : 'Випуск'; },
    draw: function (root) {
      var s = findSeries(Z.q('id')), self = this; this.id = s && s.id;
      if (!s) { root.innerHTML = '<div class="wrap empty"><h1>Такої серії немає</h1><a class="btn" href="serii.html">До каталогу</a></div>'; return; }
      var pics = (Array.isArray(s.x.photos) ? s.x.photos : []).filter(Boolean), main = s.image ? [s.image].concat(pics) : pics;
      var spec = [['Тема', s.x.theme], ['Метал', s.x.metal], ['Розмір', s.x.size], ['Покриття', s.x.finish], ['Кріплення', s.x.pin], ['Рік', s.x.year], ['Тираж', s.run ? Z.plural(s.run, 'значок', 'значки', 'значків') : '']].filter(function (r) { return r[1]; });
      root.innerHTML = '<div class="wrap prod"><div class="prod__pic"><div class="prod__main">' + Z.pic(s.image, s.title) + '</div>' +
        (main.length > 1 ? '<div class="thumbs">' + main.map(function (u, i) { return '<button type="button" data-u="' + esc(u) + '" aria-label="Фото ' + (i + 1) + '"><img src="' + esc(u) + '" alt=""></button>'; }).join('') + '</div>' : '') +
        '</div>' +
        '<div class="prod__info"><p class="crumbs"><a href="serii.html">Каталог</a></p><h1>' + esc(s.title) + '</h1><div id="buy" class="buy"></div>' +
        '<div class="prod__text">' + Z.paras(s.text) + '</div><dl class="spec">' + spec.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl></div></div>' +
        '<section class="auc" id="auc"><div class="wrap sec"><div class="sec__h"><h2>Аукціон номерів цієї серії</h2><div>' + Z.paras(T('lots_text')) + '</div></div><div class="lots" id="lots"></div></div></section>' +
        '<section class="wrap sec" id="numbers"><div class="sec__h"><h2>' + esc(T('numbers_title')) + '</h2><div>' + Z.paras(T('numbers_text')) + '</div></div><div id="wall"></div></section>';
      $$('.thumbs button', root).forEach(function (b) { b.addEventListener('click', function () { $('.prod__main').innerHTML = Z.pic(b.dataset.u, s.title); }); });
      if (s.run > 0 && s.run <= 3000) { wireWall($('#wall')); loadSold(s).then(function () { $('#wall').innerHTML = wallBox(findSeries(s.id)); }); } else $('#numbers').remove();
      $('#buy').addEventListener('click', function (e) { if (e.target.closest('[data-do="buy"]')) self.buy(e.target.closest('button')); });
    },
    live: function () {
      var s = this.id && findSeries(this.id); if (!s) return;
      var me = Z.state.me, btn, note = [];
      if (s.mine) { btn = '<a class="btn btn--big" href="zamovlennia.html?ref=' + s.mine + '">Ви вже придбали значок цієї серії</a>'; note.push('Торгуватися за красиві номери можна й далі.'); }
      else if (s.state === 'closed' || s.state === 'sold') btn = '<button class="btn btn--big" disabled>' + stock(s) + '</button>';
      else if (s.state === 'plan') { btn = '<button class="btn btn--big" disabled>Дату старту оголосимо</button>'; if (!me) note.push('<a href="kabinet.html?reg=1">Зареєструйтесь заздалегідь</a>, щоб у день старту лишалось тільки натиснути «Купити».'); }
      else if (s.state === 'soon') { btn = '<p class="count">До старту ' + Z.until(s.starts) + '</p><button class="btn btn--big" disabled>Старт ' + Z.when(s.starts) + '</button>'; note.push(me ? (me.verified || !Z.state.verify ? 'Ваш профіль готовий, чекаємо старту.' : 'Встигніть <a href="kabinet.html#profil">підтвердити особу</a> до старту.') : '<a href="kabinet.html?reg=1">Зареєструйтесь заздалегідь</a>: це робиться один раз.'); }
      else if (!me) { btn = '<button class="btn btn--big" data-do="buy">Увійти, щоб купити</button>'; note.push('Одна людина може купити один значок цієї серії.'); }
      else if (Z.state.verify && !me.verified) { btn = '<a class="btn btn--big" href="kabinet.html#profil">Підтвердити особу</a>'; note.push('Купити можуть лише підтверджені покупці. Це робиться один раз.'); }
      else { btn = '<button class="btn btn--big" data-do="buy">Купити</button>'; note.push('Вам доступно: 1 значок. Номер випаде випадково.'); }
      put('#buy', (s.price ? '<p class="price">' + money(s.price) + '</p>' : '') + (s.state === 'open' || s.state === 'sold' ? '<p class="left"><span class="bar"><i style="width:' + (s.total ? Math.round((s.total - s.left) / s.total * 100) : 0) + '%"></i></span>' + stock(s) + '</p>' : '') + btn + note.map(function (n) { return '<p class="buy__n">' + n + '</p>'; }).join(''));
      var lots = Z.lotsOf(s.id); $('#auc').hidden = !lots.length;
      put('#lots', lots.slice().sort(function (a, b) { return Z.isOpen(b) - Z.isOpen(a) || a.num - b.num; }).map(function (l) { return Z.lotCard(l, s.run); }).join(''));
    },
    buy: function (b) { buy(this.id, b); }
  };

  /* ---------- аукціон ---------- */
  P.aukcion = {
    every: 4000,
    title: function () { return T('auction_title'); },
    draw: function (root) {
      var self = this; this.f = { series: '', sort: 'end', mine: false };
      root.innerHTML = head('auction_title', 'auction_text') + '<div class="auc"><div class="wrap sec"><div class="filters" id="filters"></div><div class="lots" id="lots"></div><div id="past"></div></div></div>';
      var ser = Z.seriesAll().filter(function (s) { return s.lots; });
      $('#filters').innerHTML = (ser.length > 1 ? '<label>Серія<select data-k="series"><option value="">Усі</option>' + ser.map(function (s) { return '<option value="' + s.id + '">' + esc(s.title) + '</option>'; }).join('') + '</select></label>' : '') +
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

  P.lot = {
    title: function () { var l = Z.lotsOf().find(function (x) { return x.id === Number(Z.q('id')); }); return l ? 'Номер ' + Z.pad(l.num, findSeries(l.series).run) : 'Лот'; },
    draw: function (root) {
      var self = this; this.id = Number(Z.q('id')); this.l = Z.lotsOf().find(function (x) { return x.id === self.id; });
      if (!this.l) { root.innerHTML = '<div class="wrap empty"><h1>Такого лота немає</h1><a class="btn" href="aukcion.html">До аукціону</a></div>'; return; }
      var s = this.s = findSeries(this.l.series);
      root.innerHTML = '<div class="wrap prod"><div class="prod__pic"><div class="prod__main">' + Z.pic(s.image, s.title) + '</div>' + Z.tag(Z.pad(this.l.num, s.run), true) + '</div>' +
        '<div class="prod__info"><p class="crumbs"><a href="aukcion.html">Аукціон</a><a href="' + Z.serUrl(s) + '">' + esc(s.title) + '</a></p><h1>Номер ' + Z.pad(this.l.num, s.run) + '</h1><div id="bid" class="buy"></div><div id="form"></div><p class="buy__n" id="snipe"></p>' +
        '<h2 class="hist__h">Ставки</h2><div id="hist"></div></div></div>';
      $('#form').addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) { $('#amount').value = b.dataset.add; self.label(); } });
      $('#form').addEventListener('input', function () { self.label(); });
      $('#form').addEventListener('submit', function (e) { e.preventDefault(); self.bid(); });
      this.poll();
    },
    live: function () { if (this.l) this.paint(); },
    // лот оновлюється частіше за решту сторінки: раз на 2 секунди, в останні хвилини щосекунди
    poll: function () {
      var self = this, next = function () { var ms = new Date(self.l.ends_at) - Z.now(); setTimeout(function () { self.poll(); }, document.hidden ? 8000 : self.l.status !== 'open' ? 20000 : ms < 180000 ? 1000 : 2000); };
      Z.my('zn_lot', { p_lot: this.id }).then(function (r) {
        if (r.ok) {
          var was = self.l; Z.skew = new Date(r.now).getTime() - Date.now(); self.l = r.lot; self.h = r.history;
          if (was.lead && !r.lot.lead && r.lot.status === 'open') Z.say('Вашу ставку перебили. Найвища зараз: ' + money(r.lot.price) + '.', true);
          if (was.ends_at !== r.lot.ends_at && was.bids !== r.lot.bids) Z.say('Торги за цей номер продовжено.');
          self.paint();
        }
        next();
      });
    },
    need: function () { return this.l.price ? this.l.price + this.l.step : this.l.start; },
    paint: function () {
      var l = this.l, me = Z.state.me, open = Z.isOpen(l), soon = open && new Date(l.starts_at) > Z.now(), need = this.need();
      if (put('#bid', '<p class="price">' + money(l.price || l.start) + '</p><p class="left">' + (l.bids ? 'Найвища ставка, усього ' + Z.plural(l.bids, 'ставка', 'ставки', 'ставок') : 'Стартова ціна, ставок ще немає') + '</p>' +
        '<p class="count">' + (soon ? 'Старт ' + Z.when(l.starts_at) : open ? 'До кінця ' + Z.until(l.ends_at) : Z.LOT[l.status] || 'Торги завершено, підбиваємо підсумок') + '</p>')) Z.tick();
      var html;
      if (!open) html = l.lead && l.status !== 'unsold' ? '<a class="btn btn--brass btn--big" href="kabinet.html">' + (l.status === 'sold' ? 'Лот ваш' : 'Ви виграли. Перейти до оплати') + '</a>' : '<a class="btn btn--line" href="aukcion.html">Інші лоти</a>';
      else if (soon) html = '<button class="btn btn--brass btn--big" disabled>Торги ще не почались</button>';
      else if (!me) html = '<a class="btn btn--brass btn--big" href="kabinet.html?back=' + encodeURIComponent('lot.html?id=' + l.id) + '">Увійти, щоб зробити ставку</a>';
      else if (Z.state.verify && !me.verified) html = '<a class="btn btn--brass btn--big" href="kabinet.html#profil">Підтвердити особу, щоб торгуватися</a>';
      else if (me.blocked || me.auction_blocked) html = '<p class="warn">Вам закрито участь в аукціонах, бо виграний лот не було оплачено. Якщо це помилка, напишіть нам.</p>';
      else if (l.lead) html = '<p class="ok">' + icon('check') + 'Ваша ставка найвища</p>';
      else html = '<form class="bid" novalidate><label for="amount">Ваша ставка, грн</label><input id="amount" inputmode="numeric" autocomplete="off" value="' + need + '"><div class="bid__q">' +
        [need, need + l.step, need + l.step * 4].map(function (n) { return '<button type="button" data-add="' + n + '">' + money(n) + '</button>'; }).join('') + '</div><button class="btn btn--brass btn--big" type="submit"></button></form>';
      // поки людина вписує суму, поле не чіпаємо; піднімаємо лише, якщо її вже перебили
      var f = $('#amount'), typed = f ? Z.num(f.value) : 0, focus = f && document.activeElement === f, key = html.replace(/value="\d+"/, '');
      if ($('#form').dataset.key !== key) { $('#form').dataset.key = key; $('#form').innerHTML = html; if ((f = $('#amount'))) { if (typed > need) f.value = typed; if (focus) f.focus(); } }
      this.label();
      put('#snipe', open && !soon && Z.state.snipe ? 'Ставка в останні ' + Z.plural(Z.state.snipe, 'хвилину', 'хвилини', 'хвилин') + ' продовжує торги за цей номер на ' + Z.plural(Z.state.extend, 'хвилину', 'хвилини', 'хвилин') + '. Крок ' + money(l.step) + '.' : '');
      put('#hist', (this.h || []).length ? '<table class="hist">' + this.h.map(function (b) { return '<tr' + (b.me ? ' class="me"' : '') + '><td>' + (b.me ? 'Ви' : 'Учасник ' + b.who) + '</td><td>' + money(b.amount) + '</td><td>' + Z.when(b.at) + '</td></tr>'; }).join('') + '</table>' : '<p class="mute">Будьте першим.</p>');
    },
    label: function () { var i = $('#amount'); if (i) $('.bid .btn').textContent = 'Поставити ' + (Z.num(i.value) ? money(Z.num(i.value)) : ''); },
    bid: function () {
      var self = this, n = Z.num($('#amount').value), need = this.need();
      if (!n || n % 1) return Z.say('Впишіть суму цілим числом.', true);
      if (n < need) return Z.say('Найменша ставка зараз: ' + money(need) + '.', true);
      var big = n > need * 5 ? ' Це значно більше за найменшу ставку (' + money(need) + '), перевірте суму.' : '';
      Z.ask('Поставити ' + money(n) + '?', 'Скасувати ставку не можна. Якщо вона переможе, лот треба оплатити протягом доби.' + big, 'Так, поставити').then(function (yes) {
        if (!yes) return;
        Z.my('zn_bid', { p_lot: self.id, p_amount: n }).then(function (r) {
          if (r.ok) Z.say(r.extended ? 'Ставку прийнято, торги продовжено.' : 'Ставку прийнято. Вона зараз найвища.'); else Z.say(Z.message(r), true);
          Z.my('zn_lot', { p_lot: self.id }).then(function (x) { if (x.ok) { self.l = x.lot; self.h = x.history; self.paint(); } });
        });
      });
    }
  };

  /* ---------- послуги ---------- */
  P.poslugy = { title: function () { return T('services_title'); }, draw: function (root) { root.innerHTML = head('services_title', 'services_text') + '<div class="wrap">' + services() + '</div>'; } };

  P.posluha = {
    title: function () { return (this.get() || {}).title || 'Послуга'; },
    get: function () { return Z.list('services').find(function (i) { return i.id === Number(Z.q('id')); }); },
    draw: function (root) {
      var s = this.s = this.get(), self = this;
      if (!s) { root.innerHTML = '<div class="wrap empty"><h1>Такої послуги немає</h1><a class="btn" href="poslugy.html">Усі послуги</a></div>'; return; }
      var code = s.extra.catkey, calc = Z.on(s.extra.calc), me = Z.state.me || {}, pics = (Array.isArray(s.extra.photos) ? s.extra.photos : []).filter(Boolean);
      this.all = Z.list('svc_opts').filter(function (o) { return o.extra.svc === code; }); this.tiers = Z.list('svc_tiers').filter(function (o) { return o.extra.svc === code; });
      var groups = []; this.all.forEach(function (o) { if (groups.indexOf(o.extra.group) < 0) groups.push(o.extra.group); });
      var inp = function (k, name, v, hint) { return '<label class="fld">' + name + '<input name="' + k + '" inputmode="decimal" autocomplete="off" value="' + esc(v) + '">' + (hint ? '<small>' + hint + '</small>' : '') + '</label>'; };
      var small = code === 'badge' ? ['30', '30'] : ['100', '60'];
      root.innerHTML = '<div class="wrap serv"><div class="serv__main"><p class="crumbs"><a href="poslugy.html">Послуги</a></p><h1>' + esc(s.title) + '</h1>' + Z.paras(s.text) +
        (s.image ? '<img class="serv__img" src="' + esc(s.image) + '" alt="">' : '') + (pics.length ? '<div class="serv__pics">' + pics.map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="Приклад роботи" loading="lazy"></a>'; }).join('') + '</div>' : '') +
        (calc ? '<form class="calc" id="calc" novalidate><div class="calc__row">' +
          (Z.on(s.extra.size) ? inp('w', 'Ширина, мм', small[0]) + inp('h', 'Висота, мм', small[1]) : '') + (Z.on(s.extra.pages) ? inp('pages', 'Сторінок', '24') : '') + (Z.on(s.extra.meters) ? inp('meters', 'Довжина різу на штуку, м', '0,5', 'Периметр усіх ліній разом') : '') +
          inp('qty', 'Кількість, шт', s.extra.def_qty || s.extra.min_qty || '1', Number(s.extra.min_qty) > 1 ? 'Від ' + esc(s.extra.min_qty) : '') + '</div>' +
          groups.map(function (g, gi) {
            return '<fieldset><legend>' + esc(g) + '</legend><div class="opts">' + self.all.filter(function (o) { return o.extra.group === g; }).map(function (o, i) { return '<label class="opt"><input type="radio" name="g' + gi + '" value="' + o.id + '"' + (i ? '' : ' checked') + '><span>' + esc(o.title) + '</span></label>'; }).join('') + '</div></fieldset>';
          }).join('') + '</form>' : '') + '</div>' +
        (calc ? '<a class="calc-bar" href="#req"><b></b><span class="btn">До заявки</span></a>' : '') + '<aside class="serv__side"><div id="sum" aria-live="polite"></div>' +
        '<form id="req" class="req" novalidate><h2>' + (calc ? 'Замовити' : 'Опишіть завдання') + '</h2>' +
          '<label class="fld">Імʼя<input name="name" autocomplete="name" value="' + esc([me.last, me.first].filter(Boolean).join(' ')) + '"></label>' +
          '<label class="fld">Телефон<input name="phone" type="tel" autocomplete="tel" placeholder="067 123 45 67" value="' + esc(me.phone ? '+' + me.phone : '') + '"></label>' +
          '<label class="fld">Пошта<input name="email" type="email" autocomplete="email" value="' + esc(me.email || '') + '"><small>Необовʼязково</small></label>' +
          '<label class="fld">Організація<input name="org" autocomplete="organization"><small>Якщо потрібен рахунок на університет або компанію</small></label>' +
          '<label class="fld">' + (calc ? 'Побажання' : 'Що потрібно зробити') + '<textarea name="note" rows="4"></textarea></label>' +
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
      $('#sum').innerHTML = '<p class="price">' + money(r.total) + '</p><p class="left">' + (r.floor ? '' : Z.price2(Math.round((per + r.once / r.qty) * 100) / 100) + ' за штуку з усіма роботами') + '</p><dl class="sum">' + rows + '</dl>' +
        (next ? '<p class="buy__n">Від ' + next.from + ' штук знижка ' + next.p + '%.</p>' : '') + '<p class="buy__n">' + esc(T('calc_note')) + '</p>';
    },
    send: function (form) {
      var self = this, c = {}; $$('input[name], textarea', form).forEach(function (i) { c[i.name] = i.value; });
      if (!Z.on(this.s.extra.calc) && c.note.trim().length < 5 && !this.files.length) return Z.say('Напишіть кілька слів, що потрібно зробити.', true);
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
            (lost.length ? '<p class="warn">Не завантажились файли: ' + esc(lost.join(', ')) + '. Надішліть їх менеджеру окремо.</p>' : '') + '<a class="btn btn--line" href="poslugy.html">Інші послуги</a></div>';
          $('.serv__side').scrollIntoView({ block: 'center' });
        });
      });
    }
  };

  /* ---------- кабінет ---------- */
  var OST = { wait: 'Чекає оплати', paid: 'Оплачено, готуємо до відправки', sent: 'Відправлено', done: 'Отримано', cancelled: 'Скасовано' };
  var WHY = { buyer: 'Скасовано вами', expired: 'Скасовано: не оплачено вчасно', owner: 'Скасовано магазином' };
  var RST = { new: 'Нова', work: 'У роботі', done: 'Виконано', cancelled: 'Скасовано' };
  P.kabinet = {
    title: function () { return Z.state.me ? 'Кабінет' : 'Вхід'; },
    draw: function (root) { this.root = root; Z.state.me ? this.inside() : this.door(Z.q('reg') === '1'); },
    back: function () { var b = Z.q('back'); location.href = /^[a-z]+\.html(\?[\w=&-]*)?$/.test(b) ? b : 'kabinet.html'; }, // лише сторінки цього сайту
    door: function (reg) {
      var self = this;
      this.root.innerHTML = '<div class="wrap door"><div class="door__box"><div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="' + !reg + '">Вхід</button><button type="button" role="tab" aria-selected="' + reg + '">Реєстрація</button></div><form id="door" novalidate>' +
        (reg ? '<div class="two"><label class="fld">Прізвище<input name="last" autocomplete="family-name"></label><label class="fld">Імʼя<input name="first" autocomplete="given-name"></label></div><label class="fld">По батькові<input name="middle" autocomplete="additional-name"><small>Як у паспорті: на це імʼя піде посилка</small></label><label class="fld">Телефон<input name="phone" type="tel" autocomplete="tel" placeholder="067 123 45 67"></label>' : '') +
        '<label class="fld">Електронна пошта<input name="email" type="email" autocomplete="email"></label><label class="fld">Пароль<input name="password" type="password" autocomplete="' + (reg ? 'new-password' : 'current-password') + '">' + (reg ? '<small>Щонайменше 8 знаків</small>' : '') + '</label>' +
        '<button class="btn btn--big" type="submit">' + (reg ? 'Зареєструватися' : 'Увійти') + '</button>' +
        (reg ? '<p class="buy__n">Реєструючись, ви погоджуєтесь з <a href="umovy.html">правилами</a> та <a href="umovy.html#dani">обробкою персональних даних</a>.</p>' : '<p class="buy__n">Забули пароль? Подзвоніть нам' + (T('phone') ? ': <a href="' + Z.tel(T('phone')) + '">' + esc(T('phone')) + '</a>' : '') + ', видамо тимчасовий.</p>') + '</form></div></div>';
      $$('.tabs button', this.root).forEach(function (b, i) { b.addEventListener('click', function () { self.door(i === 1); }); });
      $('#door').addEventListener('submit', function (e) {
        e.preventDefault(); var v = {}, b = $('button[type=submit]', this); $$('input', this).forEach(function (i) { v[i.name] = i.value; }); b.disabled = true;
        (reg ? Z.api('zn_register', { p_slug: 'znachky', p_data: v }) : Z.api('zn_login', { p_slug: 'znachky', p_email: v.email, p_password: v.password })).then(function (r) {
          b.disabled = false; if (!r.ok) return Z.say(Z.message(r), true);
          Z.setToken(r.token); reg ? location.href = 'kabinet.html#profil' : self.back();
        });
      });
    },
    inside: function () {
      var self = this;
      Z.my('zn_me').then(function (r) {
        if (!r.ok) return self.door(false);
        var me = r.me, tabs = [['zamovlennia', 'Замовлення', r.orders.length], ['stavky', 'Мої ставки', r.bids.length], ['zaiavky', 'Заявки', r.requests.length], ['profil', 'Профіль', 0]];
        var cur = tabs.some(function (t) { return '#' + t[0] === location.hash; }) ? location.hash.slice(1) : 'zamovlennia';
        var ttl = function (id) { var s = findSeries(id); return s ? s.title : ''; }, run = function (id) { var s = findSeries(id); return s ? s.run : 1000; };
        var view = {
          zamovlennia: r.orders.map(function (o) {
            return '<a class="line" href="zamovlennia.html?ref=' + o.ref + '"><span class="line__n">' + (o.num ? '№ ' + Z.pad(o.num, run(o.series)) : '№ ?') + '</span><span class="line__t"><b>' + esc(o.title) + '</b><small>' + (o.kind === 'lot' ? 'Аукціон, ' : '') + o.ref + ' від ' + Z.day(o.created_at) + '</small></span><span class="line__s">' + (o.status === 'cancelled' ? WHY[o.reason] || OST.cancelled : OST[o.status]) + (o.status === 'wait' ? '<small>лишилось ' + Z.until(o.pay_until) + '</small>' : '') + '</span><b class="line__p">' + money(o.amount) + '</b></a>';
          }).join('') || '<p class="empty">Замовлень ще немає. <a href="serii.html">До каталогу</a></p>',
          stavky: r.bids.map(function (b) {
            return '<a class="line" href="lot.html?id=' + b.lot + '"><span class="line__n line__n--lot">' + Z.pad(b.num, run(b.series)) + '</span><span class="line__t"><b>' + esc(ttl(b.series)) + '</b><small>Ваша ставка ' + money(b.my) + '</small></span><span class="line__s">' + (b.status === 'open' ? (b.lead ? 'Ваша найвища' : 'Перебили') + '<small>' + Z.until(b.ends_at) + '</small>' : b.lead && b.status !== 'unsold' ? 'Ви виграли' : 'Завершено') + '</span><b class="line__p">' + money(b.price) + '</b></a>';
          }).join('') || '<p class="empty">Ви ще не торгувалися. <a href="aukcion.html">До аукціону</a></p>',
          zaiavky: r.requests.map(function (q) {
            return '<div class="line"><span class="line__n">' + q.ref + '</span><span class="line__t"><b>' + esc(q.service) + '</b><small>' + (q.qty ? Z.plural(q.qty, 'штука', 'штуки', 'штук') + '. ' : '') + esc((q.choice || []).map(function (c) { return c.v; }).join(', ')) + '</small></span><span class="line__s">' + RST[q.status] + '</span><b class="line__p">' + (q.total ? money(q.total) : 'Рахуємо') + '</b></div>';
          }).join('') || '<p class="empty">Заявок на послуги ще немає. <a href="poslugy.html">Порахувати ціну</a></p>',
          profil: '<div class="prof"><div class="verif' + (me.verified ? ' verif--ok' : '') + '"><h2>' + (me.verified ? icon('check') + 'Особу підтверджено' : 'Особу ще не підтверджено') + '</h2>' + (me.verified ? '<p>Можна купувати серії й торгуватися. ПІБ змінити не можна: на нього приходить посилка.</p>' : Z.paras(T('verify_text')) + '<button class="btn" disabled>Підтвердити через Дію</button>') + '</div>' +
            (me.blocked ? '<p class="warn">Профіль заблоковано. Напишіть нам, якщо це помилка.</p>' : me.auction_blocked ? '<p class="warn">Участь в аукціонах закрито: виграний лот не було оплачено.</p>' : '') +
            '<form id="prof" novalidate><h2>Ваші дані</h2><div class="two">' + [['last', 'Прізвище'], ['first', 'Імʼя'], ['middle', 'По батькові']].map(function (f) { return '<label class="fld">' + f[1] + '<input name="' + f[0] + '" value="' + esc(me[f[0]]) + '"' + (me.verified ? ' readonly' : '') + '></label>'; }).join('') + '<label class="fld">Телефон<input name="phone" type="tel" value="+' + esc(me.phone) + '"></label></div><p class="mute">Пошта для входу: ' + esc(me.email) + '</p><button class="btn" type="submit">Зберегти</button></form>' +
            '<form id="pass" novalidate><h2>Змінити пароль</h2><div class="two"><label class="fld">Теперішній<input name="password" type="password" autocomplete="current-password"></label><label class="fld">Новий<input name="new_password" type="password" autocomplete="new-password"><small>Щонайменше 8 знаків</small></label></div><button class="btn btn--line" type="submit">Змінити</button></form></div>'
        };
        self.root.innerHTML = '<div class="wrap cabin"><div class="cabin__h"><h1>' + esc(me.first + ' ' + me.last) + '</h1><button class="btn btn--line" id="out" type="button">Вийти</button></div>' +
          (me.verified || cur === 'profil' ? '' : '<p class="warn">Особу ще не підтверджено, тому купувати й торгуватися поки не можна. <a href="#profil">Як підтвердити</a></p>') +
          '<div class="tabs" role="tablist">' + tabs.map(function (t) { return '<a role="tab" href="#' + t[0] + '" aria-selected="' + (t[0] === cur) + '">' + t[1] + (t[2] ? ' <span>' + t[2] + '</span>' : '') + '</a>'; }).join('') + '</div><div class="cabin__v">' + view[cur] + '</div></div>';
        Z.tick();
        $('#out').addEventListener('click', function () { Z.api('zn_logout', { p_token: Z.token() }).then(function () { Z.setToken(null); location.href = 'index.html'; }); });
        var save = function (id, okText) {
          var f = $(id); if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var v = {}; $$('input', f).forEach(function (i) { v[i.name] = i.value; }); Z.my('zn_profile', { p_data: v }).then(function (x) { Z.say(x.ok ? okText : x.error === 'login' ? 'Теперішній пароль не збігається.' : Z.message(x), !x.ok); if (x.ok) { Z.refresh(); if (id === '#pass') f.reset(); } }); });
        };
        save('#prof', 'Збережено.'); save('#pass', 'Пароль змінено.');
        window.onhashchange = function () { self.inside(); };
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
      var self = this, s = findSeries(o.series) || { x: {}, run: 1000, title: o.title }, sh = o.ship || {}, step = { wait: 0, paid: 1, sent: 2, done: 3 }[o.status], can = o.status === 'wait' || o.status === 'paid';
      var radio = function (n, v, t, def) { return '<label class="opt"><input type="radio" name="' + n + '" value="' + v + '"' + ((sh[n] || def) === v ? ' checked' : '') + '><span>' + t + '</span></label>'; };
      this.root.innerHTML = '<div class="wrap prod"><div class="prod__pic"><div class="prod__main">' + Z.pic(s.image, s.title) + '</div>' + Z.tag(o.num ? Z.pad(o.num, s.run) : '?', true) + (o.num ? '' : '<p class="prod__note">Номер відкриється після оплати</p>') + '</div>' +
        '<div class="prod__info"><p class="crumbs"><a href="kabinet.html">Кабінет</a></p><h1>' + (Z.q('new') === '1' && o.status === 'wait' ? 'Значок відкладено для вас' : 'Замовлення ' + o.ref) + '</h1><p>' + esc(o.title) + (o.kind === 'lot' ? ', виграний лот' : '') + '</p>' +
        (o.status === 'cancelled' ? '<p class="warn">' + (WHY[o.reason] || OST.cancelled) + '</p><a class="btn" href="' + Z.serUrl({ id: o.series }) + '">До серії</a>' :
          '<ol class="track">' + ['Оплата', 'Готуємо', 'В дорозі', 'Отримано'].map(function (t, i) { return '<li' + (i < step ? ' class="was"' : i === step ? ' class="is" aria-current="step"' : '') + '>' + t + '</li>'; }).join('') + '</ol>' +
          '<div class="buy"><p class="price">' + money(o.amount) + '</p>' + (o.status === 'wait' ? '<p class="count">На оплату лишилось ' + Z.until(o.pay_until) + '</p><button class="btn btn--big" disabled>Оплатити карткою</button>' + Z.paras(T('pay_text')).replace(/<p>/g, '<p class="buy__n">') : '<p class="ok">' + icon('check') + OST[o.status] + '</p>' + (o.ttn ? '<p>Накладна: <b>' + esc(o.ttn) + '</b></p>' : '')) + '</div>' +
          (can ? '<form id="ship" novalidate><h2>Куди відправити</h2><div class="opts">' + radio('by', 'np', 'Нова пошта', 'np') + radio('by', 'up', 'Укрпошта', 'np') + '</div><div class="opts">' + radio('to', 'branch', 'Відділення', 'branch') + radio('to', 'locker', 'Поштомат', 'branch') + radio('to', 'door', 'Курʼєр за адресою', 'branch') + '</div>' +
            '<div class="two"><label class="fld">Місто або село<input name="city" autocomplete="address-level2" value="' + esc(sh.city) + '"></label><label class="fld"><span id="placel">Відділення</span><input name="place" value="' + esc(sh.place) + '"></label></div><label class="fld">Коментар<input name="comment" value="' + esc(sh.comment) + '"><small>Необовʼязково</small></label>' +
            '<p class="mute">Отримувач: ' + esc([this.me.last, this.me.first, this.me.middle].filter(Boolean).join(' ')) + ', +' + esc(this.me.phone) + '</p><button class="btn" type="submit">Зберегти адресу</button></form>' : sh.city ? '<p>' + (sh.by === 'up' ? 'Укрпошта' : 'Нова пошта') + ': ' + esc(sh.city) + ', ' + esc(sh.place) + '</p>' : '') +
          (o.status === 'wait' && o.kind === 'series' ? '<p class="cancel"><button type="button" class="link" id="cancel">Скасувати замовлення</button></p>' : '')) + '</div></div>';
      Z.tick();
      var f = $('#ship');
      if (f) {
        var look = function () {
          var up = $('[name=by][value=up]', f).checked, lock = $('[name=to][value=locker]', f); lock.closest('.opt').hidden = up; if (up && lock.checked) $('[name=to][value=branch]', f).checked = true;
          var to = $('[name=to]:checked', f).value; $('#placel').textContent = to === 'door' ? 'Вулиця, будинок, квартира' : to === 'locker' ? 'Номер поштомата' : up ? 'Індекс відділення' : 'Номер відділення';
        };
        look(); f.addEventListener('change', look);
        f.addEventListener('submit', function (e) {
          e.preventDefault(); var v = { by: $('[name=by]:checked', f).value, to: $('[name=to]:checked', f).value, city: f.city.value, place: f.place.value, comment: f.comment.value };
          Z.my('zn_order', { p_ref: o.ref, p_action: 'ship', p_data: v }).then(function (r) { Z.say(r.ok ? 'Адресу збережено.' : Z.message(r), !r.ok); });
        });
      }
      if ($('#cancel')) $('#cancel').addEventListener('click', function () {
        Z.ask('Скасувати замовлення?', 'Значок повернеться в продаж. Якщо купуватимете знову, номер випаде інший.', 'Так, скасувати').then(function (y) { if (y) Z.my('zn_order', { p_ref: o.ref, p_action: 'cancel', p_data: {} }).then(function (r) { if (!r.ok) Z.say(Z.message(r), true); self.draw(self.root); }); });
      });
    }
  };

  /* ---------- умови й контакти ---------- */
  P.umovy = {
    title: function () { return 'Умови'; },
    draw: function (root) {
      var a = [['prodazh', 'Продаж серій', 'rules_sale'], ['aukcion', 'Аукціон', 'rules_auction'], ['dostavka', 'Доставка й оплата', 'rules_delivery'], ['dani', 'Персональні дані', 'rules_data']].filter(function (x) { return T(x[2]); });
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
