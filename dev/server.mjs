/* Локальний стенд: віддає сайт і замінює Supabase рівно в тому обсязі, який потрібен
   сайту значків та адмінці платформи. База — справжній PostgreSQL на цьому компʼютері
   (окрема база znachky), функції ті самі, що поїдуть у Supabase.
   На живому сайті цього файла немає.

     node dev/server.mjs            сайт і API на http://localhost:3025
     node dev/reset.mjs             створити базу заново з прикладами                */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FILES = path.join(ROOT, 'dev', 'files');
const PORT = Number(process.env.PORT) || 3025;
pg.types.setTypeParser(20, Number); // bigint
pg.types.setTypeParser(1082, (v) => v); // date як текст
const pool = new pg.Pool({ host: 'localhost', user: 'postgres', database: process.env.ZN_DB || 'znachky', max: 20 });

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
// перевірка підпису: та сама функція, що працює в Supabase. Тут вона ще вірить тестовим ключам із dev/sign-demo.mjs і dev/key-demo.mjs
const KEP = '../../platform/supabase/functions/zn-kep/';
const TEST = path.join(ROOT, 'dev', 'files', 'kep-test.der');
async function kep(req, res) {
  const { handle } = await import(KEP + 'handler.ts'), { check } = await import(KEP + 'check.ts');
  const out = await handle(new Request('http://localhost/', { method: 'POST', body: await body(req) }), {
    secret: 'local-stand-only-local-stand-only-local',
    rpc: async (fn, a) => {
      const c = await pool.connect(), k = Object.keys(a);
      try {
        await c.query('begin'); await c.query('set local role service_role');
        const r = await c.query(`select public.${id(fn)}(${k.map((x, i) => `${id(x)} => $${i + 1}`).join(', ')}) as r`, k.map((x) => (typeof a[x] === 'object' ? JSON.stringify(a[x]) : a[x])));
        await c.query('commit'); return r.rows[0].r;
      } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
    },
    check: async (file, text) => {
      const r = await check(file, text);
      return !r.ok && r.error === 'kep_trust' && fs.existsSync(TEST) ? check(file, text, { roots: [new Uint8Array(fs.readFileSync(TEST))], cas: [], anyStatus: true }) : r;
    },
    // сертифікат тестового ключа є лише тут, про решту питаємо справжніх надавачів
    find: async (ids) => {
      const mine = fs.existsSync(TEST) ? fs.readFileSync(TEST) : Buffer.alloc(0);
      return ids.some((x) => mine.includes(Buffer.from('0603551d0e04220420' + x, 'hex'))) ? [new Uint8Array(mine)] : (await import(KEP + 'cmp.ts')).find(ids);
    },
  });
  send(res, out.status, JSON.parse(await out.text()));
}
const id = (s) => { if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw Object.assign(new Error('bad name ' + s), { status: 400 }); return '"' + s + '"'; };

const body = async (req) => { const a = []; for await (const c of req) a.push(c); return Buffer.concat(a); };
const send = (res, status, data, head = {}) => {
  const isBuf = Buffer.isBuffer(data);
  res.writeHead(status, { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...head });
  res.end(data === undefined ? '' : isBuf ? data : JSON.stringify(data));
};

// токен адмінки тут просто номер користувача: стенд слухає лише цей компʼютер
const who = (req) => { const t = String(req.headers.authorization || '').replace(/^Bearer /, ''); return /^local\.[0-9a-f-]{36}\./.test(t) ? t.split('.')[1] : ''; };

