/* ============================================================
   Адреса доставки: область → місто → відділення чи поштомат.
   Міста лежать у data/np, по файлу на область (оновити: node dev/np-cities.mjs).
   Відділення питаємо в Нової пошти наживо: довідник відкритий, ключ не потрібен.
   ============================================================ */
(function () {
  'use strict';
  var Z = window.Z, $ = Z.$, esc = Z.esc, icon = Z.icon;
  var VER = (document.currentScript.src.split('?')[1] || '');
  // порядок = номер файлу в data/np
  var AREAS = ['Вінницька', 'Волинська', 'Дніпропетровська', 'Донецька', 'Житомирська', 'Закарпатська', 'Запорізька', 'Івано-Франківська', 'Київська', 'Кіровоградська', 'Луганська', 'Львівська', 'Миколаївська', 'Одеська', 'Полтавська', 'Рівненська', 'Сумська', 'Тернопільська', 'Харківська', 'Херсонська', 'Хмельницька', 'Черкаська', 'Чернівецька', 'Чернігівська'];
  var TYPES = { branch: ['841339c7-591a-42e2-8233-7a0a00f0ed6f', '9a68df70-0267-42a8-bb5c-37f427e36ee4'], locker: ['f9316480-5f2d-425d-bc2c-ac7cd29decf0'] }; // поштові й вантажні; поштомати
  var PAGE = 500, FULL = 3; // більше сторінок не вантажимо (Київ: 7 тисяч поштоматів), там шукає сама Нова пошта

  /* ---------- довідники ---------- */
  function ask(props, last) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 12000);
    return fetch('https://api.novaposhta.ua/v2.0/json/', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ apiKey: '', modelName: 'AddressGeneral', calledMethod: 'getWarehouses', methodProperties: Object.assign({ Limit: String(PAGE), Page: '1', Language: 'UA' }, props) })
    }).then(function (r) { return r.json(); }).then(function (j) {
      clearTimeout(t); if (!j.success) throw new Error((j.errors || []).join(', ')); return { list: j.data || [], total: (j.info || {}).totalCount || 0 };
    }).catch(function (e) { clearTimeout(t); if (last) throw e; return ask(props, true); });
  }
  var memo = {}, once = function (key, run) { return memo[key] || (memo[key] = run().catch(function (e) { delete memo[key]; throw e; })); };

  function cities(area) {
    var n = AREAS.indexOf(area);
    return once('c' + n, function () {
      return fetch('data/np/' + n + '.json?' + VER).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (a) { return a.map(function (c) { return { t: c[0], ref: c[1], s: c[2] || '' }; }); });
    });
  }
  var NAME = /^[^:№]*?(?:відділення|пункт|поштомат)[^:№(]*(?=[№(:])(?:№\s*\d+)?\s*(?:\([^)]*кг[^)]*\))?\s*(?:№\s*\d+)?\s*[:,]?\s*/i;
  // «Відділення №3 (до 30 кг на одне місце): вул. Слобожанська,13» → «№3: вул. Слобожанська, 13»
  function points(list) {
    return list.filter(function (w) { return w.WarehouseStatus === 'Working' && w.DenyToSelect !== '1' && !/закритого типу|фулфілмент|\(приватний\)|^склад/i.test(w.Description); }).map(function (w) {
      var only = /тільки для (мешканців|співробітників|працівників)/i.exec(w.Description);
      var t = w.Description.replace(NAME, '').replace(/\s*\(тільки для мешканців\)/i, '').replace(/,(?=\S)/g, ', ');
      return { t: '№' + w.Number + ': ' + t, n: Number(w.Number) || 0, only: !!only, s: !only ? '' : /мешк/i.test(only[1]) ? 'Лише для мешканців будинку' : 'Лише для працівників' };
    }).sort(function (a, b) { return a.only - b.only || a.n - b.n; });
  }
  function branches(ref, to) {
    return once(ref + to, function () {
      return Promise.all(TYPES[to].map(function (type) {
        var page = function (n) { return ask({ CityRef: ref, TypeOfWarehouseRef: type, Page: String(n) }); };
        return page(1).then(function (one) {
          var n = Math.ceil(one.total / PAGE), rest = []; if (n > FULL) return { list: one.list, total: one.total, part: true };
          for (var i = 2; i <= n; i++) rest.push(page(i));
          return Promise.all(rest).then(function (more) { return { list: more.reduce(function (a, m) { return a.concat(m.list); }, one.list), total: one.total }; });
        });
      })).then(function (r) {
        var out = points(r.reduce(function (a, x) { return a.concat(x.list); }, [])); if (r.some(function (x) { return x.part; })) out.total = r.reduce(function (n, x) { return n + x.total; }, 0);
        return out;
      });
    });
  }
  // у великому місті шукає Нова пошта: вона розуміє або номер, або одне слово, решту відсіває список
  function search(ref, to, text) {
    var w = words(text), num = w.length === 1 && /^\d+$/.test(w[0]), word = w.filter(function (x) { return !/^\d/.test(x); }).sort(function (a, b) { return b.length - a.length; })[0];
    if (!num && !word) return Promise.resolve([]);
    return Promise.all(TYPES[to].map(function (type) { return ask(Object.assign({ CityRef: ref, TypeOfWarehouseRef: type }, num ? { WarehouseId: w[0] } : { FindByString: word })); }))
      .then(function (r) { return points(r.reduce(function (a, x) { return a.concat(x.list); }, [])); });
  }

  /* ---------- поле зі списком: торкнулись — увесь перелік, друкуєте — лишається потрібне ---------- */
  function norm(t) { return String(t).toLowerCase().replace(/[’'ʼ`´"«»]/g, '').replace(/[^0-9a-zа-яіїєґ/-]+/g, ' ').trim(); }
  function words(t) { var n = norm(t); return n ? n.split(' ') : []; }
  function match(items, text) {
    var w = words(text), q = w.join(' '); if (!q) return items;
    var rank = function (i) { var n = norm(i.t); return n === q || n.indexOf(q + ' ') === 0 ? 0 : n.indexOf(q) === 0 ? 1 : (' ' + n).indexOf(' ' + q) >= 0 ? 2 : 3; };
    return items.filter(function (i) { var n = ' ' + norm(i.t); return w.every(function (x) { return n.indexOf(/^\d/.test(x) ? ' ' + x : x) >= 0; }); }) // «72» — це будинок 72, а не поштомат 47722
      .map(function (i, k) { return [rank(i), k, i]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
  }
  var uid = 0;
  function field(name, label, hint, off) {
    var id = 'dd' + (++uid);
    return '<div class="fld dd" data-dd="' + name + '"><label for="' + id + '">' + label + '</label><div class="dd__f"><input id="' + id + '" name="' + name + '" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="' + id + 'l" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + hint + '"' + (off ? ' disabled' : '') + '>' + icon('down') + '</div>' +
      '<ul class="dd__l" id="' + id + 'l" role="listbox" aria-label="' + label + '" hidden></ul></div>';
  }
  // o: { value, load() → [{t, s}], find(text) для неповного переліку, pick(item) }
  function combo(box, o) {
    var inp = $('input', box), ul = $('ul', box), items = null, cur = o.value || '', open = false, typed = false, seen = [], at = -1, timer = 0, turn = 0;
    inp.value = cur;
    var note = function (t) { return '<li class="dd__m">' + esc(t) + '</li>'; };
    var mark = function (i) {
      at = i; Array.prototype.forEach.call(ul.querySelectorAll('[role=option]'), function (li, k) { li.classList.toggle('on', k === i); if (k === i) li.scrollIntoView({ block: 'nearest' }); });
      if (i < 0) inp.removeAttribute('aria-activedescendant'); else inp.setAttribute('aria-activedescendant', ul.id + i);
    };
    var draw = function (hit, tail) {
      seen = hit.slice(0, 150); at = -1;
      ul.innerHTML = seen.map(function (i, k) { return '<li role="option" id="' + ul.id + k + '" data-i="' + k + '" aria-selected="' + (i.t === cur) + '">' + esc(i.t) + (i.s ? '<small>' + esc(i.s) + '</small>' : '') + '</li>'; }).join('') +
        (tail ? note(tail) : hit.length > seen.length ? note('Ще ' + (hit.length - seen.length) + '. Введіть кілька літер, щоб знайти швидше.') : hit.length ? '' : note(typed ? 'Нічого не знайшли. Перевірте назву або впишіть адресу вручну.' : 'Тут таких немає.'));
      ul.scrollTop = 0; if (typed && seen.length) mark(0); else inp.removeAttribute('aria-activedescendant');
    };
    var paint = function () {
      if (!open) return; clearTimeout(timer);
      if (!items) { seen = []; ul.innerHTML = note('Завантажуємо перелік…'); return; }
      var text = typed ? inp.value : '';
      if (!items.total || !text.trim()) { draw(match(items, text), items.total && 'Усього ' + items.total + '. Введіть вулицю або номер.'); return; }
      var my = ++turn; seen = []; ul.innerHTML = note('Шукаємо…');
      timer = setTimeout(function () { o.find(text).then(function (r) { if (my === turn && open) draw(match(r, text)); }, function () { if (my === turn && open) fail(); }); }, 350);
    };
    var fail = function () { seen = []; ul.innerHTML = note('Нова пошта зараз не відповідає. Спробуйте ще раз або впишіть адресу вручну.'); };
    var show = function () {
      if (open || inp.disabled) return;
      open = true; typed = false; box.classList.add('is-open'); ul.hidden = false; inp.setAttribute('aria-expanded', 'true'); inp.select();
      paint();
      if (!items) o.load().then(function (r) { items = r; paint(); }, function () { if (open) fail(); });
      if (window.innerWidth <= 700) box.scrollIntoView({ block: 'start', behavior: 'smooth' }); // інакше перелік ховається під клавіатурою
    };
    var shut = function () { if (!open) return; open = false; turn++; clearTimeout(timer); box.classList.remove('is-open'); ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); inp.value = cur; };
    var take = function (i) { cur = i.t; shut(); o.pick(i); };
    inp.addEventListener('focus', show); inp.addEventListener('click', show); inp.addEventListener('blur', shut);
    inp.addEventListener('input', function () { if (!open) show(); typed = true; paint(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (open) { e.preventDefault(); shut(); } return; }
      if (e.key === 'Enter') { if (open) { e.preventDefault(); if (seen[at]) take(seen[at]); } return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); if (!open) return show();
      if (seen.length) mark((at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + seen.length) % seen.length);
    });
    ul.addEventListener('mousedown', function (e) { e.preventDefault(); }); // фокус лишається в полі
    ul.addEventListener('click', function (e) { var li = e.target.closest('[data-i]'); if (li) take(seen[li.dataset.i]); });
    $('.ic', box).addEventListener('mousedown', function (e) { e.preventDefault(); if (open) inp.blur(); else inp.focus(); });
  }

  /* ---------- сама адреса ---------- */
  // «Ковель, Волинська обл.» ↔ область і місто; Київ пишемо без області
  function split(text) {
    var m = /^(.+), (\S+) обл\.$/.exec(text || ''); if (text === 'Київ') return { area: 'Київська', city: 'Київ' };
    return m && AREAS.indexOf(m[2]) >= 0 ? { area: m[2], city: m[1] } : { area: '', city: '' };
  }
  function join(a) { return !a.city ? '' : a.city === 'Київ' ? 'Київ' : a.city + ', ' + a.area + ' обл.'; }

  Z.where = function (box, sh) {
    var a = split(sh.city), hand = !!sh.city && !a.city, text = hand ? sh.city : '', by = sh.by || 'np', to = sh.to || 'branch', place = {};
    place[by + to] = sh.place || '';
    var line = function (name, label, v) { return '<label class="fld">' + label + '<input name="' + name + '" value="' + esc(v) + '"></label>'; };
    function draw(next) {
      var lists = by === 'np' && to !== 'door' && !hand, key = by + to;
      var label = to === 'door' ? 'Вулиця, будинок, квартира' : by === 'up' ? 'Індекс відділення' : hand ? (to === 'locker' ? 'Номер поштомата' : 'Номер відділення') : to === 'locker' ? 'Поштомат' : 'Відділення';
      box.innerHTML = (hand ? '<div class="two">' + line('city', 'Місто або село', text) + line('place', label, place[key] || '') + '</div>' :
        '<div class="two">' + field('area', 'Область', 'Оберіть область') + field('city', 'Місто або село', a.area ? 'Оберіть місто або село' : 'Спершу оберіть область', !a.area) + '</div>' +
        (lists ? field('place', label, a.city ? (to === 'locker' ? 'Оберіть поштомат' : 'Оберіть відділення') : 'Спершу оберіть місто', !a.city) : line('place', label, place[key] || ''))) +
        '<p class="where__h"><button type="button" class="link">' + (hand ? 'Обрати зі списку' : 'Немає у списку? Вписати вручну') + '</button></p>';
      $('.where__h button', box).addEventListener('click', function () { if (!hand) text = join(a); hand = !hand; place = {}; draw(hand ? 'city' : 'area'); });
      if (hand) $('[name=city]', box).addEventListener('input', function () { text = this.value; });
      else {
        combo($('[data-dd=area]', box), {
          value: a.area && title(a.area), load: function () { return Promise.resolve(AREAS.map(function (n) { return { t: title(n), v: n }; })); },
          pick: function (i) { if (i.v !== a.area) { a = { area: i.v, city: '' }; place = {}; } draw('city'); }
        });
        if (a.area) {
          cities(a.area).catch(function () { /* скаже саме поле, коли його відкриють */ });
          combo($('[data-dd=city]', box), { value: a.city, load: function () { return cities(a.area); }, pick: function (i) { if (i.ref !== a.ref) { if (i.t !== a.city) place = {}; a.city = i.t; a.ref = i.ref; } draw('place'); } });
        }
        if (lists && a.city) {
          var ref = function () { return a.ref ? Promise.resolve(a.ref) : cities(a.area).then(function (l) { var c = l.find(function (x) { return x.t === a.city; }); if (!c) throw new Error('city'); return c.ref; }); };
          combo($('[data-dd=place]', box), {
            value: place[key], load: function () { return ref().then(function (r) { return branches(r, to); }); },
            find: function (t) { return ref().then(function (r) { return search(r, to, t); }); }, pick: function (i) { place[key] = i.t; }
          });
        }
      }
      if (hand || !lists) $('[name=place]', box).addEventListener('input', function () { place[key] = this.value; });
      if (next) $('[name=' + next + ']', box).focus();
    }
    draw();
    return {
      kind: function (b, t) { if (b !== by || t !== to) { by = b; to = t; draw(); } },
      read: function () { return { city: hand ? text : join(a), place: place[by + to] || '' }; },
      focus: function () { var i = $('input:not([disabled])', box); if (i) i.focus({ preventScroll: true }); }
    };
  };
  function title(n) { return n === 'Київська' ? 'Київ і Київська область' : n + ' область'; }
})();
