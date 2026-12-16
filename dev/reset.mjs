/* Локальна база з нуля: ті самі SQL, що підуть у Supabase, плюс приклади (demo.sql).
   Чіпає лише базу znachky (або назву з ZN_DB), інші бази не зачіпає. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DEV = path.dirname(fileURLToPath(import.meta.url));
const DB = process.env.ZN_DB || 'znachky';
const PLATFORM = path.join(DEV, '..', '..', 'platform', 'db');
if (!/^znachky(_[a-z]+)?$/.test(DB)) throw new Error('База має зватися znachky або znachky_…');

const root = new pg.Client({ host: 'localhost', user: 'postgres', database: 'postgres' });
await root.connect();
await root.query(`drop database if exists ${DB} with (force)`);
await root.query(`create database ${DB}`);
await root.end();

const c = new pg.Client({ host: 'localhost', user: 'postgres', database: DB });
await c.connect();
const run = async (file, cut) => {
  let sql = fs.readFileSync(file, 'utf8'); if (cut) sql = cut(sql);
  try { await c.query(sql); console.log('ok  ', path.basename(file)); }
  catch (e) { console.error('ПОМИЛКА', path.basename(file), e.message, e.position ? '…' + sql.slice(Math.max(0, e.position - 120), Number(e.position) + 80) : ''); process.exit(1); }
};
await run(path.join(DEV, 'shim.sql'));
await run(path.join(PLATFORM, 'schema.sql'));
await run(path.join(PLATFORM, 'site-url.sql'));
// зі складу потрібні лише дві перевірки прав
await run(path.join(PLATFORM, 'migration-stock.sql'), (s) => s.slice(s.indexOf('create or replace function public.stock_can_edit'), s.indexOf('-- Зняти відкладене за одним кошиком')));
await run(path.join(PLATFORM, 'np-ttn.sql'), (s) => s.slice(s.indexOf('create table if not exists public.np_settings'), s.indexOf(');', s.indexOf('create table if not exists public.np_settings')) + 2));
await run(path.join(PLATFORM, 'admin-connect.sql'), (s) => s.slice(0, s.search(/^update public\.sites/m) > 0 ? s.search(/^update public\.sites/m) : undefined));
await run(path.join(PLATFORM, 'migration-znachky.sql'));
await run(path.join(PLATFORM, 'migration-znachky-site.sql'));
await run(path.join(PLATFORM, 'migration-znachky.sql')); // повторний запуск має бути безпечним
await run(path.join(PLATFORM, 'migration-znachky-site.sql'));
if (!process.argv.includes('--clean')) await run(path.join(DEV, 'demo.sql'));
fs.rmSync(path.join(DEV, 'files'), { recursive: true, force: true });
await c.end();
