/* Перевірка самого js/kep.js, того файлу, який отримує браузер:  node dev/kep/test.mjs
   Кожен формат ключа відкриваємо, підписуємо код і віддаємо справжній серверній перевірці.  */
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto, randomBytes } from 'node:crypto';
import dstu7564 from 'dstu7564';
import { kupyna, kupynaMac } from './kupyna.mjs';
import * as make from './make.mjs';

const { check } = await import('../../../platform/supabase/functions/zn-kep/check.ts');
const CODE = fs.readFileSync(new URL('../../js/kep.js', import.meta.url), 'utf8'), SAMPLE = new URL('./node_modules/jkurwa/test/data/', import.meta.url);
let good = 0, bad = 0;
const is = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? good++ : bad++; if (!ok) console.log('✗', name, '\n   є:', JSON.stringify(a), '\n   має бути:', JSON.stringify(b)); };

// потік браузера: лише обчислення. Якби kep.js звернувся до мережі чи сховища, він би тут упав
function worker() {
  const box = { crypto: webcrypto, console, atob, btoa, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView, postMessage: (m) => { box.said = m; } };
  box.self = box; vm.createContext(box); vm.runInContext(CODE, box);
  return (d) => { box.said = null; box.onmessage({ data: d }); return box.said; };
}
const TEXT = 'Luterra Sign\nПідтвердження особи\nКод: ABCDE-12345\n', roots = [];
const open = (files, password) => { const w = worker(); return { w, r: w({ do: 'open', password, files: [files].flat().map((bytes) => ({ bytes: new Uint8Array(bytes) })) }) }; };
async function through(name, files, password, k, found = []) {
  const t = performance.now(), { w, r } = open(files, password); if (!r.ok) return is(name, r, 'відкрито');
  const s = w({ do: 'sign', text: TEXT, at: Date.now(), certs: found.map((x) => new Uint8Array(x)) }); if (!s.ok) return is(name, s, 'підписано');
  const c = await check(new Uint8Array(s.file), TEXT, { roots: [new Uint8Array(k.cert)], cas: [], anyStatus: true });
  is(name, [r.ready, c.ok, c.person?.last, c.person?.tin], [!found.length, true, 'Коваленко', '1234567890']);
  console.log('  ' + name + ': ' + Math.round(performance.now() - t) + ' мс');
  return s.file;
}

// власна швидка «Купина» має збігатися з бібліотечною
let same = 0; for (let i = 0; i < 200; i++) { const x = randomBytes(i), key = randomBytes(1 + (i % 90)); same += kupyna(x).equals(dstu7564.computeHash(32, x)) && Buffer.from(kupynaMac(key)(x)).equals(dstu7564.computeKmac(key, x, 32)); }
is('«Купина» збігається з бібліотекою', same, 200);

const k = await make.person('КОВАЛЕНКО', 'ОЛЕНА ІГОРІВНА', '1234567890', 'pw'), other = await make.person('ЧУЖИЙ', 'ІВАН', '9999999999', 'pw');
const PW = 'Пароль-1';
const signature = await through('.jks', k.jks, 'pw', k);
await through('.dat, сертифікат від надавача', make.dat(k, 'simple1'), 'simple1', k, [other.cert, k.cert]);
await through('.dat і .cer поруч', [make.dat(k, 'simple1'), k.cert], 'simple1', k);
await through('.cer обрано першим', [k.cert, make.dat(k, 'simple1')], 'simple1', k);
await through('.cer у вигляді тексту', [make.dat(k, 'simple1'), Buffer.from('-----BEGIN CERTIFICATE-----\n' + k.cert.toString('base64').replace(/.{64}/g, '$&\n') + '\n-----END CERTIFICATE-----\n')], 'simple1', k);
await through('.pfx із сертифікатом', make.pfx(k, 'simple1'), 'simple1', k);
await through('«Калина»', make.kalyna(k, 'simple1'), 'simple1', k, [k.cert]);
// кириличний пароль програми для ключів беруть у Windows-1251, деякі нові в UTF-8
await through('кирилиця, Windows-1251', make.dat(k, Buffer.from([0xcf, 0xe0, 0xf0, 0xee, 0xeb, 0xfc, 0x2d, 0x31])), PW, k, [k.cert]);
await through('кирилиця, UTF-8', make.dat(k, Buffer.from(PW, 'utf8')), PW, k, [k.cert]);

