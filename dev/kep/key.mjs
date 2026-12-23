/* Файл ключа КЕП: відкрити паролем, знайти свій сертифікат, підписати рядок.
   Працює в окремому потоці браузера (worker.mjs). Тут немає жодного звернення до мережі:
   ключ і пароль нікуди не йдуть, назовні виходить лише готовий підпис.                     */
import { Priv, Certificate, models } from 'jkurwa';
import gost89 from 'gost89';
import dstu7624 from 'dstu7624';
import sha1 from 'js-sha1';
import { Buffer } from 'buffer';
import { kupyna as hash7564, kupynaMac } from './kupyna.mjs';

export class KepError extends Error {}
const stop = (code) => { throw new KepError(code); };

const gostAlgo = gost89.compat.algos();
const gost = (d) => gostAlgo.hash(d); gost.algo = 'Gost34311';
const kupyna = (d) => hash7564(d); kupyna.algo = 'Dstu7564-256';

/* ---------- Паролі й контейнери ---------- */

// Програми для ключів беруть пароль у кодуванні Windows-1251; латиниця й цифри в ньому такі самі
const CP = 'ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—\u0098™љ›њќћџ\u00a0ЎўЈ¤Ґ¦§Ё©Є«¬\u00ad®Ї°±Ііґµ¶·ё№є»јЅѕї';
function cp1251(s) {
  const out = [];
  for (const ch of s) {
    const c = ch.codePointAt(0), i = CP.indexOf(ch);
    if (c < 128) out.push(c); else if (c >= 0x410 && c <= 0x44f) out.push(c - 0x410 + 0xc0); else if (i >= 0) out.push(0x80 + i); else return null;
  }
  return Buffer.from(out);
}

// Новіші файли зашифровано «Калиною», а ключ до них виводиться з пароля «Купиною»
function kalyna(p, pw) {
  const mac = kupynaMac(pw); let u = mac(Buffer.concat([p.salt, Buffer.from([0, 0, 0, 1])])); const key = Buffer.from(u);
  for (let i = 1; i < p.iters; i++) { u = mac(u); for (let j = 0; j < 32; j++) key[j] ^= u[j]; }
  return dstu7624.cbcDecrypt(key, p.iv, p.body);
}
const algo = { ...gostAlgo, storeload: (p, pw) => (p.kdf === 'Dstu7564mac-256' ? kalyna(p, pw)
  : gostAlgo.storeload(p, p.format === 'PBES2' && pw.length > 32 ? gost(pw) : pw)) }; // довгий пароль HMAC спершу згортає

function der(b, i) {
  let l = b[i + 1], at = i + 2;
  if (l & 128) { let n = l & 127; if (!n || n > 3) stop('kep_key'); l = 0; while (n--) l = l * 256 + b[at++]; }
  if (at + l > b.length) stop('kep_key');
  return { from: at, to: at + l };
}

// Java-сховище (.jks): так зберігає ключі ПриватБанк
function jks(b, password) {
  const pw = Buffer.alloc(password.length * 2); for (let i = 0; i < password.length; i++) pw.writeUInt16BE(password.charCodeAt(i), i * 2);
  let at = 12; const n = (size) => { const v = size === 2 ? b.readUInt16BE(at) : b.readUInt32BE(at); at += size; return v; }, cut = (l) => { const v = b.subarray(at, at + l); at += l; return v; };
  const keys = [], certs = [], cert = () => { cut(n(2)); certs.push(Buffer.from(cut(n(4)))); };
  if (b.readUInt32BE(4) !== 2) stop('kep_key');
  for (let left = b.readUInt32BE(8); left > 0; left--) {
    const kind = n(4); cut(n(2)); at += 8;
    if (kind === 2) { cert(); continue; }
    if (kind !== 1) stop('kep_key');
    const box = cut(n(4)); for (let c = n(4); c > 0; c--) cert();
    const seq = der(box, 0), oid = der(box, seq.from), raw = der(box, oid.to), data = box.subarray(raw.from, raw.to);
    const open = Buffer.from(data.subarray(20, -20)); let mask = data.subarray(0, 20);
    for (let i = 0; i < open.length; i += 20) { mask = Buffer.from(sha1.array(Buffer.concat([pw, mask]))); for (let j = 0; j < 20 && i + j < open.length; j++) open[i + j] ^= mask[j]; }
    if (sha1(Buffer.concat([pw, open])) !== Buffer.from(data.subarray(-20)).toString('hex')) stop('kep_pass');
    try { keys.push(...Priv.from_asn1(open, true).keys); } catch { /* ключ RSA чи ECDSA: такі не читаємо */ }
  }
  if (!keys.length) stop('kep_algo');
  return { keys, certs };
}

