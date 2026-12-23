/* Перевірка логіки на окремій базі znachky_test:  node dev/test.mjs
   Черга на значок — окремо, можна одночасно:         node dev/test-queue.mjs */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DEV = path.dirname(fileURLToPath(import.meta.url));
process.env.ZN_DB = 'znachky_test';
execFileSync(process.execPath, [path.join(DEV, 'reset.mjs'), '--clean'], { env: process.env, stdio: ['ignore', 'ignore', 'inherit'] });
pg.types.setTypeParser(20, Number);
const db = new pg.Pool({ host: 'localhost', user: 'postgres', database: 'znachky_test', max: 40 });
const calc = { module: { exports: {} } }; vm.runInNewContext(fs.readFileSync(path.join(DEV, '..', 'js', 'calc.js'), 'utf8'), calc);
const { quote } = calc.module.exports;

let good = 0, bad = 0;
const is = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? good++ : bad++; if (!ok) console.log('✗', name, '\n   є:', JSON.stringify(a), '\n   має бути:', JSON.stringify(b)); };
const sql = async (q, v = []) => (await db.query(q, v)).rows;
// виклик від імені гостя сайту (anon) або користувача адмінки
async function call(fn, args = [], uid = '') {
  if (fn === 'zn_state' && !call.asIs) await sql(`update zn_snap set at = '-infinity'`); // спільний стан живе секунду, а перевіркам потрібен свіжий
  const c = await db.connect();
  try {
    await c.query('begin'); await c.query(`select set_config('request.uid', $1, true)`, [uid]);
    await c.query('set local role ' + (uid ? 'authenticated' : 'anon'));
    const r = (await c.query(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, args.map((a) => (a && typeof a === 'object' ? JSON.stringify(a) : a)))).rows[0].r;
    await c.query('commit'); return r;
  } catch (e) { await c.query('rollback'); return { denied: e.code, message: e.message }; } finally { c.release(); }
}
const S = 'znachky';
const site = (await sql(`select id from sites where slug = 'znachky'`))[0].id;
const series = (await sql(`select id from items where collection = 'series' order by sort_order`)).map((r) => r.id);
const setSeries = (id, x) => sql(`update items set extra = extra || $2 where id = $1`, [id, x]);
let seq = 0;
async function buyer(verified = true) {
  const n = ++seq;
  const r = await call('zn_register', [S, { email: `t${n}@t.test`, password: 'password1', phone: '067' + String(1000000 + n), last: 'Тест', first: 'Номер' }]);
  if (verified) await sql(`update zn_customers set verified_at = now() where email = $1`, [`t${n}@t.test`]);
  return { token: r.token, email: `t${n}@t.test` };
}

/* ---------- доступ ---------- */
for (const t of ['zn_customers', 'zn_secrets', 'zn_sessions', 'zn_lots', 'zn_bids', 'zn_orders', 'zn_requests', 'zn_series_v']) {
  const c = await db.connect(); let code = '';
  for (const role of ['anon', 'authenticated']) {
    try { await c.query('begin'); await c.query('set local role ' + role); await c.query('select * from public.' + t); } catch (e) { code += e.code; } finally { await c.query('rollback'); }
  }
  c.release(); is('таблиця закрита: ' + t, code, '4250142501');
}
is('гість не може віддати лот', (await call('zn_lot_next', [1])).denied, '42501');
is('гість не може увійти за номером', (await call('zn_open', [1])).denied, '42501');
is('гість не може в адмінку', (await call('zn_admin', [site, 'order_paid', 1, {}])).denied, '42501');
is('гість не кличе внутрішнього', [(await call('zn_ship', [{}])).denied, (await call('zn_name_later', [site])).denied], ['42501', '42501']);
is('гість не прибирає замовлень', (await call('zn_sweep', [site])).denied, '42501');

