/* Підтвердження особи підписом від початку до кінця на окремій базі znachky_kep:  node dev/test-kep.mjs
   Підписи тут справжні за будовою, але зроблені тестовими ключами. Саму перевірку КЕП на офіційних
   зразках ЦЗО робить platform/supabase/tests/zn-kep.test.ts                                    */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DEV = path.dirname(fileURLToPath(import.meta.url)), FN = '../../platform/supabase/functions/zn-kep/';
const { check, load } = await import(FN + 'check.ts'), { handle } = await import(FN + 'handler.ts'), { createKeyStore, sign } = await import(FN + 'lib/ua_cryptography.js');
const { open, sign: seal } = await import('./kep/key.mjs'), { dat } = await import('./kep/make.mjs');
await load();
process.env.ZN_DB = 'znachky_kep';
execFileSync(process.execPath, [path.join(DEV, 'reset.mjs'), '--clean'], { env: process.env, stdio: ['ignore', 'ignore', 'inherit'] });
pg.types.setTypeParser(20, Number);
const db = new pg.Pool({ host: 'localhost', user: 'postgres', database: 'znachky_kep', max: 12 });

let good = 0, bad = 0;
const is = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? good++ : bad++; if (!ok) console.log('✗', name, '\n   є:', JSON.stringify(a), '\n   має бути:', JSON.stringify(b)); };
const sql = async (q, v = []) => (await db.query(q, v)).rows;
async function call(fn, args = [], role = 'anon', uid = '') {
  const c = await db.connect();
  try {
    await c.query('begin'); await c.query(`select set_config('request.uid', $1, true)`, [uid]); await c.query('set local role ' + role);
    const r = (await c.query(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, args.map((a) => (a && typeof a === 'object' ? JSON.stringify(a) : a)))).rows[0].r;
    await c.query('commit'); return r;
  } catch (e) { await c.query('rollback'); return { denied: e.code, message: e.message }; } finally { c.release(); }
}
const S = 'znachky', site = (await sql(`select id from sites where slug = $1`, [S]))[0].id;
const text = (k, v) => sql(`update texts set value = $2 where site_id = ${site} and key = $1`, [k, v]);
const people = await sql(`with c as (insert into zn_customers (site_id, email, phone, last_name, first_name)
    select $1, 'k' || g || '@t.test', '38067' || (2000000 + g), 'Як', 'Написав' from generate_series(1, 6) g returning id, email)
  select id, email, zn_open(id) as token from c order by id`, [site]);
await sql(`insert into zn_secrets (customer_id, site_id, pass_hash) select id, site_id, 'x' from zn_customers where email <> 'k6@t.test'`);
const [a, b, c, d, e, f] = people;
const row = async (x) => (await sql(`select last_name l, first_name f, middle_name m, verified_via via, verified_note note, verified_at is not null v from zn_customers where id = $1`, [x.id]))[0];
await sql(`insert into auth.users (email, pass) values ('own@t', 'x')`);
const own = (await sql(`select id from auth.users where email = 'own@t'`))[0].id;
await sql(`insert into profiles (user_id, site_id, role) values ($1, $2, 'owner')`, [own, site]);
const adm = (act, id, data = {}) => call('zn_admin', [site, act, id, data], 'authenticated', own);

