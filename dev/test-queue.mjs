/* Перевірка черги на окремій базі znachky_queue:  node dev/test-queue.mjs */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DEV = path.dirname(fileURLToPath(import.meta.url));
process.env.ZN_DB = 'znachky_queue';
execFileSync(process.execPath, [path.join(DEV, 'reset.mjs'), '--clean'], { env: process.env, stdio: ['ignore', 'ignore', 'inherit'] });
pg.types.setTypeParser(20, Number);
const db = new pg.Pool({ host: 'localhost', user: 'postgres', database: 'znachky_queue', max: 30 });

let good = 0, bad = 0;
const is = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? good++ : bad++; if (!ok) console.log('✗', name, '\n   є:', JSON.stringify(a), '\n   має бути:', JSON.stringify(b)); };
const sql = async (q, v = []) => (await db.query(q, v)).rows;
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
const [s1, s2] = (await sql(`select id from items where collection = 'series' order by sort_order`)).map((r) => r.id);
const set = (id, x) => sql(`update items set price = '490', extra = extra || $2 where id = $1`, [id, x]);
const text = (k, v) => sql(`update texts set value = $2 where site_id = ${site} and key = $1`, [k, v]);
let seq = 0;
// покупці одразу з відкритим кабінетом: паролі тут ні до чого
async function buyers(n) {
  const from = seq + 1; seq += n;
  return sql(`with c as (insert into zn_customers (site_id, email, phone, last_name, first_name, verified_at)
      select $1, 'q' || g || '@t.test', '38067' || (1000000 + g), 'Тест', 'Номер' || g, now() from generate_series($2::int, $3::int) g returning id, email)
    select id, email, zn_open(id) as token from c order by id`, [site, from, seq]);
}
const buy = (b, id = s1, ...n) => call('zn_buy', [S, b.token, id, ...n]);
const st = async (b, id = s1) => (await call('zn_state', [S, b ? b.token : null])).series.find((x) => x.id === id);
const at = async (b, id = s1) => { const q = (await st(b, id)).queue; return q ? q.ahead : null; };
await sql(`insert into auth.users (email, pass) values ('own@t', 'x'), ('other@t', 'x')`);
const [own, other] = (await sql(`select id from auth.users order by email desc`)).map((r) => r.id);
await sql(`insert into profiles (user_id, site_id, role) values ($1, $2, 'owner')`, [own, site]);
await sql(`insert into profiles (user_id, site_id, role) select $1, id, 'owner' from sites where slug = 'sushiboom'`, [other]);
const adm = (a, id, d = {}, u = own) => call('zn_admin', [site, a, id, d], u);

/* ---------- доступ ---------- */
for (const t of ['zn_queue', 'zn_queue_gate', 'zn_snap']) {
  const c = await db.connect(); let code = '';
  for (const role of ['anon', 'authenticated']) { try { await c.query('begin'); await c.query('set local role ' + role); await c.query('select * from public.' + t); } catch (e) { code += e.code; } finally { await c.query('rollback'); } }
  c.release(); is('таблиця закрита: ' + t, code, '4250142501');
}
for (const [f, a] of [['zn_serve', [s1]], ['zn_join', [site, s1, 1]], ['zn_place', [s1, 1]], ['zn_unpaid', [s1]], ['zn_shared', [site]], ['zn_snapshot', [site]]]) is('гість не кличе ' + f, (await call(f, a)).denied, '42501');
is('вийти з черги без входу', (await call('zn_leave', [S, 'x', s1])).error, 'auth');

/* ---------- стати в чергу й дочекатися: 3 номери (2, 3, 4), решта в черзі ---------- */
await text('hold_minutes', '15'); await text('queue_minutes', '60');
await set(s1, { run: '4', starts_at: '2026-01-01T12:00', theme: 'Черга' });
const b = await buyers(9), first = []; for (const x of b.slice(0, 6)) first.push(await buy(x));
is('перші троє купили', first.slice(0, 3).map((r) => !!r.ref), [true, true, true]);
is('решта бачить своє місце', first.slice(3).map((r) => [r.ok, r.queue.ahead, r.queue.unpaid]), [[true, 0, 3], [true, 1, 3], [true, 2, 3]]);
is('натиснув ще раз: місце те саме', (await buy(b[4])).queue.ahead, 1);
is('хто купив, у чергу не стає', (await buy(b[0])).error, 'already');
let g = await st(null);
is('гість бачить чергу без свого місця', [g.left, g.unpaid, g.waiting, g.queue, g.mine], [0, 3, 3, null, null]);
let me = await call('zn_me', [S, b[4].token]);
is('черга в кабінеті', me.queue.map((q) => [q.series, q.title, q.ahead, q.unpaid]), [[s1, 'Княгиня Ольга', 1, 3]]);
is('свій номер у розібраному тиражі: зайнято, і в чергу не ставить', [(await buy(b[6], s1, 3)).error, await at(b[6])], ['taken', null]);