async function as(req, fn) {
  const c = await pool.connect(); const uid = who(req);
  try {
    await c.query('begin');
    await c.query(`select set_config('request.uid', $1, true)`, [uid]);
    await c.query('set local role ' + (uid ? 'authenticated' : 'anon'));
    const r = await fn(c); await c.query('commit'); return r;
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}

/* ---------- /rest/v1 : мінімум PostgREST ---------- */
const col = (k) => k.includes('->>') ? `${id(k.split('->>')[0])} ->> '${k.split('->>')[1].replace(/'/g, '')}'` : id(k);
function where(q, vals) {
  const out = [];
  for (const [k, raw] of q) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    let v = raw, not = ''; if (v.startsWith('not.')) { not = 'not '; v = v.slice(4); }
    const op = v.slice(0, v.indexOf('.')), x = v.slice(v.indexOf('.') + 1);
    if (op === 'is') { out.push(`${not}(${col(k)} is ${x === 'null' ? 'null' : x === 'true'})`); continue; }
    if (op === 'in') { vals.push(x.slice(1, -1).split(',').map((s) => s.replace(/^"|"$/g, ''))); out.push(`${not}(${col(k)}::text = any($${vals.length}))`); continue; }
    const sql = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }[op];
    if (!sql) throw Object.assign(new Error('op ' + op), { status: 400 });
    vals.push(x); out.push(`${not}(${col(k)} ${sql} $${vals.length})`);
  }
  return out.length ? ' where ' + out.join(' and ') : '';
}
async function rest(req, res, url) {
  const parts = url.pathname.slice('/rest/v1/'.length).split('/');
  if (parts[0] === 'rpc') {
    const args = JSON.parse((await body(req)).toString() || '{}'), keys = Object.keys(args);
    const sql = `select public.${id(parts[1])}(${keys.map((k, i) => `${id(k)} => $${i + 1}`).join(', ')}) as r`;
    const r = await as(req, (c) => c.query(sql, keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]))));
    return send(res, 200, r.rows[0].r);
  }
  const t = 'public.' + id(parts[0]), q = url.searchParams, vals = [], prefer = String(req.headers.prefer || '');
  const one = String(req.headers.accept || '').includes('pgrst.object');
  let sql;
  if (req.method === 'GET' || req.method === 'HEAD') {
    const sel = (q.get('select') || '*').split(',').map((s) => (s === '*' ? '*' : id(s.trim()))).join(', ');
    sql = `select ${sel} from ${t}${where(q, vals)}`;
    if (q.get('order')) sql += ' order by ' + q.get('order').split(',').map((o) => { const [k, d] = o.split('.'); return col(k) + (d === 'desc' ? ' desc' : ''); }).join(', ');
    sql += ` limit ${Number(q.get('limit')) || 1000} offset ${Number(q.get('offset')) || 0}`;
  } else if (req.method === 'DELETE') sql = `delete from ${t}${where(q, vals)} returning *`;
  else {
    const data = JSON.parse((await body(req)).toString()); const rows = Array.isArray(data) ? data : [data];
    const val = (v) => { vals.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v); return '$' + vals.length; };
    if (req.method === 'PATCH') sql = `update ${t} set ${Object.keys(rows[0]).map((k) => `${id(k)} = ${val(rows[0][k])}`).join(', ')}${where(q, vals)} returning *`;
    else {
      const keys = [...new Set(rows.flatMap(Object.keys))];
      sql = `insert into ${t} (${keys.map(id).join(', ')}) values ${rows.map((r) => '(' + keys.map((k) => (r[k] === undefined ? 'default' : val(r[k]))).join(', ') + ')').join(', ')}`;
      if (prefer.includes('resolution=')) {
        const on = (q.get('on_conflict') || (parts[0] === 'texts' ? 'site_id,key' : 'id')).split(',');
        sql += ` on conflict (${on.map(id).join(', ')}) do update set ${keys.filter((k) => !on.includes(k)).map((k) => `${id(k)} = excluded.${id(k)}`).join(', ')}`;
      }
      sql += ' returning *';
    }
  }
  const r = await as(req, (c) => c.query(sql, vals));
  const back = req.method === 'GET' || prefer.includes('return=representation');
  if (one && back) return r.rows.length === 1 ? send(res, 200, r.rows[0]) : send(res, 406, { code: 'PGRST116', message: 'rows: ' + r.rows.length, details: `The result contains ${r.rows.length} rows` });
  return back ? send(res, 200, r.rows) : send(res, 204);
}