/* ---------- реєстрація і вхід ---------- */
const reg = (x) => call('zn_register', [S, { email: 'a@a.test', password: 'password1', phone: '0671234567', last: 'Шевчук', first: 'Олена', ...x }]);
is('коротка пошта', (await reg({ email: 'a@a' })).error, 'email');
is('короткий пароль', (await reg({ password: '1234567' })).error, 'password');
is('поганий телефон', (await reg({ phone: '12345' })).error, 'phone');
is('без імені', (await reg({ first: '' })).error, 'name');
is('реєстрація', (await reg({})).ok, true);
is('та сама пошта іншими літерами', (await reg({ email: 'A@a.TEST' })).error, 'exists');
is('вхід', (await call('zn_login', [S, 'A@A.test', 'password1'])).ok, true);
for (let i = 0; i < 8; i++) await call('zn_login', [S, 'a@a.test', 'wrong']);
is('після 8 помилок вхід зачинено', (await call('zn_login', [S, 'a@a.test', 'password1'])).error, 'locked');
is('чужий токен', (await call('zn_me', [S, 'x'])).error, 'auth');

/* ---------- продаж серії ---------- */
const [s1, s2] = series, unv = await buyer(false), first = await buyer();
is('без ціни купити не можна', (await call('zn_buy', [S, first.token, s1])).error, 'series');
await sql(`update items set price = '690' where collection = 'series'`);
is('старт не призначено', (await call('zn_buy', [S, first.token, s1])).error, 'soon');
await setSeries(s1, { starts_at: '2099-01-01T12:00' });
is('ще не почалось', (await call('zn_buy', [S, first.token, s1])).error, 'soon');
await setSeries(s1, { starts_at: '2026-01-01T12:00', run: '100' });
is('без входу', (await call('zn_buy', [S, '', s1])).error, 'auth');
is('без підтвердження', (await call('zn_buy', [S, unv.token, s1])).error, 'verify');

await sql(`insert into auth.users (email, pass) values ('own@t', 'x'), ('other@t', 'x')`);
const [own, other] = (await sql(`select id from auth.users order by email desc`)).map((r) => r.id);
await sql(`insert into profiles (user_id, site_id, role) values ($1, $2, 'owner')`, [own, site]);
await sql(`insert into profiles (user_id, site_id, role) select $1, id, 'owner' from sites where slug = 'sushiboom'`, [other]);
const adm = (a, id, d = {}) => call('zn_admin', [site, a, id, d], own);
is('власник іншого сайту не бачить', (await call('zn_admin_data', [site, 'orders', null], other)).error, 'access');
is('власник іншого сайту не міняє', (await call('zn_admin', [site, 'lots_add', s1, {}], other)).error, 'access');

const when = { starts_at: '2026-01-01T12:00', ends_at: '2099-01-01T12:00' };
const add = await adm('lots_add', s1, { nums: [1, 2, 7, 50, 7, 101, 100], start: '1000', step: '100', ...when });
is('лоти додано, музейний і сотню не можна', [add.added, add.skipped], [3, [{ num: 1, why: 'музейний фонд' }, { num: 100, why: 'сотні йдуть у повний набір після серії' }, { num: 101, why: 'немає в тиражі' }]]);

const crowd = await Promise.all(Array.from({ length: 160 }, () => buyer())); // разом: паролі рахуються на всіх ядрах
const t0 = Date.now();
const res = await Promise.all(crowd.flatMap((b) => [call('zn_buy', [S, b.token, s1]), call('zn_buy', [S, b.token, s1])])); // кожен тисне двічі
const ms = Date.now() - t0;
is('продано рівно тираж без лотів, музею й сотні', res.filter((r) => r.ref && r.ok).length, 95);
is('решті «вже є» або місце в черзі', [...new Set(res.filter((r) => !r.ref || !r.ok).map((r) => r.error || (r.queue ? 'черга' : JSON.stringify(r))))].sort(), ['already', 'черга']);
is('у черзі решта, кожен раз', (await sql(`select count(*)::int n, count(distinct customer_id)::int c from zn_queue where status = 'wait'`))[0], { n: 65, c: 65 });
await sql(`delete from zn_queue`); // саму чергу перевіряє dev/test-queue.mjs
const o = await sql(`select num, customer_id from zn_orders`);
is('номери не повторюються', new Set(o.map((r) => r.num)).size, 95);
is('у кожного один значок', new Set(o.map((r) => r.customer_id)).size, 95);
is('лоти, музей і сотня не потрапили в тираж', o.some((r) => [1, 2, 7, 50, 100].includes(r.num)), false);