is('перший відмовився', (await call('zn_order', [S, b[0].token, first[0].ref, 'cancel', {}])).ok, true);
let x = await st(b[3]);
is('значок одразу в наступного', [!!x.mine, x.queue, Math.round((new Date(x.hold) - Date.now()) / 60000)], [true, null, 60]);
is('номер той самий, що звільнився', (await sql(`select count(distinct num)::int n from zn_orders where status <> 'cancelled'`))[0].n, 3);
is('номер із черги сховано до оплати', (await call('zn_me', [S, b[3].token])).orders[0].num, null);
is('черга посунулась', [await at(b[4]), await at(b[5])], [0, 1]);
is('хто відмовився, стає в кінець', (await buy(b[0])).queue.ahead, 2);
is('вийшов із черги', [(await call('zn_leave', [S, b[5].token, s1])).ok, await at(b[5]), await at(b[0])], [true, null, 1]);

await sql(`update zn_orders set pay_until = now() - interval '1 second' where customer_id = $1`, [b[1].id]);
await call('zn_state', [S, null]);
is('не оплатив вчасно: значок наступному', [!!(await st(b[4])).mine, (await st(b[1])).mine], [true, null]);

// номер звільнився повз чергу (скажімо, лот знято): новенький не обганяє
await sql(`update zn_orders set status = 'cancelled' where customer_id = $1 and status = 'wait'`, [b[2].id]);
is('новенький стає за тим, хто чекає', (await buy(b[6])).queue.ahead, 1);
await sql(`update zn_queue_gate set checked_at = now() - interval '1 minute'`);
is('а значок у того, хто чекав', !!(await st(b[0])).mine, true);

/* ---------- адмінка ---------- */
await buy(b[7]); await buy(b[8]);
let q = (await call('zn_admin_data', [site, 'orders', null], own)).queue;
is('власник бачить чергу', q.map((r) => [r.name, r.title, r.unpaid]), [6, 7, 8].map((i) => ['Тест Номер' + (i + 1), 'Княгиня Ольга', 3]));
is('чужий власник не бачить', (await call('zn_admin_data', [site, 'orders', null], other)).error, 'access');
is('чужий власник не прибере', (await adm('queue_drop', q[0].id, {}, other)).error, 'access');
is('власник прибрав із черги', [(await adm('queue_drop', q[1].id)).ok, await at(b[7]), await at(b[8])], [true, null, 1]);
is('двічі не прибрати', (await adm('queue_drop', q[1].id)).error, 'late');
await sql(`update zn_customers set blocked = true where id = $1`, [b[6].id]);
const o3 = (await sql(`select id from zn_orders where customer_id = $1 and status = 'wait'`, [b[3].id]))[0];
is('власник скасував', (await adm('order_cancel', o3.id)).ok, true);
is('заблокованого пропускаємо', [!!(await st(b[8])).mine, (await sql(`select status from zn_queue where customer_id = $1 order by id desc limit 1`, [b[6].id]))[0].status], [true, 'wait']);
await sql(`update zn_customers set blocked = false where id = $1`, [b[6].id]);

/* ---------- усе оплачено ---------- */
for (const r of await sql(`select id from zn_orders where status = 'wait'`)) await adm('order_paid', r.id);
await sql(`update zn_queue_gate set checked_at = now() - interval '1 minute'`);
g = await st(null);
is('усе оплачено: черга закрита', [g.left, g.unpaid, g.waiting], [0, 0, 0]);
is('далі тільки «розкуплено»', (await buy(b[7])).error, 'soldout');
is('після оплати часу на оплату немає', (await st(b[8])).hold, null);

/* ---------- постійний номер: значок того ж напряму, номери 2–4 закріплені ---------- */
await set(s2, { run: '4', starts_at: '2026-06-01T12:00', theme: 'Черга' });
await sql(`update items set extra = extra || jsonb_build_object('starts_at', to_char(now() at time zone 'Europe/Kyiv' - interval '1 hour', 'YYYY-MM-DD"T"HH24:MI')) where id = $1`, [s2]);
is('вільних немає, але постійні можуть не викупити: черга', (await buy(b[7], s2)).queue.ahead, 0);
is('власник постійного номера проходить без черги', !!(await buy(b[8], s2)).ref, true);
await sql(`update items set extra = extra || jsonb_build_object('starts_at', to_char(now() at time zone 'Europe/Kyiv' - interval '49 hours', 'YYYY-MM-DD"T"HH24:MI')) where id = $1`, [s2]);
await sql(`update zn_queue_gate set checked_at = now() - interval '1 minute'`);
is('48 годин минуло: значок тому, хто чекав', !!(await st(b[7], s2)).mine, true);

