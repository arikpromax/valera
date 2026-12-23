/* Перевірка партій тиражу (500 + 500) на окремій базі znachky_part:  node dev/test-part.mjs */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DEV = path.dirname(fileURLToPath(import.meta.url));
process.env.ZN_DB = 'znachky_part';
execFileSync(process.execPath, [path.join(DEV, 'reset.mjs'), '--clean'], { env: process.env, stdio: ['ignore', 'ignore', 'inherit'] });
pg.types.setTypeParser(20, Number);
const db = new pg.Pool({ host: 'localhost', user: 'postgres', database: 'znachky_part', max: 20 });

let good = 0, bad = 0;
const is = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? good++ : bad++; if (!ok) console.log('✗', name, '\n   є:', JSON.stringify(a), '\n   має бути:', JSON.stringify(b)); };
const sql = async (q, v = []) => (await db.query(q, v)).rows;
async function call(fn, args = [], uid = '') {
  if (fn === 'zn_state') await sql(`update zn_snap set at = '-infinity'`);
  const c = await db.connect();
  try {
    await c.query('begin'); await c.query(`select set_config('request.uid', $1, true)`, [uid]);
    await c.query('set local role ' + (uid ? 'authenticated' : 'anon'));
    const r = (await c.query(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, args.map((a) => (a && typeof a === 'object' ? JSON.stringify(a) : a)))).rows[0].r;
    await c.query('commit'); return r;
  } catch (e) { await c.query('rollback'); return { denied: e.code, message: e.message }; } finally { c.release(); }
}
const S = 'znachky', PAST = '2026-01-01T12:00', FAR = '2099-01-01T12:00';
const site = (await sql(`select id from sites where slug = 'znachky'`))[0].id;
let sort = 100;
const badge = async (theme, x, price = '690') => (await sql(`insert into items (site_id, collection, title, price, extra, sort_order) values ($1, 'series', $2, $3, $4, $5) returning id`, [site, 'Значок ' + sort, price, { theme, starts_at: PAST, ...x }, sort++]))[0].id;
const set = (id, x, price) => sql(`update items set extra = extra || $2, price = coalesce($3, price) where id = $1`, [id, x, price ?? null]);
const text = (k, v) => sql(`update texts set value = $2 where site_id = ${site} and key = $1`, [k, v]);
let seq = 0;
async function buyers(n) {
  const from = seq + 1; seq += n;
  return sql(`with c as (insert into zn_customers (site_id, email, phone, last_name, first_name, verified_at)
      select $1, 'p' || g || '@t.test', '38067' || (1000000 + g), 'Тест', 'Номер' || g, now() from generate_series($2::int, $3::int) g returning id, email)
    select id, email, zn_open(id) as token from c order by id`, [site, from, seq]);
}
const buy = (b, id, ...n) => call('zn_buy', [S, b.token, id, ...n]);
const st = async (b, id) => (await call('zn_state', [S, b ? b.token : null])).series.find((x) => x.id === id);
const pay = (id) => sql(`update zn_orders set status = 'paid', paid_at = clock_timestamp() where series_id = $1 and status = 'wait'`, [id]);
const nums = async (id) => (await sql(`select num, customer_id, amount, how from zn_orders where series_id = $1 and kind = 'series' and status <> 'cancelled' order by num`, [id]));
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
await sql(`insert into auth.users (email, pass) values ('own@t', 'x')`);
const own = (await sql(`select id from auth.users`))[0].id;
await sql(`insert into profiles (user_id, site_id, role) values ($1, $2, 'owner')`, [own, site]);
const adm = (a, id, d = {}) => call('zn_admin', [site, a, id, d], own), view = (v) => call('zn_admin_data', [site, v], own);