const lucky = crowd[res.findIndex((r) => r.ok && r.ref) >> 1], mine = (await call('zn_me', [S, lucky.token])).orders[0];
is('номер до оплати сховано', mine.num, null);
is('на мапі лише оплачені', (await call('zn_numbers', [S, s1])).sold.length, 0);
is('чуже замовлення не скасувати', (await call('zn_order', [S, first.token, mine.ref, 'cancel', {}])).error, 'order');
is('скасував', (await call('zn_order', [S, lucky.token, mine.ref, 'cancel', {}])).ok, true);
is('значок повернувся в продаж', (await call('zn_buy', [S, first.token, s1])).ok, true);
const fo = (await sql(`select id, ref from zn_orders where status = 'wait' order by id desc limit 1`))[0];
is('доставка: поштомат Укрпошти', (await call('zn_order', [S, first.token, fo.ref, 'ship', { by: 'up', to: 'locker', city: 'Київ', place: '1' }])).error, 'ship');
is('доставка', (await call('zn_order', [S, first.token, fo.ref, 'ship', { by: 'np', to: 'branch', city: 'Київ', place: '1' }])).ok, true);
const shipOf = async (ref) => (await sql(`select ship from zn_orders where ref = $1`, [ref]))[0].ship, base = async (t) => (await call('zn_me', [S, t])).me.ship;
is('адреса лише для цього замовлення', await base(first.token), {});
is('адреса і для наступних', [(await call('zn_order', [S, first.token, fo.ref, 'ship', { by: 'np', to: 'locker', city: ' Львів ', place: '77', keep: true }])).ok, await base(first.token)], [true, { by: 'np', to: 'locker', city: 'Львів', place: '77', comment: '' }]);
{ // адреса, як її складає js/np.js, і файли міст до нього
  const pick = { by: 'np', to: 'branch', city: 'Довжок (Шаргородський р-н), Вінницька обл.', place: '№54175: автодорога Київ-Чернігів-Нові Яриловичі, 43км+250м (праворуч)(АЗК "ОККО")', comment: '' };
  is('адреса зі списку зберігається повністю', [(await call('zn_order', [S, first.token, fo.ref, 'ship', pick])).ok, await shipOf(fo.ref)], [true, pick]);
  is('адреса назад', (await call('zn_order', [S, first.token, fo.ref, 'ship', { by: 'np', to: 'locker', city: 'Львів', place: '77' }])).ok, true);
  const src = fs.readFileSync(new URL('../js/np.js', import.meta.url), 'utf8'), areas = [...src.match(/AREAS = \[(.*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const file = areas.map((a, i) => JSON.parse(fs.readFileSync(new URL(`../data/np/${i}.json`, import.meta.url), 'utf8')));
  const home = { Луцьк: 'Волинська', Львів: 'Львівська', Київ: 'Київська', Одеса: 'Одеська', Ужгород: 'Закарпатська', Чернігів: 'Чернігівська', Умань: 'Черкаська' };
  is('міста лежать у файлах своїх областей', Object.keys(home).map((c) => areas[file.findIndex((l) => l.some((x) => x[0] === c && !x[2]))]), Object.values(home));
  is('областей, міст і сіл', [areas.length, file.flat().length > 11000, file.flat().every((c) => c[0] && /^[0-9a-f-]{36}$/.test(c[1]) && c[0].length < 90)], [24, true, true]);
}
is('погана адреса в профілі', [(await call('zn_profile', [S, first.token, { ship: { by: 'up', to: 'locker', city: 'Київ', place: '1' } }])).error, (await call('zn_profile', [S, first.token, { ship: {} }])).error, (await base(first.token)).city], ['ship', 'ship', 'Львів']);
is('нова адреса в профілі старого замовлення не міняє', [await call('zn_profile', [S, first.token, { ship: { by: 'up', to: 'branch', city: 'Суми', place: '40000' } }]), (await shipOf(fo.ref)).city], [{ ok: true, orders: 0 }, 'Львів']);
const bare = crowd[res.findIndex((r) => r.ok && r.ref && r.ref !== mine.ref) >> 1], was = (await call('zn_me', [S, bare.token])).orders[0];
is('адреса з профілю йде в замовлення без адреси', [was.ship, (await call('zn_profile', [S, bare.token, { ship: { by: 'np', to: 'door', city: 'Одеса', place: 'Садова, 1' } }])).orders, (await shipOf(was.ref)).city], [{}, 1, 'Одеса']);
is('відправити неоплачене', (await adm('order_sent', fo.id, { ttn: '1' })).error, 'late');
is('оплачено', (await adm('order_paid', fo.id)).ok, true);
is('номер відкрито після оплати', typeof (await call('zn_me', [S, first.token])).orders[0].num, 'number');
is('оплачене покупець не скасує', (await call('zn_order', [S, first.token, fo.ref, 'cancel', {}])).error, 'late');
await sql(`update zn_orders set pay_until = now() - interval '1 minute' where status = 'wait'`);
await call('zn_state', [S, null]);
is('прострочені повернулись у продаж', (await call('zn_state', [S, null])).series[0].left, 94);
is('за серію не блокуємо', (await sql(`select count(*)::int n from zn_customers where auction_blocked`))[0].n, 0);

/* ---------- аукціон ---------- */
const lot = async (num) => (await sql(`select * from zn_lots where num = $1 and series_id = $2 and status <> 'cancelled'`, [num, s1]))[0];
const bid = (b, l, n) => call('zn_bid', [S, b.token, l.id, n]);
const [A, B, C] = crowd; let L = await lot(7);
is('ставка без підтвердження', (await bid(unv, L, 1000)).error, 'verify');
is('нижче старту', await bid(A, L, 999), { ok: false, min: 1000, error: 'low' });
is('перша ставка', (await bid(A, L, 1000)).ok, true);
is('сам себе не перебиває', (await bid(A, L, 1200)).error, 'leader');
is('менше за крок', (await bid(B, L, 1099)).min, 1100);
is('перебив', (await bid(B, L, 1100)).ok, true);
is('без продовження задовго до кінця', (await bid(C, L, 1200)).extended, false);
await sql(`update zn_lots set ends_at = now() + interval '30 seconds' where id = $1`, [L.id]);
const late = await bid(A, L, 1300); L = await lot(7);
is('ставка в кінці продовжила торги', [late.extended, Math.round((L.ends_at - Date.now()) / 60000)], [true, 3]);
const L50 = await lot(50);
const rush = await Promise.all(crowd.slice(0, 60).map((b, i) => bid(b, L50, 1000 + i * 100)));
const hist = await sql(`select amount from zn_bids where lot_id = $1 order by id`, [L50.id]);
is('одночасні ставки лише ростуть', hist.every((r, i) => !i || r.amount >= hist[i - 1].amount + 100), true);
is('прийнято стільки, скільки записано', rush.filter((r) => r.ok).length, hist.length);
is('лот памʼятає останню', (await lot(50)).price, hist.at(-1).amount);
const pub = await call('zn_lot', [S, L.id, B.token]);
is('імен на сайті немає', [pub.history[0].who, JSON.stringify(pub).includes('Тест')], [1, false]);
is('своя ставка позначена', pub.history.map((x) => x.me), [false, false, true, false]);

await sql(`update zn_lots set ends_at = now() - interval '1 second' where num in (2, 7)`);
is('після кінця ставка не йде', (await bid(B, L, 5000)).error, 'ended');
await call('zn_state', [S, null]);
is('без ставок не продано', (await lot(2)).status, 'unsold'); L = await lot(7);
let w = (await sql(`select o.*, c.email from zn_orders o join zn_customers c on c.id = o.customer_id where lot_id = $1 order by o.id`, [L.id]));
is('лот виграла найвища ставка', [L.status, w[0].email, w[0].amount], ['won', A.email, 1300]);
is('від лота не відмовитись', (await call('zn_order', [S, A.token, w[0].ref, 'cancel', {}])).error, 'late');
await call('zn_profile', [S, C.token, { ship: { by: 'np', to: 'branch', city: 'Луцьк', place: '3' } }]);
await sql(`update zn_orders set pay_until = now() - interval '1 second' where id = $1`, [w[0].id]);
await call('zn_state', [S, null]);
w = (await sql(`select o.*, c.email, c.auction_blocked from zn_orders o join zn_customers c on c.id = o.customer_id where lot_id = $1 order by o.id`, [L.id]));
is('не оплатив: лот у попередньої ставки', [w[1].email, w[1].amount, w[0].auction_blocked], [C.email, 1200, true]);
is('виграний лот одразу з адресою з профілю', [w[0].ship, w[1].ship.city], [{}, 'Луцьк']);
is('порушник не торгується', (await bid(A, L50, 100000)).error, 'blocked');
await sql(`update zn_orders set pay_until = now() - interval '1 second' where id = $1`, [w[1].id]);
await call('zn_state', [S, null]);
w = (await sql(`select o.*, c.email, c.auction_blocked from zn_orders o join zn_customers c on c.id = o.customer_id where lot_id = $1 order by o.id`, [L.id]));
is('далі третій, а другого не блокуємо', [w[2].email, w[2].amount, w[1].auction_blocked], [B.email, 1100, false]);
is('лот оплачено', [(await adm('order_paid', w[2].id)).ok, (await lot(7)).status], [true, 'sold']);
is('проданий лот не прибрати', (await adm('lot_cancel', L.id)).error, 'late');
const L1 = await lot(2);
is('виставили вдруге', (await adm('lot_reopen', L1.id, { start: '500', step: '50', ...when })).ok, true);
is('у новому колі ставки з нуля', [(await bid(B, L1, 500)).ok, (await lot(2)).round], [true, 2]);
is('стартову після ставки не змінити', (await adm('lot_edit', L1.id, { start: '400', step: '50', ...when })).error, 'bids');
is('викуплений номер на аукціон не йде', (await adm('lots_add', s1, { nums: [(await sql(`select num from zn_orders where id = $1`, [fo.id]))[0].num], start: '1', step: '1', ...when })).skipped[0].why, 'уже дістався покупцю');

/* ---------- постійні номери, свій номер за доплату, повний набір ---------- */
const X = (await sql(`select num from zn_orders where id = $1`, [fo.id]))[0].num; // first купив X у першому значку серії
const kyivAgo = `to_char((now() - interval '1 hour') at time zone 'Europe/Kyiv', 'YYYY-MM-DD"T"HH24:MI')`;
const s3 = (await sql(`insert into items (site_id, collection, title, price, extra) values ($1, 'series', 'Князь Святослав', '690',
  jsonb_build_object('theme', 'Князі Київської Русі', 'no', '2', 'run', '100', 'starts_at', ${kyivAgo})) returning id`, [site]))[0].id;
const st = async (tok) => (await call('zn_state', [S, tok])).series.find((x) => x.id === s3);
is('постійний номер чекає на власника', (await st(first.token)).keep?.num, X);
is('іншим його не видно як свій', (await st(A.token)).keep, null);
is('на мапі він позначений', (await call('zn_numbers', [S, s3])).kept, [X]);
is('у випадковий продаж не йде', (await sql(`select count(*)::int n from zn_pool($1) g where g = $2`, [s3, X]))[0].n, 0);
is('на аукціон його не виставити', (await adm('lots_add', s3, { nums: [X], start: '1', step: '1', ...when })).skipped[0].why, 'постійний номер покупця');
await sql(`update texts set value = '0' where site_id = $1 and key = 'keep_hours'`, [site]);
is('0 годин: постійних номерів немає', (await call('zn_numbers', [S, s3])).kept, []);
await sql(`update texts set value = '48' where site_id = $1 and key = 'keep_hours'`, [site]);
const [D, E] = [await buyer(), await buyer()];
is('чужий постійний номер не обрати', (await call('zn_buy', [S, D.token, s3, X])).error, 'taken');
is('музейний не обрати', (await call('zn_buy', [S, D.token, s3, 1])).error, 'taken');
is('сотню не обрати', (await call('zn_buy', [S, D.token, s3, 100])).error, 'taken');
const free = X === 33 ? 34 : 33;
const pk = await call('zn_buy', [S, D.token, s3, free]);
const po = (await sql(`select num, amount, how, fee from zn_orders where ref = $1`, [pk.ref]))[0];
is('свій номер за доплату', [pk.ok, po.num, po.amount, po.how, po.fee], [true, free, 890, 'pick', 200]);
is('обраний номер видно до оплати', (await call('zn_me', [S, D.token])).orders[0].num, free);
await sql(`update texts set value = '0' where site_id = $1 and key = 'pick_price'`, [site]);
is('без доплати вибору немає', (await call('zn_buy', [S, E.token, s3, 44])).error, 'pick');
await sql(`update texts set value = '200' where site_id = $1 and key = 'pick_price'`, [site]);
const kb = await call('zn_buy', [S, first.token, s3]);
const ko = (await sql(`select num, how, amount from zn_orders where ref = $1`, [kb.ref]))[0];
is('власник отримав свій номер', [kb.ok, ko.num, ko.how, ko.amount], [true, X, 'keep', 690]);
is('після покупки номер уже не тримаємо', (await call('zn_numbers', [S, s3])).kept, []);
is('постійні номери в кабінеті', (await call('zn_me', [S, first.token])).keeps, [{ num: X, run: 100, theme: 'Князі Київської Русі' }]);
is('підписка на новини', [(await call('zn_profile', [S, D.token, { news: true }])).ok, (await call('zn_me', [S, D.token])).me.news], [true, true]);

const s4 = (await sql(`insert into items (site_id, collection, title, price, extra) values ($1, 'series', 'Повний набір', '5000',
  '{"theme":"Князі Київської Русі","run":"100","set":"true","starts_at":"2026-01-01T12:00"}') returning id`, [site]))[0].id;
is('набір не купити за ціною', (await call('zn_buy', [S, E.token, s4])).error, 'series');
is('сотня йде на аукціон набору', (await adm('lots_add', s4, { nums: [100], start: '5000', step: '500', ...when })).added, 1);
is('набір у стані сайту', (({ set, total, left }) => [set, total, left])((await call('zn_state', [S, null])).series.find((x) => x.id === s4)), [true, 0, 0]);

/* ---------- QR-коди справжності ---------- */
is('гість не робить кодів', (await call('zn_admin', [site, 'qr', s1, {}])).denied, '42501');
is('чужий власник не робить кодів', (await call('zn_admin', [site, 'qr', s1, {}], other)).error, 'access');
const qr = await adm('qr', s1), qr2 = await adm('qr', s1);
is('код на кожен номер, вдруге ті самі', [qr.list.length, new Set(qr.list.map((x) => x.code)).size, qr.list.every((x) => /^[2-9A-HJ-NP-Z]{12}$/.test(x.code)), JSON.stringify(qr.list) === JSON.stringify(qr2.list)], [100, 100, true, true]);
const stOf = (n) => qr.list.find((x) => x.num === n).status;
is('стан номерів', [stOf(X), stOf(1), stOf(100), stOf(50)], ['owned', 'museum', 'set', 'lot']);
const ck = await call('zn_check', [S, qr.list.find((x) => x.num === X).code.toLowerCase().replace(/(....)/g, '$1 ')]);
is('перевірка за кодом', [ck.ok, ck.num, ck.status, ck.title], [true, X, 'owned', 'Княгиня Ольга']);
is('у перевірці немає персональних даних', /Тест|t\d+@t\.test|067/.test(JSON.stringify(ck)), false);
is('чужий код', (await call('zn_check', [S, 'AAAABBBBCCCC'])).error, 'code');
const nv = await call('zn_admin_data', [site, 'numbers', null], own);
is('огляд для власника', [nv.ok, nv.series.find((x) => x.id === s1).qr, nv.verified > 0], [true, 100, true]);
const hv = await call('zn_admin_data', [site, 'home', null], own), cnt = async (t, w) => (await sql(`select count(*)::int n from ${t} where site_id = $1 and ${w}`, [site]))[0].n;
is('«Огляд»: справи пораховано', [hv.ok, hv.wait, hv.paid, hv.requests, hv.unverified], [true, await cnt('zn_orders', `status = 'wait'`), await cnt('zn_orders', `status = 'paid'`), await cnt('zn_requests', `status = 'new'`), await cnt('zn_customers', 'verified_at is null and not blocked')]);
is('«Огляд»: чого не вписано', [hv.empty, hv.mono, hv.series.every((x) => x.miss.includes('photo'))], [['phone', 'email', 'seller'], false, true]);
is('«Огляд» не для чужих і не для гостя', [(await call('zn_admin_data', [site, 'home', null], other)).error, (await call('zn_admin_data', [site, 'home', null])).denied], ['access', '42501']);
is('огляд не для чужих', (await call('zn_admin_data', [site, 'numbers', null], other)).error, 'access');

/* ---------- калькулятор: сайт і база рахують однаково ---------- */
const items = await sql(`select * from items where site_id = $1`, [site]);
const svcs = items.filter((i) => i.collection === 'services' && i.extra.calc); let diff = 0, asked = 0;
const pick = (a) => a[Math.floor(Math.random() * a.length)], rnd = (a, b, d = 0) => Number((a + Math.random() * (b - a)).toFixed(d));
for (let i = 0; i < 1500; i++) {
  const svc = pick(svcs), all = items.filter((x) => x.collection === 'svc_opts' && x.extra.svc === svc.extra.catkey), tiers = items.filter((x) => x.collection === 'svc_tiers' && x.extra.svc === svc.extra.catkey);
  const opts = [...new Set(all.map((x) => x.extra.group))].map((g) => pick(all.filter((x) => x.extra.group === g)));
  const inp = { qty: String(rnd(1, 1200)), w: String(rnd(5, 300, 1)).replace('.', ','), h: String(rnd(5, 300)), pages: String(rnd(1, 90)), meters: String(rnd(0, 9, 2)) };
  const a = quote(svc, opts, all, tiers, inp), b = await call('zn_quote', [S, svc.id, { ...inp, opts: opts.map((x) => x.id) }]);
  if (b.total === null) asked++;
  if ((a.error || null) !== (b.error || null) || (!a.error && (a.total !== b.total || a.unit !== Number(b.unit)))) { if (!diff++) console.log(svc.title, inp, opts.map((x) => x.title), a, b); }
}
is('1500 розрахунків збігаються', diff, 0); is('є випадки «ціну назве менеджер»', asked > 0, true);
const badge = svcs.find((x) => x.extra.catkey === 'badge'), bo = items.filter((x) => x.collection === 'svc_opts' && x.extra.svc === 'badge');
is('два метали одразу не можна', (await call('zn_quote', [S, badge.id, { qty: '10', w: '20', h: '20', opts: bo.filter((x) => ['Латунь', 'Бронза', 'Лиття', 'Цанга', 'Нікель'].includes(x.title)).map((x) => x.id) }])).error, 'opts');
is('чужий варіант не зараховується', (await call('zn_quote', [S, badge.id, { qty: '10', w: '20', h: '20', opts: [bo[0].id, items.find((x) => x.extra.svc === 'co2').id] }])).error, 'opts');

/* ---------- заявки й макети ---------- */
const rq = (p, x = {}) => call('zn_request', [S, null, badge.id, { qty: '10', w: '20', h: '20', opts: ['Латунь', 'Лиття', 'Нікель', 'Холодна', 'Цанга'].map((t) => bo.find((x2) => x2.title === t).id), total: 1 }, { name: 'Ганна', phone: p, ...x }]);
const r1 = await rq('0671111111'); is('заявка із сумою з бази', [r1.ok, r1.total], [true, 4490]);
for (let i = 0; i < 5; i++) await rq('0671111111');
is('сьома за годину з того ж телефону', (await rq('0671111111')).error, 'often');
const put = async (name) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local role anon'); await c.query(`insert into storage.objects (bucket_id, name) values ('zn-files', $1)`, [name]); await c.query('commit'); return 'ok'; } catch (e) { await c.query('rollback'); return e.code; } finally { c.release(); } };
is('макет до своєї заявки', await put(r1.upload + '/a.pdf'), 'ok');
is('у чужу теку не покласти', await put('00000000-0000-0000-0000-000000000000/a.pdf'), '42501');
for (let i = 0; i < 7; i++) await put(r1.upload + `/b${i}.pdf`);
is('більше восьми файлів не можна', await put(r1.upload + '/c.pdf'), '42501');
is('власник бачить файли', (await call('zn_admin_data', [site, 'requests', null], own)).requests.find((x) => x.ref === r1.ref).files.length, 8);
is('чужий власник ключів не впише', (await call('set_site_key', [site, 'MONO_TOKEN', 'x'], other)).error, 'access');
const names = (await sql(`select config -> 'connect' -> 'keys' as k from sites where id = $1`, [site]))[0].k; let saved = 0;
for (const k of names) if ((await call('set_site_key', [site, k, 'test-1234'], own)).ok) saved++;
is('усі ключі з адмінки зберігаються', saved, names.length);

/* ---------- будова адмінки ---------- */
const cfg = (await sql(`select config from sites where id = $1`, [site]))[0].config, used = { t: [], c: [] };
cfg.sections.forEach((x) => { used.t.push(...(x.texts || [])); used.c.push(...(x.collections || [])); });
const split = cfg.sections.filter((x) => x.parts), sum = (x, k) => x.parts.flatMap((p) => p[k] || []).sort();
is('частини вкладки містять рівно те, що й вкладка', split.filter((x) => ['texts', 'collections', 'photos'].some((k) => JSON.stringify(sum(x, k)) !== JSON.stringify([...(x[k] || [])].sort()))).map((x) => x.name), []);
is('кожна вкладка у своїй групі', cfg.sections.filter((x) => !x.group).map((x) => x.name), []);
is('кожна робоча вкладка на місці', cfg.sections.flatMap((x) => [x, ...(x.parts || [])]).map((x) => x.badges).filter(Boolean).sort(), ['customers', 'home', 'lots', 'numbers', 'orders', 'requests']);
is('кожен текст стоїть у вкладці', cfg.texts.map((t) => t.key).filter((k) => !used.t.includes(k)), []);
is('у вкладках немає зайвих ключів', used.t.filter((k) => !cfg.texts.some((t) => t.key === k)), []);
is('кожна колекція стоїть у вкладці', cfg.collections.map((c) => c.key).filter((k) => k !== 'site_photos' && !used.c.includes(k)), []);
is('кожне фото-місце має картку', cfg.sections.flatMap((x) => x.photos || []).filter((p) => !items.some((i) => i.collection === 'site_photos' && i.extra.slot === p)), []);

await db.end();
console.log(`${good} перевірок пройшло, ${bad} ні. 320 одночасних «Купити» за ${ms} мс.`);
process.exit(bad ? 1 : 0);