/* ---------- закритий продаж ---------- */
const z = await buyers(3); for (const y of z) await buy(y, s2);
is('хтось чекає', (await st(null, s2)).waiting > 0, true);
await set(s2, { closed: 'true' }); await sql(`update zn_queue_gate set checked_at = now() - interval '1 minute'`);
is('власник завершив продаж: черга закрита', (await st(null, s2)).waiting, 0);

/* ---------- натовп: 400 людей на 100 номерів, потім половина не платить ---------- */
await sql(`delete from zn_queue`); await sql(`delete from zn_orders`);
await set(s1, { run: '102' }); // без 1 і 100
const crowd = await buyers(400), t0 = Date.now();
const res = await Promise.all(crowd.flatMap((c) => [buy(c), buy(c)])), ms = Date.now() - t0;
is('без збоїв', res.filter((r) => r.denied).slice(0, 2), []);
is('продано рівно тираж', (await sql(`select count(*)::int o, count(distinct num)::int n, count(distinct customer_id)::int c from zn_orders where status = 'wait'`))[0], { o: 100, n: 100, c: 100 });
is('решта в черзі, кожен раз', (await sql(`select count(*)::int o, count(distinct customer_id)::int c from zn_queue where status = 'wait'`))[0], { o: 300, c: 300 });
const line = (await sql(`select customer_id from zn_queue where status = 'wait' order by at, id`)).map((r) => r.customer_id);
await sql(`update zn_orders set pay_until = now() - interval '1 second' where id in (select id from zn_orders where status = 'wait' order by id limit 50)`);
call.asIs = true;
const polls = await Promise.all(crowd.slice(0, 200).flatMap((c, i) => [call('zn_state', [S, c.token]), i % 4 ? call('zn_me', [S, c.token]) : buy(c)]));
call.asIs = false;
is('під час роздачі без збоїв', polls.filter((r) => r.denied).slice(0, 2), []);
await sql(`update zn_queue_gate set checked_at = now() - interval '1 minute'`); await call('zn_state', [S, null]);
is('роздано рівно те, що звільнилось', (await sql(`select count(*)::int o, count(distinct num)::int n, count(distinct customer_id)::int c from zn_orders where status = 'wait'`))[0], { o: 100, n: 100, c: 100 });
const got = (await sql(`select customer_id from zn_queue where status = 'got' order by at, id`)).map((r) => r.customer_id);
is('саме першим 50 у черзі', got, line.slice(0, 50));

/* ---------- кілька швидких натискань тієї ж людини саме тоді, коли значки закінчуються ---------- */
call.asIs = true;
let stuck = [];
for (let round = 0; round < 12; round++) {
  await sql(`delete from zn_queue`); await sql(`delete from zn_queue_gate`); await sql(`delete from zn_orders`);
  await set(s1, { run: '12' });
  const r = await Promise.all(crowd.slice(round * 30, round * 30 + 30).flatMap((c, i) => [buy(c), buy(c), buy(c), i % 5 ? call('zn_state', [S, c.token]) : call('zn_leave', [S, c.token, s1])]));
  stuck = stuck.concat(r.filter((x) => x.denied).map((x) => x.message));
  const n = (await sql(`select count(*)::int o, count(distinct num)::int n from zn_orders where status = 'wait'`))[0];
  if (n.o !== 11 || n.n !== 11) stuck.push('продано ' + JSON.stringify(n));
}
is('швидкі повторні натискання не блокують одне одного', [...new Set(stuck)], []);

/* ---------- спільний стан: раз на секунду для всіх, а своє кожен бачить одразу ---------- */
const nap = (t) => new Promise((ok) => setTimeout(ok, t));
await sql(`delete from zn_queue`); await sql(`delete from zn_orders`); await set(s1, { run: '12' });
await sql(`update zn_snap set at = '-infinity'`); const [p1, p2] = crowd;
is('залишок до покупки', (await st(p1)).left, 11);
const paid = await buy(p1); is('куплено', paid.ok, true);
is('свій значок видно одразу', (await st(p1)).mine, paid.ref);
is('чужий значок не показуємо', [(await st(p2)).mine, (await st()).mine ?? null], [null, null]);
await nap(1100); is('залишок для всіх не старший за секунду', [(await st()).left, (await st(p2)).left], [10, 10]);
const seen = async () => (await sql('select at::text as at from zn_snap'))[0].at, before = await seen();
await nap(1100); const many = await Promise.all(crowd.slice(0, 200).map((c) => call('zn_state', [S, c.token])));
is('200 людей разом: усі отримали стан', many.filter((r) => !r.ok || r.series.length !== many[0].series.length).length, 0);
is('знімок оновився', (await seen()) > before, true);

console.log(`Черга: ${good} перевірок пройшло, ${bad} ні. 800 натискань від 400 людей за ${ms} мс.`);
await db.end(); process.exit(bad ? 1 : 0);
