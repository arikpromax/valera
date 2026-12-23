// «Купина»-256 (ДСТУ 7564:2014) на 32-бітних числах. Бібліотека dstu7564 рахує на BigInt, і файл
// ключа на «Калині» відкривався б на телефоні хвилину: пароль там проганяють тисячі разів.
// Таблиці взято з неї ж; збіг результатів перевіряє test.mjs
import rows from 'dstu7564/subrowcol.js';
import { Buffer } from 'buffer';

const T = new Uint32Array(8 * 256 * 2);
rows.forEach((row, r) => { const b = Uint8Array.from(row.flat ? row.flat() : row), v = new DataView(b.buffer); for (let i = 0; i < 512; i++) T[r * 512 + i] = v.getUint32(i * 4, true); });

const A = new Uint32Array(16), B = new Uint32Array(16);
function mix(s, d) { // підстановка, зсув рядків і перемішування стовпців за один прохід таблицями
  for (let c = 0; c < 8; c++) {
    const at = (r) => ((c - r) & 7) * 2;
    const a0 = s[at(0)], a1 = s[at(1)], a2 = s[at(2)], a3 = s[at(3)], a4 = s[at(4) + 1], a5 = s[at(5) + 1], a6 = s[at(6) + 1], a7 = s[at(7) + 1];
    const i0 = (a0 & 255) << 1, i1 = 512 + ((a1 >>> 8 & 255) << 1), i2 = 1024 + ((a2 >>> 16 & 255) << 1), i3 = 1536 + (a3 >>> 24 << 1);
    const i4 = 2048 + ((a4 & 255) << 1), i5 = 2560 + ((a5 >>> 8 & 255) << 1), i6 = 3072 + ((a6 >>> 16 & 255) << 1), i7 = 3584 + (a7 >>> 24 << 1);
    d[c * 2] = T[i0] ^ T[i1] ^ T[i2] ^ T[i3] ^ T[i4] ^ T[i5] ^ T[i6] ^ T[i7];
    d[c * 2 + 1] = T[i0 + 1] ^ T[i1 + 1] ^ T[i2 + 1] ^ T[i3 + 1] ^ T[i4 + 1] ^ T[i5 + 1] ^ T[i6 + 1] ^ T[i7 + 1];
  }
}
function P(s) {
  for (let r = 0; r < 10; r += 2) {
    for (let c = 0; c < 8; c++) s[c * 2] ^= (c << 4) ^ r; mix(s, B);
    for (let c = 0; c < 8; c++) B[c * 2] ^= (c << 4) ^ (r + 1); mix(B, s);
  }
}
function plus(s, r) {
  for (let c = 0; c < 8; c++) { const lo = s[c * 2] + 0xf0f0f0f3; s[c * 2] = lo; s[c * 2 + 1] += (0x00f0f0f0 | (((7 - c) << 4) ^ r) << 24) + (lo > 0xffffffff ? 1 : 0); }
}
function Q(s) { for (let r = 0; r < 10; r += 2) { plus(s, r); mix(s, B); plus(B, r + 1); mix(B, s); } }

const M = new Uint32Array(16);
function block(h, v, at) {
  for (let i = 0; i < 16; i++) { M[i] = v.getUint32(at + i * 4, true); A[i] = h[i] ^ M[i]; }
  P(A); Q(M); for (let i = 0; i < 16; i++) h[i] ^= A[i] ^ M[i];
}
const pad = (len) => len + 13 + ((64 - ((len + 13) & 63)) & 63); // 0x80, нулі, довжина у 12 байтах
function padded(b, total = b.length) { // total — довжина всього повідомлення, якщо початок уже враховано
  const p = new Uint8Array(pad(b.length)); p.set(b); p[b.length] = 0x80; new DataView(p.buffer).setUint32(p.length - 12, total * 8, true); return p;
}
const feed = (h, p) => { const v = new DataView(p.buffer, p.byteOffset); for (let i = 0; i < p.length; i += 64) block(h, v, i); };
function finish(h) { A.set(h); P(A); const o = new Uint8Array(64), v = new DataView(o.buffer); for (let i = 0; i < 16; i++) v.setUint32(i * 4, h[i] ^ A[i], true); return o.slice(32); }
const start = () => { const h = new Uint32Array(16); h[0] = 64; return h; };

export function kupyna(data) { const h = start(); feed(h, padded(data)); return Buffer.from(finish(h)); }

/** Код автентичності на «Купині»: ключ враховуємо один раз, далі рахуємо скільки завгодно повідомлень */
export function kupynaMac(key) {
  const base = start(), k = padded(key), tail = Uint8Array.from(key, (x) => ~x & 255); feed(base, k);
  return (msg) => { const h = base.slice(), m = padded(msg); feed(h, m); feed(h, padded(tail, k.length + m.length + tail.length)); return finish(h); };
}
