// Тестові ключі різних форматів. Справжніх ключів у проєкті немає й не має бути
import { Priv } from 'jkurwa';
import gost89 from 'gost89';
import dstu7624 from 'dstu7624';
import { randomBytes } from 'node:crypto';
import { open } from './key.mjs';
import { kupynaMac } from './kupyna.mjs';

const { load } = await import('../../../platform/supabase/functions/zn-kep/check.ts');
const { createKeyStore } = await import('../../../platform/supabase/functions/zn-kep/lib/ua_cryptography.js');
export const algos = gost89.compat.algos();

export async function person(last, given, tin, password, days = 30, id = `TINUA-${tin}`) {
  await load();
  const k = createKeyStore(`CN=${last} ${given}, SN=${last}, G=${given}, SERIALNUMBER=${id}, C=UA`, 'key', 257, days, 0, password);
  return { jks: Buffer.from(k.keyStore), cert: Buffer.from(k.certificate), priv: open([{ bytes: k.keyStore }], password).state.keys[0] };
}

const der = (tag, ...parts) => { const b = Buffer.concat(parts.map((x) => Buffer.from(x))), l = b.length; return Buffer.concat([Buffer.from(l < 128 ? [tag, l] : l < 256 ? [tag, 0x81, l] : [tag, 0x82, l >> 8, l & 255]), b]); };
const oid = (s) => { const n = s.split('.').map(Number), out = [n[0] * 40 + n[1]]; for (const v of n.slice(2)) { const p = [v & 127]; for (let x = v >> 7; x; x >>= 7) p.unshift((x & 127) | 128); out.push(...p); } return der(6, out); };
const int = (v) => der(2, v < 128 ? [v] : [v >> 8, v & 255]);
const NULL = [5, 0];

// PBES2 за ГОСТ: так зберігають .dat, .pk8 і .zs2
export const dat = (k, password) => k.priv.to_pbes2(password, algos);

// PBES2 на «Калині» й «Купині»
export function kalyna(k, password) {
  const salt = randomBytes(32), iv = randomBytes(32), iters = 10000, raw = k.priv.to_asn1(), n = 32 - (raw.length % 32), mac = kupynaMac(Buffer.from(password));
  let u = mac(Buffer.concat([salt, Buffer.from([0, 0, 0, 1])])); const key = Buffer.from(u);
  for (let i = 1; i < iters; i++) { u = mac(u); for (let j = 0; j < 32; j++) key[j] ^= u[j]; }
  const kdf = der(0x30, oid('1.2.840.113549.1.5.12'), der(0x30, der(4, salt), int(iters), der(0x30, oid('1.2.804.2.1.1.1.1.2.2.4'), NULL)));
  const enc = der(0x30, oid('1.2.804.2.1.1.1.1.1.3.5.2'), der(0x30, der(4, iv)));
  return der(0x30, der(0x30, oid('1.2.840.113549.1.5.13'), der(0x30, kdf, enc)), der(4, dstu7624.cbcEncrypt(key, iv, Buffer.concat([raw, Buffer.alloc(n, n)]))));
}

// PKCS#12: ключ і сертифікат у різних мішках, обидва під паролем
export function pfx(k, password) {
  const data = (b) => der(0x30, oid('1.2.840.113549.1.7.1'), der(0xa0, der(4, b)));
  const keys = der(0x30, der(0x30, oid('1.2.840.113549.1.12.10.1.2'), der(0xa0, dat(k, password))));
  const s = algos.storesave(der(0x30, der(0x30, oid('1.2.840.113549.1.12.10.1.3'), der(0xa0, der(0x30, oid('1.2.840.113549.1.9.22.1'), der(0xa0, der(4, k.cert)))))), 'PBES2', password, randomBytes(8), randomBytes(32));
  const kdf = der(0x30, oid('1.2.840.113549.1.5.12'), der(0x30, der(4, s.salt), int(10000), der(0x30, oid('1.2.804.2.1.1.1.1.1.2'), NULL)));
  const alg = der(0x30, oid('1.2.840.113549.1.5.13'), der(0x30, kdf, der(0x30, oid('1.2.804.2.1.1.1.1.1.1.3'), der(0x30, der(4, s.iv), der(4, s.sbox)))));
  const certs = der(0x30, oid('1.2.840.113549.1.7.6'), der(0xa0, der(0x30, int(0), der(0x30, oid('1.2.840.113549.1.7.1'), alg, der(0x80, s.body)))));
  return der(0x30, int(3), data(der(0x30, data(keys), certs)));
}

// Ключ RSA під звичайним AES: наш КЕП таким не буває
export async function rsa(password) {
  const { generateKeyPairSync } = await import('node:crypto');
  return generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'der', cipher: 'aes-256-cbc', passphrase: password });
}
export { Priv };
