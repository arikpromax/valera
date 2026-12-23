/* Порожні сторінки сайту: відрізняються лише назвою й описом. Після правок: node dev/pages.mjs */
import fs from 'node:fs';
// У кабінеті вводять пароль до КЕП: сторінці дозволено виконувати лише власні файли й говорити лише з нашою базою та довідником Нової пошти
const API = 'https://ortiatyxntdikaldepbp.supabase.co';
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self' ${API} https://api.novaposhta.ua; img-src 'self' data: blob: ${API}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; form-action 'self'">`;
const V = 27; // підняти після змін у css чи js, щоб браузери взяли свіже
// адреса для прев'ю посилань у Telegram і Viber: картинка має бути з повною адресою.
// Коли запрацює sign.luterra.net, поміняти тут і перезапустити.
const BASE = 'https://arikpromax.github.io/valera/';
const P = [
  ['index', 'home', 'index', 'Luterra Sign — колекційні номерні значки з бронзи', 'Колекційні значки з бронзи обмеженими серіями, кожен зі своїм номером: один в одні руки, аукціон красивих номерів, перевірка справжності за QR. Значки на замовлення, друк і лазер.'],
  ['seriia', 'seriia', 'index', 'Колекційний значок', 'Значок з індивідуальним номером: характеристики, залишок тиражу й торги за номери.'],
  ['aukcion', 'aukcion', 'aukcion', 'Аукціон номерів', 'Торги за красиві номери колекційних значків: 001, 007, 777 та інші.'],
  ['vyroby', 'vyroby', 'vyroby', 'Вироби на замовлення: значки, таблички, каталоги', 'Значки з бронзи й латуні для університетів і компаній, бланки й каталоги, таблички та сувеніри з вашим дизайном. Ціна одразу на сайті.'],
  ['vyrib', 'vyrib', 'vyroby', 'Виріб на замовлення', 'Порахуйте ціну й надішліть макет.'],
  ['kabinet', 'kabinet', '', 'Кабінет', 'Вхід і реєстрація.', 1],
  ['zamovlennia', 'zamovlennia', '', 'Замовлення', 'Стан замовлення.', 1],
  ['umovy', 'umovy', '', 'Умови продажу й аукціону', 'Правила продажу серій, аукціону, доставка й оплата.'],
  ['pro-nas', 'pronas', 'pro-nas', 'Про нас', 'Як купити значок серії, часті питання й контакти.'],
  ['perevirka', 'perevirka', '', 'Перевірка справжності значка', 'Перевірте значок Luterra Sign за кодом із QR на блістері чи сертифікаті.']
];
for (const [file, page, nav, title, desc, closed] of P) fs.writeFileSync(new URL(`../${file}.html`, import.meta.url), `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">${file === 'kabinet' ? '\n' + CSP : ''}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${file === 'index' ? title : title + ' — Luterra Sign'}</title>
<meta name="description" content="${desc}">${closed ? '\n<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Luterra Sign">
<meta property="og:locale" content="uk_UA">
<meta property="og:title" content="${file === 'index' ? title : title + ' — Luterra Sign'}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${BASE}${file === 'index' ? '' : file + '.html'}">
<meta property="og:image" content="${BASE}img/og.png?v=2">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="img/favicon.png" type="image/png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400..700&display=swap">
<link rel="stylesheet" href="css/style.css?v=${V}">
</head>
<body data-page="${page}" data-nav="${nav}">
<header id="top"></header>
<main id="page"><noscript><p class="wrap empty">Для роботи сайту потрібен JavaScript.</p></noscript></main>
<footer id="foot"></footer>
<script src="js/calc.js?v=${V}"></script>
<script src="js/core.js?v=${V}"></script>
${file === 'kabinet' || file === 'zamovlennia' ? `<script src="js/np.js?v=${V}"></script>\n` : ''}<script src="js/pages.js?v=${V}"></script>
</body>
</html>
`);
fs.writeFileSync(new URL('../404.html', import.meta.url), `<!doctype html>
<html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Сторінки немає</title><link rel="stylesheet" href="${BASE}css/style.css?v=${V}"></head>
<body><main id="page"><div class="wrap empty"><h1>Такої сторінки немає</h1><a class="btn" href="${BASE}">На головну</a></div></main></body></html>
`);