/* ---------- перша партія: № 1–30 із 60 ---------- */
const a = await badge('Один', { run: '60', part: '30' });
is('на аукціон можна виставити й номер другої партії', (await adm('lots_add', a, { nums: ['40'], start: '100', step: '10', starts_at: PAST, ends_at: FAR })).added, 1);
let x = await st(null, a);
is('продається лише перша партія', [x.run, x.part, x.open, x.total, x.left, x.part2_at], [60, 30, 30, 29, 29, null]);
is('в «Огляді» нагадування про дату другої партії', (await view('home')).series.find((s) => s.id === a).miss, ['part2', 'photo']);
const A = await buyers(33);
is('номер другої партії зараз не обрати', (await buy(A[0], a, 45)).error, 'later');
is('поза тиражем номера немає', (await buy(A[0], a, 61)).error, 'taken');
await Promise.all(A.slice(0, 29).map((b) => buy(b, a)));
is('видано рівно № 2–30', (await nums(a)).map((o) => o.num), range(2, 30));
x = (await buy(A[29], a)).queue; is('далі черга, бо не всі оплатили', [x.ahead, x.unpaid], [0, 29]);
await pay(a); await sql(`update zn_queue_gate set checked_at = '-infinity'`); // щоб не чекати дві секунди
x = await st(A[29], a);
is('усе оплачено: чергу закрито, номери другої партії не видано', [x.queue, x.left, x.unpaid, x.open, (await nums(a)).length], [null, 0, 0, 30, 29]);
is('між партіями купити не можна', (await buy(A[30], a)).error, 'part');
await set(a, { part2_at: FAR });
is('дату вписано, але вона ще не настала', [(await st(null, a)).open, (await buy(A[30], a)).error, (await view('home')).series.find((s) => s.id === a).miss], [30, 'part', ['photo']]);

/* ---------- друга партія з новою ціною ---------- */
await set(a, { part2_at: PAST }, '790');
x = await st(null, a);
is('друга партія відкрилась сама', [x.open, x.total, x.left, x.price], [60, 58, 29, 790]);
is('хто купив у першій, у другій не купує', (await buy(A[0], a)).error, 'already');
const B = await buyers(40), rb = await Promise.all(B.map((b) => buy(b, a)));
is('40 охочих на 29 номерів: решта в черзі', [rb.filter((r) => r.ref).length, rb.filter((r) => r.queue).length], [29, 11]);
const n2 = (await nums(a)).filter((o) => o.num > 30);
is('видано № 31–60, крім аукціонного', n2.map((o) => o.num), range(31, 60).filter((n) => n !== 40));
is('нова ціна лише в другій партії', [[...new Set(n2.map((o) => o.amount))], [...new Set((await nums(a)).filter((o) => o.num <= 30).map((o) => o.amount))]], [[790], [690]]);

/* ---------- черга дожила до другої партії: хто чекав, той перший ---------- */
const q = await badge('Два', { run: '40', part: '20' }), Q = await buyers(26);
await Promise.all(Q.slice(0, 19).map((b) => buy(b, q))); for (const b of Q.slice(19, 24)) await buy(b, q);
await set(q, { part2_at: PAST });
is('новенький стає за чергою', (await buy(Q[24], q)).queue.ahead, 5);
await sql(`update zn_queue_gate set checked_at = '-infinity'`); await sql('select zn_sweep($1)', [site]);
const oq = (await sql(`select o.customer_id, o.num from zn_orders o where series_id = $1 order by id`, [q])).slice(19);
is('чергу обслужено по порядку', oq.map((o) => o.customer_id), Q.slice(19, 25).map((b) => b.id));
is('усі з другої партії', oq.every((o) => o.num > 20), true);

