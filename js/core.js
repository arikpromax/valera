/* ============================================================
   Значки: спільне для всіх сторінок.
   Тексти, серії й вироби приходять з адмінки (zn_content),
   залишки, ставки й покупець — живим станом (zn_state).
   ============================================================ */
(function () {
  'use strict';

  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var BASE = LOCAL ? '' : 'https://ortiatyxntdikaldepbp.supabase.co';
  var KEY = LOCAL ? 'local' : 'sb_publishable_UW1Z8ukEU1XWVCdQxIGkDw_firK4hpO'; // відкритий ключ: дані захищає база
  var SITE = 'znachky', CACHE = 'zn_content_1', TOKEN = 'zn_token';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var q = function (k) { return new URLSearchParams(location.search).get(k) || ''; };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* приватний режим */ } }
  };

  /* ---------- вигляд чисел і дат ---------- */
  var money = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₴'; };
  var price2 = function (n) { return n % 1 ? n.toFixed(2).replace('.', ',') + ' ₴' : money(n); };
  var plural = function (n, one, few, many) { var a = n % 10, b = n % 100; return n + ' ' + (a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && !(b >= 12 && b <= 14) ? few : many); };
  var pad = function (n, run) { return String(n).padStart(Math.max(3, String(Math.max((run || 1) - 1, 1)).length), '0'); };
  var kyiv = function (iso, o) { return new Intl.DateTimeFormat('uk-UA', Object.assign({ timeZone: 'Europe/Kyiv' }, o)).format(new Date(iso)); };
  var when = function (iso) { return kyiv(iso, { day: 'numeric', month: 'long' }) + ' о ' + kyiv(iso, { hour: '2-digit', minute: '2-digit' }); };
  var day = function (iso) { return kyiv(iso, { day: '2-digit', month: '2-digit', year: 'numeric' }); };
  var paras = function (t) { return String(t || '').split(/\n+/).filter(Boolean).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join(''); };
  // ## заголовок, - пункт списку
  var rich = function (t) {
    var out = '', list = false;
    String(t || '').split('\n').forEach(function (line) {
      var s = line.trim(), li = /^[-•]\s+/.test(s);
      if (list && !li) { out += '</ul>'; list = false; }
      if (!s) return;
      if (/^##\s*/.test(s)) out += '<h3>' + esc(s.replace(/^##\s*/, '')) + '</h3>';
      else if (li) { if (!list) { out += '<ul>'; list = true; } out += '<li>' + esc(s.replace(/^[-•]\s+/, '')) + '</li>'; }
      else out += '<p>' + esc(s) + '</p>';
    });
    return out + (list ? '</ul>' : '');
  };

  /* ---------- база ---------- */
  var ERR = {
    pick: 'Вибір номера зараз недоступний.', taken: 'Цей номер уже зайнятий або не продається. Оберіть інший.', code: 'Такого коду немає.',
    busy: 'Зараз дуже багато охочих, сервер не встиг відповісти. Спробуйте ще раз за кілька секунд.',
    net: 'Немає звʼязку. Перевірте інтернет і спробуйте ще раз.', auth: 'Спершу увійдіть у кабінет.', verify: 'Спершу підтвердьте особу в кабінеті.',
    blocked: 'Ваш профіль заблоковано для цієї дії. Напишіть нам, якщо це помилка.', soon: 'Ще не почалось.', closed: 'Продаж цього значка завершено.',
    soldout: 'Тираж розкуплено.', part: 'Першу партію розкуплено. Наступна буде пізніше.', later: 'Цей номер буде в другій партії.', already: 'Ви вже придбали цей значок.', series: 'Цей значок зараз купити не можна.',
    ended: 'Торги за цей номер уже завершились.', leader: 'Ваша ставка вже найвища.', high: 'Завелика сума. Перевірте, чи немає зайвих нулів.',
    login: 'Пошта або пароль не збігаються.', locked: 'Забагато спроб. Вхід відкриється за 15 хвилин.', exists: 'Профіль із такою поштою вже є. Увійдіть.',
    email: 'Перевірте електронну пошту.', password: 'Пароль має містити щонайменше 8 знаків.', phone: 'Вкажіть український номер, наприклад 067 123 45 67.',
    name: 'Вкажіть прізвище та імʼя.', ship: 'Вкажіть місто й відділення або адресу.', late: 'Це замовлення вже не можна змінити.', order: 'Замовлення не знайдено.',
    size: 'Вкажіть розмір у міліметрах.', pages: 'Вкажіть кількість сторінок.', meters: 'Вкажіть довжину різу в метрах. 0, якщо різати не треба.',
    opts: 'Оберіть варіант у кожній групі.', often: 'Забагато заявок за годину. Подзвоніть нам, будь ласка.', service: 'Цього виробу вже немає.', lot: 'Такого лота немає.',
    kep_pass: 'Пароль до ключа не підійшов. Перевірте розкладку й великі літери.',
    kep_key: 'Не вдалося прочитати файл ключа. Потрібен Key-6.dat або файл .jks, .pfx, .p12, .zs2, .pk8.',
    kep_cert: 'Не знайшли сертифікат цього ключа в надавача. Оберіть разом два файли, ключ і сертифікат (.cer), або спробуйте пізніше.',
    kep_load: 'Не завантажилась частина сайту, яка читає ключ. Оновіть сторінку й спробуйте ще раз.',
    kep_file: 'Це не схоже на підписаний файл. Підпишіть наш файл на id.gov.ua і додайте той, який сайт віддасть після підпису.',
    kep_other: 'Підписано інший файл. Завантажте файл із кодом ще раз і підпишіть саме його, не змінюючи.',
    kep_old: 'Код уже не діє. Почніть ще раз.', kep_many: 'У файлі кілька підписів. Потрібен один, ваш.',
    kep_algo: 'Це ключ міжнародного зразка. Потрібен КЕП за українським стандартом ДСТУ 4145.',
    kep_bad: 'Підпис не пройшов перевірку. Спробуйте ще раз.',
    kep_trust: 'Не вдалося підтвердити надавача цього ключа. Спробуйте інший КЕП або напишіть нам.',
    kep_revoked: 'Цей ключ скасовано. Потрібен чинний КЕП.', kep_expired: 'Строк дії цього ключа минув. Потрібен чинний КЕП.',
    kep_ocsp: 'Надавач вашого ключа зараз не відповів, чи ключ чинний. Спробуйте за кілька хвилин.',
    kep_seal: 'Це печатка організації. Потрібен ваш особистий ключ.', kep_tin: 'У сертифікаті немає податкового номера. Напишіть нам, підтвердимо особу вручну.',
    kep_taken: 'Цю людину вже підтверджено в іншому профілі. Увійдіть у нього або напишіть нам.', kep_done: 'Особу вже підтверджено.',
    kep_limit: 'Забагато спроб за сьогодні. Спробуйте завтра або напишіть нам.', kep_size: 'Файл завеликий. Потрібен саме наш файл із кодом після підпису.',
    kep_off: 'Підтвердження підписом зараз вимкнено.', kep_setup: 'Перевірка підпису тимчасово недоступна. Спробуйте пізніше або напишіть нам.'
  };
  var message = function (r) {
    if (r.error === 'low') return 'Найменша ставка зараз: ' + money(r.min) + '.';
    if (r.error === 'qty') return 'Вкажіть кількість, щонайменше ' + r.min + '.';
    return ERR[r.error] || 'Щось пішло не так. Спробуйте ще раз.';
  };
  var token = function () { return store.get(TOKEN); };
  // У хвилину старту сервер може не встигнути відповісти. Тоді пробуємо ще, з випадковою паузою,
  // щоб усі не прийшли знову разом. Лише те, що безпечно повторити: ставка чи заявка вдруге були б зайві
  var AGAIN = /^zn_(content|state|me|buy|leave)$/, BUSY = [429, 502, 503, 504, 520, 522, 524, 544];
  function api(fn, args, n) {
    n = n || 0;
    return fetch(BASE + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY }, body: JSON.stringify(args || {})
    }).then(function (r) {
      if (BUSY.indexOf(r.status) >= 0) {
        if (n > 3 || !AGAIN.test(fn)) return { ok: false, error: 'busy' };
        return new Promise(function (go) { setTimeout(go, (n + 1) * 700 + Math.random() * 1500); }).then(function () { return api(fn, args, n + 1); });
      }
      return r.json().then(function (j) { if (!r.ok) { console.error(fn, j); return { ok: false, error: 'server' }; } return j || { ok: false, error: 'server' }; });
    }).catch(function () { return { ok: false, error: 'net' }; });
  }
  // підпис перевіряє окрема функція: базі це не під силу
  function kepAsk(d) {
    return fetch(BASE + '/functions/v1/zn-kep', { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY }, body: JSON.stringify(Object.assign({ site: SITE, token: token() }, d)) })
      .then(function (r) { return r.status === 404 ? { ok: false, error: 'kep_setup' } : BUSY.indexOf(r.status) >= 0 ? { ok: false, error: 'busy' } : r.json(); })
      .catch(function () { return { ok: false, error: 'net' }; });
  }
  var b64 = function (u) { var s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
  var unb64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  var bytes = function (f) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(new Uint8Array(r.result)); }; r.onerror = no; r.readAsArrayBuffer(f); }); };
  function kep(file) {
    if (file.size > 400000) return Promise.resolve({ ok: false, error: 'kep_size' });
    return bytes(file).then(function (u) { return kepAsk({ file: b64(u) }); }, function () { return { ok: false, error: 'kep_file' }; });
  }
  // Файл ключа й пароль отримує лише kep.js: окремий потік браузера, у якому немає звернень до мережі.
  // На сервер ідуть номер ключа (за ним надавач віддає сертифікат) і готовий підпис під кодом профілю
  function kepKey(files, password, step) {
    var w = null, seen = {}, v = /\?v=\d+/.exec(document.querySelector('script[src*="core.js"]').src);
    var ask = function (d) {
      return new Promise(function (ok, no) {
        w.onmessage = function (e) { e.data.ok ? ok(e.data) : no(e.data.error); };
        w.onerror = function () { no('kep_load'); }; w.postMessage(d);
      });
    };
    var must = function (r) { if (!r.ok) throw r.error; return r; };
    if (files.some(function (f) { return f.size > 200000; })) return Promise.resolve({ ok: false, error: 'kep_key' });
    step('Відкриваємо ключ…');
    return Promise.all(files.map(bytes)).then(function (all) {
      w = new Worker('js/kep.js' + (v ? v[0] : ''));
      return ask({ do: 'open', password: password, files: all.map(function (u) { return { bytes: u }; }) });
    }).then(function (r) {
      seen = r; step('Перевіряємо ключ у надавача…'); return my('zn_kep_start').then(must);
    }).then(function (r) {
      seen.text = r.text; seen.at = Date.parse(r.now) || Date.now();
      return seen.ready ? { certs: [] } : kepAsk({ keys: seen.ids.slice(0, 4) }).then(must);
    }).then(function (r) {
      return ask({ do: 'sign', text: seen.text, at: seen.at, certs: r.certs.map(unb64) });
    }).then(function (r) { return kepAsk({ file: b64(r.file) }); })
      .catch(function (e) { return { ok: false, error: typeof e === 'string' ? e : 'kep_load' }; })
      .then(function (r) { if (w) w.terminate(); return r; }); // разом із потоком зникає й ключ
  }
  // більшість функцій однакові: сайт і токен покупця
  var my = function (fn, args) { return api(fn, Object.assign({ p_slug: SITE, p_token: token() }, args)); };

  /* ---------- наповнення й живий стан ---------- */
  var Z = window.Z = { texts: {}, items: [], state: null, skew: 0 };
  var T = function (k) { return Z.texts[k] || ''; };
  var list = function (c) { return Z.items.filter(function (i) { return i.c === c; }); };
  var on = function (v) { return v === true || v === 'true'; };
  var now = function () { return Date.now() + Z.skew; };

  function takeContent(j) {
    Z.texts = j.texts || {}; Z.items = (j.items || []).map(function (i) { i.extra = i.extra || {}; return i; });
  }
  function takeState(j) {
    if (!j.ok) return false;
    var was = (Z.state && Z.state.series) || [];
    Z.state = j; Z.skew = new Date(j.now).getTime() - Date.now();
    if (token() && !j.me) store.set(TOKEN, null); // сесія закінчилась
    // стояв у черзі, а тепер ні: підійшла черга або все вже оплачено
    j.series.forEach(function (n) {
      var p = was.find(function (x) { return x.id === n.id; }); if (!p || !p.queue || n.queue) return;
      if (n.mine) { document.title = 'Ваша черга підійшла!'; say('Ваша черга підійшла! Значок відкладено для вас, лишилось оплатити.'); }
      else if (!n.unpaid) say('Усі значки оплачено, чергу закрито.' + (n.open < n.run ? ' Далі буде друга партія.' : ''));
    });
    return true;
  }
  var liveOf = function (id) { return ((Z.state && Z.state.series) || []).find(function (s) { return s.id === id; }) || null; };
  var lotsOf = function (id) { return ((Z.state && Z.state.lots) || []).filter(function (l) { return !id || l.series === id; }); };
  var isOpen = function (l) { return l.status === 'open' && new Date(l.ends_at) > now(); };
  // значок для показу: картка з адмінки + живий залишок. Серія, до якої він належить, — x.theme
  function seriesAll() {
    return list('series').map(function (i) {
      var l = liveOf(i.id) || {}, s = { id: i.id, title: i.title, text: i.text, image: i.image, x: i.extra, run: l.run || 0, total: l.total || 0, left: l.left || 0, price: l.price || 0, starts: l.starts_at, mine: l.mine, lots: l.lots || 0,
        hold: l.hold || null, unpaid: l.unpaid || 0, waiting: l.waiting || 0, queue: l.queue || null, // hold: до якого часу чекаємо оплату; queue: місце покупця в черзі
        part: l.part || l.run || 0, part2: l.part2_at || null, open: l.open || l.run || 0, // партії: перша — № 1…part, решта з part2; open: по який номер продаємо зараз
        set: on(i.extra.set), keep: l.keep || null, pre: String(i.extra.preorder || '').trim() }; // set: повний набір серії, keep: постійний номер покупця
      if (s.open < s.run && s.part2 && new Date(s.part2) <= now()) { s.left += s.run - s.open; s.total += s.run - s.open; s.open = s.run; } // друга партія щойно відкрилась, точний залишок база дасть за мить
      s.more = s.open < s.run;
      s.state = l.closed ? 'closed' : s.set ? 'set' : !s.starts ? 'plan' : new Date(s.starts) > now() ? 'soon' : s.queue ? 'queue' : s.left < 1 ? (s.unpaid ? 'queue' : s.more ? 'next' : 'sold') : 'open';
      return s;
    });
  }

  var loop = { ms: 20000, fn: null, timer: 0 };
  function refresh() { return my('zn_state').then(function (j) { if (takeState(j)) { header(); if (loop.fn) loop.fn(); } return j; }); }
  // хто стоїть у черзі, той дізнається про свій значок, навіть якщо вкладка у фоні
  var inQueue = function () { return ((Z.state && Z.state.series) || []).some(function (s) { return s.queue; }); };
  function tickState() {
    clearTimeout(loop.timer);
    loop.timer = setTimeout(function () { (document.hidden && !inQueue() ? Promise.resolve() : refresh()).then(tickState); }, typeof loop.ms === 'function' ? loop.ms() : loop.ms);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Z.state) refresh(); });

  /* ---------- зворотний відлік: <time data-until="…"> ---------- */
  function left(ms) {
    if (ms <= 0) return 'завершено';
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), p = function (n) { return String(n).padStart(2, '0'); };
    return d ? d + ' д ' + h + ' год' : (h ? h + ':' + p(m) : m) + ':' + p(s % 60);
  }
  function tick() {
    $$('time[data-until]').forEach(function (t) {
      var ms = new Date(t.dataset.until) - now(), s = left(ms);
      if (t.textContent !== s) t.textContent = s;
      t.classList.toggle('hot', ms > 0 && ms < 300000);
      if (ms <= 0 && !t.dataset.over) { // кнопка відкривається одразу, а базу питаємо не всі в ту саму мить
        t.dataset.over = '1'; if (loop.fn) setTimeout(loop.fn, 50); setTimeout(refresh, 700 + Math.random() * 2500);
      }
    });
  }
  setInterval(tick, 1000);
  var until = function (iso) { return '<time data-until="' + esc(iso) + '" datetime="' + esc(iso) + '">' + left(new Date(iso) - now()) + '</time>'; };

  /* ---------- значки інтерфейсу й заглушка ---------- */
  var ICON = {
    user: '<circle cx="12" cy="8" r="4.500"/><path d="M3.500 21c.5-4.600 3.700-7 8.500-7s8 2.400 8.500 7z"/>', menu: '<path d="M3 7h18M3 12h18M3 17h18"/>', x: '<path d="M5 5l14 14M19 5L5 19"/>',
    search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>', cart: '<path d="M2 4h3l2.600 11.500h11L21 7.500H6"/><circle cx="9" cy="19.500" r="1.600"/><circle cx="17" cy="19.500" r="1.600"/>', down: '<path d="M6 9.500l6 6 6-6"/>',
    arrow: '<path d="M4 12h15M14 7l5 5-5 5"/>', check: '<path d="M4 12.500l5 5L20 6.500"/>', clip: '<path d="M20 11.500l-8.300 8.300a5 5 0 01-7.100-7.100l8.700-8.700a3.400 3.400 0 014.800 4.800l-8.600 8.600a1.700 1.700 0 01-2.400-2.400l7.700-7.700"/>',
    photo: '<rect x="3" y="5" width="18" height="14" rx="1"/><circle cx="8.500" cy="10" r="1.600"/><path d="M3.500 17.500l5-4.500 3.500 3 4-4.500 4.500 4.500"/>',
    shield: '<path d="M12 2.500c2.600 1.700 5.300 2.500 8.500 2.700v6.300c0 5-3.500 8.300-8.500 10-5-1.700-8.500-5-8.500-10V5.200c3.200-.2 5.900-1 8.500-2.700z"/><path d="M8 12l3 3 5.200-5.800"/>', card: '<rect x="2" y="5" width="20" height="14" rx="1.500"/><path d="M2 9.500h20M5.500 15h4M15 15h3.500"/>',
    truck: '<path d="M4.500 17H3V6h12v11H9.500M15 9.500h3.800l2.700 3.500v4h-2M14.500 17H15"/><circle cx="7" cy="17.500" r="2"/><circle cx="17.500" cy="17.500" r="2"/><path d="M1 9h4M1 12h3"/>', award: '<circle cx="12" cy="9" r="6"/><path d="M8.500 14L7 21.500l5-2.500 5 2.500-1.500-7.500"/>',
    gavel: '<g transform="translate(9.400 8.400) rotate(-45)"><path d="M-3.600-2.600h7.200v5.200h-7.200z"/><path d="M-5.900-3.900h2.300v7.800h-2.300zM3.600-3.900h2.300v7.800h-2.300z" fill="currentColor"/><path d="M-1.100 2.600h2.200v11.200a1.100 1.100 0 01-2.200 0z"/></g><path d="M2.500 21.500h11M4.500 18.700h7"/>',
    pen: '<path d="M3.500 20.500l1.800-7.200L14 5.800l4.200 4.200-7.500 8.700zM3.500 20.500l6-6M14 5.800l2-2.600 5 5-2.800 1.800"/><circle cx="10.500" cy="13.500" r="1.300"/>',
    printer: '<path d="M7 8V3h10v5M7 17H4a1.500 1.500 0 01-1.500-1.500v-6A1.500 1.500 0 014 8h16a1.500 1.500 0 011.500 1.500v6A1.500 1.500 0 0120 17h-3"/><path d="M7 13.500h10V21H7zM17.500 10.800h1"/>',
    filter: '<path d="M3 6.500h18M6.500 12h11M10 17.500h4"/>',
    home: '<path d="M3 11.500L12 4l9 7.500M5.500 9.500V20h4.500v-6h4v6h4.500V9.500"/>',
    box: '<path d="M3 7.500L12 3l9 4.500v9L12 21l-9-4.500zM3 7.500l9 4.500 9-4.500M12 12v9"/>', chat: '<path d="M3 5h18v12H10l-5 4v-4H3z"/>'
  };
  var icon = function (n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + (ICON[n] || ICON.check) + '</svg>'; };
  // фото з адмінки, а поки його немає — біла заглушка
  var pic = function (src, alt) { return src ? '<img class="pic" src="' + esc(src) + '" alt="' + esc(alt || '') + '" loading="lazy">' : '<span class="pic ph">' + icon('photo') + '</span>'; };

  /* ---------- спільні шматки сторінок ---------- */
  var lotUrl = function (l) { return 'seriia.html?id=' + l.series + '&lot=' + l.id; }, serUrl = function (s) { return 'seriia.html?id=' + s.id; };
  var LOT = { won: 'Торги завершено, чекаємо оплату', sold: 'Продано', unsold: 'Не продано' };
  // номер так, як він стоїть на звороті значка: 010 / 300
  var no = function (n, run) { return pad(n, run) + ' / ' + run; };
  var tag = function (n, run, big) { return '<span class="tag' + (big ? ' tag--big' : '') + '"><b>' + (n ? pad(n, run) : '?') + '</b>' + (n ? '<small>/ ' + run + '</small>' : '') + '</span>'; };
  function lotCard(l, run, title) {
    var live = isOpen(l), soon = live && new Date(l.starts_at) > now();
    return '<a class="lot' + (live ? '' : ' lot--over') + (l.lead && live ? ' lot--lead' : '') + '" href="' + lotUrl(l) + '">' +
      tag(l.num, run) +
      (title ? '<span class="lot__ser">' + esc(title) + '</span>' : '') +
      '<span class="lot__price">' + money(l.price || l.start) + '</span>' +
      '<span class="lot__sub">' + (l.bids ? plural(l.bids, 'ставка', 'ставки', 'ставок') : 'Без ставок') + '</span>' +
      '<span class="lot__end">' + (soon ? 'Старт ' + when(l.starts_at) : live ? until(l.ends_at) : LOT[l.status] || 'Підбиваємо підсумок') + '</span>' +
      (live && l.lead ? '<span class="lot__flag">Ваша ставка найвища</span>' : live && l.joined ? '<span class="lot__flag lot__flag--out">Вашу ставку перебили</span>' : '') + '</a>';
  }
  function say(text, bad) {
    var t = $('.toast') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toast' }));
    t.setAttribute('role', 'status'); t.textContent = text; t.classList.toggle('toast--bad', !!bad); t.classList.add('on');
    clearTimeout(say.t); say.t = setTimeout(function () { t.classList.remove('on'); }, 5000);
  }
  // запит підтвердження; повертає Promise<boolean>
  function ask(title, text, yes) {
    var d = document.createElement('dialog'); d.className = 'ask';
    d.innerHTML = '<form method="dialog"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p><div class="ask__btns"><button class="btn" value="1">' + esc(yes) + '</button><button class="btn btn--line" value="">Ні, повернутись</button></div></form>';
    document.body.appendChild(d); d.showModal();
    return new Promise(function (done) { d.addEventListener('close', function () { done(d.returnValue === '1'); d.remove(); }); });
  }
  var login = function () { location.href = 'kabinet.html?back=' + encodeURIComponent(location.pathname.split('/').pop() + location.search); };

  // чоловічок: контур у гостя, червоний до підтвердження особи, зелений після
  function whoAmI() {
    var me = Z.state && Z.state.me; if (!me) return { cls: '', name: '', tip: 'Увійти' };
    var full = [me.first, me.last].filter(Boolean).join(' '), ok = me.verified ? 'особу підтверджено' : 'особу ще не підтверджено';
    return { cls: me.verified ? ' me--ok' : ' me--no', first: me.first, name: full.length > 18 ? me.first + ' ' + me.last.charAt(0) + '.' : full || 'Профіль', tip: (full ? full + ', ' : 'Кабінет, ') + ok };
  }
  var tel = function (p) { return 'tel:+' + String(p).replace(/\D/g, '').replace(/^0/, '380'); };
  function header() {
    var h = $('#top'), page = document.body.dataset.nav || '', me = Z.state && Z.state.me, w = whoAmI(), svc = list('services');
    var item = function (p, name, sub) {
      return '<li class="' + (sub.length ? 'has' : '') + '"><a href="' + p + '.html"' + (p === page ? ' aria-current="page"' : '') + '>' + name + (sub.length ? icon('down') : '') + '</a>' +
        (sub.length ? '<ul>' + sub.map(function (s) { return '<li><a href="' + s[0] + '">' + esc(s[1]) + '</a></li>'; }).join('') + '</ul>' : '') + '</li>';
    };
    var html = '<div class="wrap top"><a class="logo" href="index.html"><img src="img/logo__luterra_sign.png" width="810" height="223" alt="' + esc(T('brand') || 'Luterra') + '"></a>' +
      '<nav class="nav" id="nav" aria-label="Розділи"><ul>' + item('index', 'Головна', []) + item('aukcion', 'Аукціон', []) +
      item('vyroby', 'Вироби', svc.map(function (s) { return ['vyrib.html?id=' + s.id, s.title]; })) + item('pro-nas', 'Про нас', []) + '</ul></nav>' +
      '<form class="search" action="index.html" role="search"><input name="q" type="search" placeholder="Пошук..." aria-label="Пошук" value="' + esc(document.body.dataset.page === 'home' ? q('q') : '') + '"><button aria-label="Шукати">' + icon('search') + '</button></form>' +
      '<div class="tools' + (me ? ' tools--in' : '') + '"><button class="find" type="button" aria-label="Пошук" aria-expanded="false">' + icon('search') + '</button><a class="tools__me' + w.cls + '" href="kabinet.html#profil" aria-label="' + esc(w.tip) + '" title="' + esc(w.tip) + '">' + icon('user') + (me ? '<span>' + esc(w.name) + '</span>' : '') + '</a>' +
      '<a href="kabinet.html#zamovlennia" aria-label="Мої замовлення" title="Мої замовлення">' + icon('cart') + (me && me.wait ? '<b>' + me.wait + '</b>' : '') + '</a>' +
      '<button class="burger" type="button" aria-label="Меню" aria-controls="nav" aria-expanded="false">' + icon('menu') + '</button></div></div>';
    bar();
    if (h.dataset.html === html) return; // не перемальовуємо щоразу: меню не закривається саме
    if (h.contains(document.activeElement) && document.activeElement.name === 'q') return; // людина друкує в пошуку
    h.dataset.html = html; h.innerHTML = html; document.body.classList.remove('menu', 'finding');
    $('.find', h).addEventListener('click', function () {
      var o = document.body.classList.toggle('finding'); this.setAttribute('aria-expanded', o); this.innerHTML = icon(o ? 'x' : 'search'); if (o) $('.search input', h).focus();
    });
    $('.burger', h).addEventListener('click', function () {
      var o = document.body.classList.toggle('menu'); this.setAttribute('aria-expanded', o); this.innerHTML = icon(o ? 'x' : 'menu');
    });
  }
  // нижнє меню: лише на телефоні
  function bar() {
    var p = document.body.dataset.page, n = document.body.dataset.nav, b = $('#bar') || document.body.appendChild(Object.assign(document.createElement('nav'), { id: 'bar' }));
    var cur = p === 'kabinet' || p === 'zamovlennia' ? 'kabinet' : n;
    b.setAttribute('aria-label', 'Швидке меню');
    var w = whoAmI(), html = [['index', 'Головна', 'home'], ['aukcion', 'Аукціон', 'gavel'], ['vyroby', 'Вироби', 'pen'], ['kabinet', 'Профіль', 'user']].map(function (i) {
      var my = i[0] === 'kabinet' && w.cls;
      return '<a href="' + i[0] + '.html"' + (i[0] === cur ? ' aria-current="page"' : '') + (my ? ' class="' + w.cls.trim() + '" aria-label="' + esc(w.tip) + '"' : '') + '>' + icon(i[2]) + '<span>' + (my && w.first ? esc(w.first) : i[1]) + '</span></a>';
    }).join('');
    if (b.dataset.html !== html) { b.dataset.html = html; b.innerHTML = html; }
  }
  function footer() {
    var soc = [['telegram', 'Telegram'], ['viber', 'Viber'], ['instagram', 'Instagram']].filter(function (s) { return /^(https?|viber):/.test(T(s[0])); });
    $('#foot').innerHTML = '<div class="wrap foot"><div><a class="logo" href="index.html"><img src="img/logo__luterra_sign.png" width="810" height="223" alt="' + esc(T('brand')) + '" loading="lazy"></a>' +
      (T('phone') ? '<a class="foot__tel" href="' + tel(T('phone')) + '">' + esc(T('phone')) + '</a>' : '') + (T('hours') ? '<p>' + esc(T('hours')) + '</p>' : '') + (T('email') ? '<a href="mailto:' + esc(T('email')) + '">' + esc(T('email')) + '</a>' : '') + '</div>' +
      '<nav aria-label="Нижнє меню"><a href="index.html">Головна</a><a href="aukcion.html">Аукціон</a><a href="vyroby.html">Вироби</a><a href="pro-nas.html">Про нас</a></nav>' +
      '<nav aria-label="Документи"><a href="umovy.html#prodazh">Правила продажу</a><a href="umovy.html#aukcion">Правила аукціону</a><a href="umovy.html#dostavka">Доставка й оплата</a><a href="umovy.html#dani">Персональні дані</a><a href="perevirka.html">Перевірка справжності</a></nav>' +
      '<div>' + soc.map(function (s) { return '<a href="' + esc(T(s[0])) + '" rel="noopener">' + s[1] + '</a>'; }).join('') + (T('address') ? '<p>' + esc(T('address')) + '</p>' : '') + (T('seller') ? '<div class="foot__seller">' + paras(T('seller')) + '</div>' : '') + '</div></div>';
  }

  /* ---------- запуск сторінки ----------
     page.draw() малює раз, page.live() оновлює те, що змінюється */
  function start(page) {
    loop.ms = page.every || 20000;
    var cached = null; try { cached = JSON.parse(store.get(CACHE)); } catch (e) { /* зіпсований кеш */ }
    if (cached) { takeContent(cached); header(); footer(); }
    Promise.all([api('zn_content', { p_slug: SITE }), my('zn_state')]).then(function (r) {
      if (!r[0].ok || !takeState(r[1])) {
        $('#page').innerHTML = '<div class="wrap empty"><h1>Сторінка не завантажилась</h1><p>' + esc(r[0].ok ? message(r[1]) : message(r[0])) + '</p><button class="btn" type="button">Спробувати ще раз</button></div>'; $('#page button').addEventListener('click', function () { location.reload(); }); return;
      }
      takeContent(r[0]); store.set(CACHE, JSON.stringify({ texts: r[0].texts, items: [] }));
      header(); footer();
      var name = page.title ? page.title() : ''; if (name) document.title = name + ' | ' + T('brand'); // головна лишає свою назву з HTML
      page.draw($('#page')); loop.fn = page.live ? page.live.bind(page) : null; if (page.live) page.live(); tick(); tickState();
      if (location.hash) { var h = document.getElementById(location.hash.slice(1)); if (h) h.scrollIntoView({ behavior: 'instant' }); }
    });
  }

  Object.assign(Z, { $: $, $$: $$, esc: esc, q: q, money: money, price2: price2, plural: plural, pad: pad, when: when, day: day, paras: paras, rich: rich, api: api, my: my, kep: kep, kepKey: kepKey, BASE: BASE, KEY: KEY,
    message: message, token: token, setToken: function (t) { store.set(TOKEN, t); }, T: T, list: list, on: on, now: now, seriesAll: seriesAll, lotsOf: lotsOf, isOpen: isOpen, until: until, left: left, tick: tick,
    icon: icon, pic: pic, lotCard: lotCard, tag: tag, no: no, LOT: LOT, lotUrl: lotUrl, serUrl: serUrl, say: say, ask: ask, login: login, refresh: refresh, start: start, tel: tel });
})();
