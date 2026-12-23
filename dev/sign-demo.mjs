/* Локальний стенд: «підписати» файл із кодом тестовим ключем, якому вірить лише цей стенд.
     node dev/sign-demo.mjs шлях/luterra-sign-kod.txt [Прізвище] ["Імʼя По батькові"] [РНОКПП]
   Поруч зʼявиться той самий файл із кінцівкою .p7s. На живому сайті такий підпис не пройде.   */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'files');
const { load } = await import('../../platform/supabase/functions/zn-kep/check.ts');
const { createKeyStore, sign } = await import('../../platform/supabase/functions/zn-kep/lib/ua_cryptography.js');

const [file, last = 'ТЕСТЕНКО', given = 'Тарас Іванович', tin = '1234567890'] = process.argv.slice(2);
if (!file) { console.error('Вкажіть файл із кодом'); process.exit(1); }
await load();
const k = createKeyStore(`CN=${last} ${given}, SN=${last}, G=${given}, SERIALNUMBER=TINUA-${tin}, C=UA`, 'key', 257, 30, 0, 'demo');
fs.mkdirSync(FILES, { recursive: true });
fs.writeFileSync(path.join(FILES, 'kep-test.der'), k.certificate);
fs.writeFileSync(file + '.p7s', sign(k.keyStore, 'demo', undefined, [{ name: path.basename(file), content: new Uint8Array(fs.readFileSync(file)) }], 0, 0, 0, false, []));
console.log('Підписано:', file + '.p7s');