/* ---------- підпис людини ---------- */
const keys = [];
const person = (last, given, tin) => { const k = createKeyStore(`CN=${last} ${given}, SN=${last}, G=${given}, SERIALNUMBER=TINUA-${tin}, C=UA`, 'k', 257, 30, 0, 'p'); keys.push(k.certificate); return k; };
const signed = (k, t) => sign(k.keyStore, 'p', undefined, [{ name: 'luterra-sign-kod.txt', content: new TextEncoder().encode(t) }], 0, 0, 0, false, []);
const named = (fn, o) => { const k = Object.keys(o); return { q: `select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, v: k.map((x) => (typeof o[x] === 'object' ? JSON.stringify(o[x]) : o[x])) }; };
const env = {
  secret: 'test-only-test-only-test-only-test-only', check: (x, t) => check(x, t, { roots: keys, cas: [], anyStatus: true }),
  rpc: async (fn, o) => {
    const cl = await db.connect(), { q, v } = named(fn, o);
    try { await cl.query('begin'); await cl.query('set local role service_role'); const r = (await cl.query(q, v)).rows[0].r; await cl.query('commit'); return r; } catch (x) { await cl.query('rollback'); throw x; } finally { cl.release(); }
  },
};
const post = async (x, d) => (await handle(new Request('http://x/', { method: 'POST', body: JSON.stringify({ site: S, token: x.token, ...d }) }), env)).json();
const full = (x, file) => post(x, { file: Buffer.from(file).toString('base64') });
const send = async (x, file) => { const { person: _, ...r } = await full(x, file); return r; }; // кого підтверджено, дивимось окремо
const start = (x) => call('zn_kep_start', [S, x.token]);

/* ---------- доступ ---------- */
for (const role of ['anon', 'authenticated']) {
  is(role + ' не читає завдання', (await call('zn_kep_task', [S, a.token], role)).denied, '42501');
  is(role + ' не підтверджує сам себе', (await call('zn_kep_done', [S, a.token, 'a'.repeat(64), { last: 'Я', first: 'Я' }], role)).denied, '42501');
  const cl = await db.connect(); let code = ''; try { await cl.query('begin'); await cl.query('set local role ' + role); await cl.query('select * from public.zn_kep'); } catch (x) { code = x.code; } finally { await cl.query('rollback'); cl.release(); }
  is(role + ' не бачить кодів', code, '42501');
}
is('за замовчуванням вимкнено', (await start(a)).error, 'kep_off');
await text('kep_on', '1');
is('без входу', (await call('zn_kep_start', [S, 'x'])).error, 'auth');

/* ---------- звичайний шлях ---------- */
const ivan = person('ПЕТРЕНКО', 'ІВАН ПЕТРОВИЧ', '1111111111'), olha = person('Коваль', 'Ольга Іванівна', '2222222222');
is('підпис без коду', (await send(a, signed(ivan, 'щось'))).error, 'kep_old');
const file = await start(a);
is('файл', [file.ok, file.name, file.text.includes(a.email), /Код: [A-Z0-9]{6,}/.test(file.text)], [true, 'luterra-sign-kod.txt', true, true]);
is('удруге той самий файл', (await start(a)).text, file.text);
const other = await start(b);
is('код у кожного свій', other.text === file.text, false);
is('чужий код', (await send(a, signed(ivan, other.text))).error, 'kep_other');
is('змінений файл', (await send(a, signed(ivan, file.text + ' '))).error, 'kep_other');
is('не підписаний', (await send(a, new TextEncoder().encode(file.text))).error, 'kep_file');
is('після невдач не підтверджено', (await row(a)).v, false);
const mine = signed(ivan, file.text);
is('невдача нікого не називає', 'person' in await full(a, signed(ivan, file.text + ' ')), false);
is('підтверджено, покупцю сказано кого', await full(a, mine), { ok: true, person: { last: 'Петренко', first: 'Іван', middle: 'Петрович', code: '1111111111', issuer: 'ПЕТРЕНКО ІВАН ПЕТРОВИЧ' } });
is('ПІБ із підпису', await row(a), { l: 'Петренко', f: 'Іван', m: 'Петрович', via: 'kep', note: 'ПЕТРЕНКО ІВАН ПЕТРОВИЧ', v: true });
is('код використано', (await sql(`select count(*) n from zn_kep where customer_id = $1`, [a.id]))[0].n, 0);
is('той самий файл удруге', (await send(a, mine)).error, 'kep_done');
is('чужий профіль тим самим файлом', (await send(b, mine)).error, 'kep_other');
is('новий код уже не потрібен', (await start(a)).error, 'kep_done');
const all = JSON.stringify(await sql(`select row_to_json(x) j from zn_customers x`)) + JSON.stringify(await sql(`select row_to_json(x) j from zn_secrets x`));
is('податкового номера в базі немає', all.includes('1111111111'), false);
const me = (await call('zn_me', [S, a.token])).me;
is('покупець бачить', [me.verified, me.via, 'tax_hash' in me, me.code, me.issuer, !!me.verified_at], [true, 'kep', false, '1111', 'ПЕТРЕНКО ІВАН ПЕТРОВИЧ', true]);
is('у стані для всіх сторінок цифр номера немає', 'code' in (await call('zn_state', [S, a.token])).me, false);
await call('zn_profile', [S, a.token, { last: 'Інший', first: 'Хтось', phone: '0671234567' }]);
is('імені після підпису не змінити', [(await row(a)).l, (await row(a)).f], ['Петренко', 'Іван']);

/* ---------- одна людина — один профіль ---------- */
is('та сама людина в іншому профілі', (await send(b, signed(ivan, other.text))).error, 'kep_taken');
is('другий профіль не підтверджено', (await row(b)).v, false);
is('інша людина', await send(b, signed(olha, (await start(b)).text)), { ok: true });
const view = (await call('zn_admin_data', [site, 'customers', null], 'authenticated', own));
const seen = (view.rows ?? view.customers ?? view.items ?? view.list ?? []).find?.((x) => x.id === a.id);
is('власник бачить надавача, але не відбиток', [seen?.via, seen?.verified_note, JSON.stringify(view).includes('tax_hash')], ['kep', 'ПЕТРЕНКО ІВАН ПЕТРОВИЧ', false]);
is('зняти підтвердження', [(await adm('cust_unverify', a.id)).ok, (await sql(`select verified_code c from zn_customers where id = $1`, [a.id]))[0].c], [true, '']);
is('після зняття людина підтверджується в іншому профілі', await send(c, signed(ivan, (await start(c)).text)), { ok: true });

// двоє вкладок одночасно
const pair = person('Мельник', 'Олена Ігорівна', '3333333333'), [dt, et] = [(await start(d)).text, (await start(e)).text];
const race = await Promise.all([send(d, signed(pair, dt)), send(e, signed(pair, et)), send(d, signed(pair, dt)), send(e, signed(pair, et))]);
is('одночасно підтверджено рівно один профіль', [race.filter((r) => r.ok).length, (await sql(`select count(*) n from zn_customers where id = any($1) and verified_at is not null`, [[d.id, e.id]]))[0].n], [1, 1]);

/* ---------- файл ключа без сертифіката: як це робить браузер ---------- */
const g = (await sql(`with c as (insert into zn_customers (site_id, email, phone, last_name, first_name) values ($1, 'k7@t.test', '380672000099', 'Як', 'Написав') returning id, email) select id, email, zn_open(id) as token from c`, [site]))[0];
await sql(`insert into zn_secrets (customer_id, site_id, pass_hash) values ($1, $2, 'x')`, [g.id, site]);
const taras = person('ШЕВЧУК', 'ТАРАС ОЛЕГОВИЧ', '5555555555'), key = open([{ bytes: dat({ priv: open([{ bytes: taras.keyStore }], 'p').state.keys[0] }, 'secret-1') }], 'secret-1');
let asked = null; env.find = async (ids) => { asked = ids; return ids.some((i) => Buffer.from(taras.certificate).includes(Buffer.from('0603551d0e04220420' + i, 'hex'))) ? [taras.certificate] : []; };
is('у файлі сертифіката немає', key.ready, false);
is('пошук без початку підтвердження', [(await post(g, { keys: key.ids })).error, asked], ['kep_old', null]);
is('пошук без входу', [(await post({ token: 'x' }, { keys: key.ids })).error, asked], ['auth', null]);
const go = await start(g); is('сервер каже свій час', Math.abs(Date.parse(go.now) - Date.now()) < 60000, true);
for (const [n, keys] of Object.entries({ порожньо: [], забагато: Array(5).fill('a'.repeat(64)), адреса: ['http://x/' + 'a'.repeat(55)], 'не рядок': [1] })) is('пошук, сміття: ' + n, [(await post(g, { keys })).error, asked], ['kep_key', null]);
is('невідомий ключ', (await post(g, { keys: ['a'.repeat(64)] })).error, 'kep_cert');
const got = await post(g, { keys: key.ids }); is('сертифікат знайдено', [got.ok, got.certs?.length], [true, 1]);
is('підтверджено файлом ключа', [await send(g, seal(key.state, go.text, Date.parse(go.now), got.certs.map((c) => Buffer.from(c, 'base64')))), (await row(g)).l], [{ ok: true }, 'Шевчук']);
is('після підтвердження пошук закрито', (await post(g, { keys: key.ids })).error, 'kep_done');

/* ---------- реєстрація без ПІБ: його дає ключ ---------- */
const reg = (n, x = {}) => call('zn_register', [S, { email: `n${n}@t.test`, password: 'password1', phone: '0672000500', ...x }]);
const nameless = await reg(1); is('без ПІБ можна', nameless.ok, true);
is('половина ПІБ не годиться', [(await reg(2, { last: 'Лише' })).error, (await reg(2, { middle: 'Іванович' })).error], ['name', 'name']);
is('телефон зберігається й без ПІБ', (await call('zn_profile', [S, nameless.token, { last: '', first: '', middle: '', phone: '0672000501' }])).ok, true);
is('половина ПІБ у профілі', (await call('zn_profile', [S, nameless.token, { last: 'Лише', phone: '0672000501' }])).error, 'name');
const nid = (await sql(`select id from zn_customers where email = 'n1@t.test'`))[0].id;
is('менеджер не підтверджує людину без імені', [(await adm('cust_verify', nid)).error, (await row({ id: nid })).v], ['name', false]);
is('ключ вписує ПІБ сам', [await send(nameless, signed(person('Гнатюк', 'Марія Степанівна', '6666666666'), (await start(nameless)).text)), (await row({ id: nid })).l], [{ ok: true }, 'Гнатюк']);
await text('kep_on', '0'); is('без ключів ПІБ обовʼязкове', (await reg(3)).error, 'name'); await text('kep_on', '1');
await text('verify_required', '0'); is('купують без підтвердження: ПІБ обовʼязкове', (await reg(3)).error, 'name'); await text('verify_required', '1');

/* ---------- межі ---------- */
const last = person('Бондар', 'Юрій', '4444444444'), ft = (await start(f)).text;
await sql(`update zn_kep set created_at = now() - interval '25 hours' where customer_id = $1`, [f.id]);
is('старий код', (await send(f, signed(last, ft))).error, 'kep_old');
const again = (await start(f)).text; is('через добу код новий', again === ft, false);
await sql(`update zn_kep set tries = 30, tries_day = current_date where customer_id = $1`, [f.id]);
is('31-ша спроба за день', (await send(f, signed(last, again))).error, 'kep_limit');
await sql(`update zn_kep set tries_day = current_date - 1 where customer_id = $1`, [f.id]);
await sql(`update zn_customers set blocked = true where id = $1`, [f.id]);
is('заблокований', ['auth', 'blocked'].includes((await send(f, signed(last, again))).error), true);
await sql(`update zn_customers set blocked = false where id = $1`, [f.id]);
await text('kep_on', '0'); is('вимкнули посеред дороги', (await send(f, signed(last, again))).error, 'kep_off'); await text('kep_on', '1');
is('без рядка для відбитка нікого не підтверджуємо', [(await send(f, signed(last, again))).error, (await row(f)).v], ['server', false]);
await sql(`insert into zn_secrets (customer_id, site_id, pass_hash) values ($1, $2, 'x')`, [f.id, site]);
const fresh = (await start(f)).text;
is('наступного дня знову можна; без по батькові теж', [await send(f, signed(last, fresh)), (await row(f)).m], [{ ok: true }, '']);

console.log(`КЕП: ${good} перевірок пройшло, ${bad} ні.`);
await db.end(); process.exit(bad ? 1 : 0);
