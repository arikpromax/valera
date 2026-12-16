/* Порожні сторінки сайту: відрізняються лише назвою й описом. Після правок: node dev/pages.mjs */
import fs from 'node:fs';
const V = 13; // підняти після змін у css чи js, щоб браузери взяли свіже
const P = [
  ['index', 'home', '', 'Luterra: значки з бронзи й латуні', 'Колекційні значки обмеженими серіями, кожен зі своїм номером. Аукціон красивих номерів, виготовлення на замовлення, друк і лазер.'],
  ['serii', 'serii', 'serii', 'Каталог значків', 'Історичні й геральдичні серії значків з бронзи та латуні обмеженим тиражем.'],
  ['seriia', 'seriia', 'serii', 'Серія значків', 'Значок з індивідуальним номером: характеристики, залишок тиражу, аукціон красивих номерів.'],
  ['aukcion', 'aukcion', 'aukcion', 'Аукціон номерів', 'Торги за красиві номери колекційних значків: 001, 007, 777 та інші.'],
  ['lot', 'lot', 'aukcion', 'Лот', 'Ставки на значок з красивим номером.'],
  ['poslugy', 'poslugy', 'poslugy', 'Послуги: значки на замовлення, друк, лазер', 'Значки з бронзи й латуні для університетів і компаній, друк бланків і каталогів, лазер CO2 та волоконний. Ціна одразу на сайті.'],
  ['posluha', 'posluha', 'poslugy', 'Калькулятор послуги', 'Порахуйте ціну й надішліть макет.'],
  ['kabinet', 'kabinet', '', 'Кабінет', 'Вхід і реєстрація.', 1],
  ['zamovlennia', 'zamovlennia', '', 'Замовлення', 'Стан замовлення.', 1],
  ['umovy', 'umovy', '', 'Умови продажу й аукціону', 'Правила продажу серій, аукціону, доставка й оплата.'],
  ['pro-nas', 'pronas', 'pro-nas', 'Про нас', 'Як купити значок серії, часті питання й контакти.']
];
for (const [file, page, nav, title, desc, closed] of P) fs.writeFileSync(new URL(`../${file}.html`, import.meta.url), `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">${closed ? '\n<meta name="robots" content="noindex">' : ''}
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
<script src="js/pages.js?v=${V}"></script>
</body>
</html>
`);
fs.writeFileSync(new URL('../404.html', import.meta.url), `<!doctype html>
<html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Сторінки немає</title><link rel="stylesheet" href="/css/style.css?v=${V}"></head>
<body><main id="page"><div class="wrap empty"><h1>Такої сторінки немає</h1><a class="btn" href="/">На головну</a></div></main></body></html>
`);