// AES, 3DES і старі шифри PKCS#12: так лежать ключі RSA й ECDSA, а КЕП у файлі буває лише за ДСТУ
const FOREIGN = ['60864801650304', '2a864886f70d0307', '2a864886f70d010c01'];

function container(b, password) {
  if (b.length > 8 && b.readUInt32BE(0) === 0xfeedfeed) return jks(b, password);
  let err;
  for (const pw of [cp1251(password), Buffer.from(password, 'utf8')].filter((x, i, a) => x && !(i && a[0]?.equals(x)))) {
    try { const s = Priv.from_protected(b, pw, algo); if (s.keys.length) return s; err = 'kep_algo'; }
    catch (e) { err = /either PBES2/.test(e.message) ? 'kep_key' : 'kep_pass'; }
    if (err !== 'kep_pass') break;
  }
  const h = b.toString('hex');
  return stop(err === 'kep_key' && b[0] === 0x30 && FOREIGN.some((x) => h.includes(x)) ? 'kep_algo' : err);
}

/* ---------- Сертифікат ---------- */

function read(raw) {
  try { const c = Certificate.from_pem(Buffer.from(raw)); return c.pubkey && c.extension ? c : null; } catch { return null; }
}
const fits = (c, priv) => { try { return priv.pub_match(c.pubkey) && c.canUseFor('sign'); } catch { return false; } };
const alive = (c, at) => { try { return c.verifyTime(at); } catch { return false; } };
const person = (c) => /TINUA-\d{10}/.test(c.as_asn1().toString('latin1'));

/* ---------- Те, що бачить потік ---------- */

/** files: [{name, bytes}] — файл ключа й, за потреби, файл сертифіката поруч */
export function open(files, password) {
  let store = null, err = 'kep_key'; const certs = [];
  for (const f of files) {
    let b = Buffer.from(f.bytes); if (b[0] === 0x51) b = b.subarray(6); // деякі файли мають зайвий початок
    const c = read(b); if (c) { certs.push(c); continue; }
    if (store) continue;
    try { store = container(b, password); } catch (e) { err = e instanceof KepError ? e.message : 'kep_key'; if (err === 'kep_pass') break; }
  }
  if (!store) stop(err);
  for (const raw of store.certs) { const c = read(raw); if (c) certs.push(c); }
  const s = { keys: store.keys, certs, ids: store.keys.flatMap((k) => { const p = k.pub().serialize(); return [gost(p).toString('hex'), kupyna(p).toString('hex')]; }) };
  return { state: s, ids: s.ids, ready: pairs(s).length > 0 };
}

const pairs = (s) => s.keys.flatMap((priv) => s.certs.filter((c) => fits(c, priv)).map((cert) => ({ priv, cert })));

/** text — рядок від сервера, at — час сервера (мс), found — сертифікати від надавача */
export function sign(s, text, at, found = []) {
  for (const raw of found) { const c = read(raw); if (c) s.certs.push(c); }
  const all = pairs(s); if (!all.length) stop('kep_cert');
  const now = all.filter((x) => alive(x.cert, at)); if (!now.length) stop('kep_expired');
  // у файлі може лежати й печатка: беремо ключ людини, а з кількох сертифікатів найновіший
  const { priv, cert } = now.sort((a, b) => person(b.cert) - person(a.cert) || b.cert.valid.from - a.cert.valid.from)[0];
  const hash = kupyna(cert.pubkey.serialize()).equals(cert.extension.subjectKeyIdentifier) ? kupyna : gost;
  const m = new models.Message({ type: 'signedData', cert, data: null, dataHash: hash(Buffer.from(text, 'utf8')), signer: priv, hash, signTime: Math.floor(at / 1000) });
  return new Uint8Array(m.as_asn1());
}
