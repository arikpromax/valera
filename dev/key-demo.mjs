/* Локальний стенд: тестовий файл ключа, якому вірить лише цей стенд.
     node dev/key-demo.mjs [Прізвище] ["Імʼя По батькові"] [РНОКПП]
   У dev/files зʼявляться kep-test.jks (як у ПриватБанку, сертифікат усередині) і kep-test.dat
   (як Key-6.dat, сертифікат треба шукати). Пароль до обох: demo. На живому сайті вони не пройдуть. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { person, dat } from './kep/make.mjs';

const FILES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'files');
const [last = 'ТЕСТЕНКО', given = 'Тарас Іванович', tin = '1234567890'] = process.argv.slice(2);
const k = await person(last, given, tin, 'demo');
fs.mkdirSync(FILES, { recursive: true });
fs.writeFileSync(path.join(FILES, 'kep-test.der'), k.cert); fs.writeFileSync(path.join(FILES, 'kep-test.jks'), k.jks); fs.writeFileSync(path.join(FILES, 'kep-test.dat'), dat(k, 'demo'));
console.log('Готово: dev/files/kep-test.jks і dev/files/kep-test.dat, пароль demo');