/* ---------- постійні номери ---------- */
const k = await badge('Один', { run: '60', part: '30', starts_at: '2026-02-01T12:00' });
await sql(`update zn_orders set status = 'paid', paid_at = now() where series_id = $1`, [a]);
await sql(`update zn_orders set status = 'cancelled' where series_id = $1 and num = 10`, [a]); // решту № 2–30 тримаємо для власників, тож вільний лише № 10
const hold = async (n) => { const c = (await nums(a)).find((o) => o.num === n).customer_id; return [...A, ...B].find((b) => b.id === c); };
const h5 = await hold(5), h50 = await hold(50), h55 = await hold(55);
await text('keep_hours', '720'); await set(k, { starts_at: new Date(Date.now() - 864e5).toISOString().slice(0, 16) });
x = (await st(h5, k)).keep; is('номер із першої партії чекає зараз', [x.num, x.later, !!x.until], [5, false, true]);
x = (await st(h50, k)).keep; is('номер із другої чекає, дати ще немає', [x.num, x.later, x.until], [50, true, null]);
is('власник № 5 отримав № 5', (await sql(`select num, how from zn_orders where ref = $1`, [(await buy(h5, k)).ref]))[0], { num: 5, how: 'keep' });
const r50 = await buy(h50, k); if (!r50.ref) console.log('№ 50:', JSON.stringify(r50));
const o50 = (await sql(`select num, how from zn_orders where ref = $1`, [r50.ref]))[0] || {};
is('власник № 50 купив раніше: випадковий із першої партії', [o50.num, o50.how], [10, '']);
is('і більше № 50 не тримаємо', (await call('zn_numbers', [S, k])).kept.includes(50), false);
const p2 = new Date(Date.now() - 36e5); await set(k, { part2_at: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv', dateStyle: 'short', timeStyle: 'short' }).format(p2).replace(' ', 'T') });
x = (await st(h55, k)).keep; is('друга партія: № 55 чекає від її старту', [x.num, x.later, Math.round((new Date(x.until) - p2) / 36e5)], [55, false, 720]);
const C = await buyers(2);
is('чужий постійний номер не обрати', (await buy(C[0], k, 55)).error, 'taken');
is('власник № 55 отримав № 55', (await sql(`select num, how from zn_orders where ref = $1`, [(await buy(h55, k)).ref]))[0], { num: 55, how: 'keep' });

/* ---------- без партій усе як було ---------- */
for (const [name, e, open] of [['поле порожнє', { part: '' }, 50], ['не число', { part: 'пів' }, 50], ['більше за тираж', { part: '80' }, 50], ['дорівнює тиражу', { part: '50' }, 50], ['повний набір', { part: '20', set: 'true' }, 50]]) {
  const id = await badge('Три', { run: '50', ...e }); x = await st(null, id); is('партій немає: ' + name, [x.part, x.open], [50, open]);
}
is('гість не кличе внутрішнього', [(await call('zn_hope', [a])).denied, (await call('zn_keep_until', [site, PAST, 1, PAST, 1])).denied], ['42501', '42501']);

/* ---------- 500 людей чекали, відкрилися 500 номерів ---------- */
const big = await badge('Чотири', { run: '1000', part: '500' }), P = await buyers(1010), per = 494; // 500 без № 1 і п'яти сотень
await sql(`insert into zn_orders (site_id, ref, customer_id, kind, series_id, num, title, amount, pay_until)
  select $1, 'S-' || c.n, c.id, 'series', $2, p.g, 'x', 690, now() + interval '1 hour' from (select id, row_number() over (order by id) n from unnest($3::bigint[]) id) c
    join (select g, row_number() over (order by g) n from zn_pool($2) g) p using (n)`, [site, big, P.slice(0, per).map((b) => b.id)]);
await sql(`insert into zn_queue (site_id, series_id, customer_id) select $1, $2, id from unnest($3::bigint[]) id`, [site, big, P.slice(per, per + 500).map((b) => b.id)]);
is('перша партія розібрана', [(await st(null, big)).left, (await st(null, big)).waiting], [0, 500]);
await set(big, { part2_at: PAST });
const t = Date.now(); await sql('select zn_serve($1)', [big]); const ms = Date.now() - t;
const all = (await nums(big)).map((o) => o.num);
is('видано всі номери без повторів', [all.length, new Set(all).size, all.filter((n) => n % 100 === 0 || n === 1).length], [989, 989, 0]);
is('дісталося першим 495 із черги', (await sql(`select count(*)::int n from zn_queue where series_id = $1 and status = 'got' and customer_id <= $2`, [big, P[per + 494].id]))[0].n, 495);
is('останні п\'ятеро чекають далі', (await st(null, big)).waiting, 5);
is('черга на 500 вкладається в 3 секунди (межа Supabase)', ms < 3000, true);

console.log(`Партії: ${good} перевірок пройшло, ${bad} ні. Черга з 500 людей за ${ms} мс.`);
await db.end(); process.exit(bad ? 1 : 0);