const say = (files, password) => { const { r } = open(files, password); return r.ok || r.error; };
is('інший пароль, .jks', say(k.jks, 'pW'), 'kep_pass');
is('інший пароль, .dat', say(make.dat(k, 'simple1'), 'simple2'), 'kep_pass');
is('інший пароль, .pfx', say(make.pfx(k, 'simple1'), 'simple2'), 'kep_pass');
is('інший пароль, «Калина»', say(make.kalyna(k, 'simple1'), 'simple2'), 'kep_pass');
is('не ключ', say(Buffer.from('просто текст, а не ключ, і досить довгий, щоб мати що читати'), 'x'), 'kep_key');
is('порожній файл', say(Buffer.alloc(0), 'x'), 'kep_key');
is('обрізаний .jks', say(k.jks.subarray(0, 120), 'pw'), 'kep_key');
is('лише сертифікат', say(k.cert, 'x'), 'kep_key');
is('ключ RSA', say(await make.rsa('simple1'), 'simple1'), 'kep_algo');

/* Файл Key-6.dat, як його пише програма ІІТ, зі зразків бібліотеки */
const iit = open(fs.readFileSync(new URL('STORE_A040.dat', SAMPLE)), 'password');
is('Key-6.dat від ІІТ відкрито', [iit.r.ok, iit.r.ready, iit.r.ids.length >= 2, iit.r.ids.every((x) => /^[0-9a-f]{64}$/.test(x))], [true, false, true, true]);
is('Key-6.dat, інший пароль', say(fs.readFileSync(new URL('STORE_A040.dat', SAMPLE)), 'Password'), 'kep_pass');
is('сертифіката немає', iit.w({ do: 'sign', text: TEXT, at: Date.now(), certs: [] }).error, 'kep_cert');
is('чужий сертифікат', open(make.dat(k, 'p'), 'p').w({ do: 'sign', text: TEXT, at: Date.now(), certs: [new Uint8Array(other.cert)] }).error, 'kep_cert');
is('номер ключа збігається із сертифікатом', open(make.dat(k, 'p'), 'p').r.ids.some((x) => k.cert.toString('hex').includes('0603551d0e04220420' + x)), true);

const day = 86400_000;
is('строк минув', open(k.jks, 'pw').w({ do: 'sign', text: TEXT, at: Date.now() + 90 * day, certs: [] }).error, 'kep_expired');
is('чужий текст не проходить', (await check(new Uint8Array(signature), TEXT + ' ', { roots: [new Uint8Array(k.cert)], cas: [], anyStatus: true })).error, 'kep_other');
is('справжні корені тестовому ключу не вірять', (await check(new Uint8Array(signature), TEXT)).error, 'kep_trust');
// у відповіді потоку не має бути ні ключа, ні пароля
const secret = k.priv.d.buf8(), out = Buffer.from(signature).toString('hex'), hex = Buffer.from(secret).toString('hex').replace(/^0+/, '');
is('у підписі немає ключа', [out.includes(hex), out.includes(Buffer.from(Buffer.from(hex.length % 2 ? '0' + hex : hex, 'hex')).reverse().toString('hex'))], [false, false]);
is('два підписи різні', Buffer.from(await through('.jks удруге', k.jks, 'pw', k)).equals(Buffer.from(signature)), false);

console.log(`\nПройшло ${good}, не пройшло ${bad}`); process.exit(bad ? 1 : 0);