/* ---------- /auth/v1 : вхід в адмінку ---------- */
async function auth(req, res, url) {
  const user = (u) => ({ id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-16T00:00:00Z' });
  const p = url.pathname.slice('/auth/v1/'.length);
  if (p === 'token') {
    const b = JSON.parse((await body(req)).toString());
    const r = b.refresh_token
      ? await pool.query('select id, email from auth.users where id::text = $1', [String(b.refresh_token)])
      : await pool.query('select id, email from auth.users where lower(email) = lower($1) and pass = $2', [b.email, b.password]);
    if (!r.rows[0]) return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
    const u = r.rows[0], exp = Math.floor(Date.now() / 1000) + 86400 * 7;
    return send(res, 200, { access_token: `local.${u.id}.x`, token_type: 'bearer', expires_in: 86400 * 7, expires_at: exp, refresh_token: u.id, user: user(u) });
  }
  if (p === 'user') {
    const r = await pool.query('select id, email from auth.users where id::text = $1', [who(req)]);
    return r.rows[0] ? send(res, 200, user(r.rows[0])) : send(res, 401, { msg: 'no session' });
  }
  return send(res, 204);
}

/* ---------- /storage/v1 : фото й макети ---------- */
const safe = (p) => { const f = path.join(FILES, p); if (!f.startsWith(FILES + path.sep)) throw Object.assign(new Error('path'), { status: 400 }); return f; };
function fileOf(raw, type) { // supabase-js шле файл як multipart
  const m = /boundary=(.+)$/.exec(type || ''); if (!m) return raw;
  const b = Buffer.from('--' + m[1]); let i = raw.indexOf(b);
  while (i >= 0) {
    const n = raw.indexOf(b, i + b.length); if (n < 0) break;
    const part = raw.subarray(i + b.length + 2, n - 2), h = part.indexOf('\r\n\r\n');
    if (/filename=|name=""/.test(part.subarray(0, h).toString())) return part.subarray(h + 4);
    i = n;
  }
  return raw;
}
async function storage(req, res, url) {
  const p = decodeURIComponent(url.pathname.slice('/storage/v1/object/'.length));
  if (req.method === 'GET') {
    const f = safe(p.replace(/^(public|sign|authenticated)\//, ''));
    if (p.startsWith('zn-files') && !who(req)) return send(res, 403, { message: 'access' });
    if (!fs.existsSync(f)) return send(res, 404, { message: 'not found' });
    return send(res, 200, fs.readFileSync(f), { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
  }
  if (p.startsWith('sign/')) {
    const [b, ...n] = p.slice(5).split('/');
    const r = await as(req, (c) => c.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [b, n.join('/')]));
    return r.rows[0] ? send(res, 200, { signedURL: '/object/sign/' + p.slice(5).split('/').map(encodeURIComponent).join('/') + '?token=local' }) : send(res, 400, { message: 'Object not found' });
  }
  if (req.method === 'DELETE') {
    const names = JSON.parse((await body(req)).toString()).prefixes ?? [];
    const r = await as(req, (c) => c.query('delete from storage.objects where bucket_id = $1 and name = any($2) returning name', [p, names]));
    r.rows.forEach((x) => fs.rmSync(safe(p + '/' + x.name), { force: true }));
    return send(res, 200, r.rows);
  }
  const [b, ...n] = p.split('/'), name = n.join('/'), raw = fileOf(await body(req), req.headers['content-type']);
  await as(req, (c) => c.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [b, name]));
  fs.mkdirSync(path.dirname(safe(p)), { recursive: true }); fs.writeFileSync(safe(p), raw);
  return send(res, 200, { Key: p, Id: name, path: name });
}

/* ---------- сам сайт ---------- */
function site(req, res, url) {
  let p = decodeURIComponent(url.pathname); if (p.endsWith('/')) p += 'index.html';
  let f = path.join(ROOT, p);
  if (!f.startsWith(ROOT + path.sep) || /[\\/](dev|node_modules|\.git)[\\/]/.test(f)) return send(res, 404, { message: 'not found' });
  if (!path.extname(f) && fs.existsSync(f + '.html')) f += '.html';
  const ok = fs.existsSync(f) && fs.statSync(f).isFile(); if (!ok) f = path.join(ROOT, '404.html');
  if (!fs.existsSync(f)) return send(res, 404, { message: 'not found' });
  send(res, ok ? 200 : 404, fs.readFileSync(f), { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'OPTIONS') return send(res, 204);
    if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url);
    if (url.pathname === '/functions/v1/zn-kep') return await kep(req, res);
    if (url.pathname.startsWith('/auth/v1/')) return await auth(req, res, url);
    if (url.pathname.startsWith('/storage/v1/')) return await storage(req, res, url);
    site(req, res, url);
  } catch (e) {
    if (!e.code && !e.status) console.error(e); else console.error(req.method, url.pathname, e.code || e.status, e.message);
    send(res, e.status || (e.code === '42501' ? 403 : 400), { code: e.code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Сайт: http://localhost:${PORT}`));
