// js/kep.js — один файл без зовнішніх звернень; js/kep-licenses.txt — ліцензії використаних бібліотек
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '..', '..', 'js');
const lib = path.join(HERE, 'node_modules', 'jkurwa', 'lib');
const r = await build({
  entryPoints: [path.join(HERE, 'worker.mjs')], outfile: path.join(OUT, 'kep.js'), bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  charset: 'utf8', legalComments: 'none', metafile: true, define: { global: 'globalThis' }, inject: [path.join(HERE, 'shim.mjs')],
  banner: { js: '/* Luterra Sign: читання файлу ключа КЕП у браузері. Збирається з dev/kep (npm run build). Бібліотеки й ліцензії: kep-licenses.txt */' },
  plugins: [{ name: 'browser-parts', setup(b) {
    b.onResolve({ filter: /^jkurwa$/ }, () => ({ path: path.join(lib, 'index.js') }));
    b.onResolve({ filter: /(^|\/)rand(\.js)?$/ }, (a) => (a.importer.startsWith(lib) ? { path: path.join(lib, 'rand.browser.js') } : null));
    b.onResolve({ filter: /^fs$/ }, () => ({ path: 'fs', namespace: 'none' }));
    b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export default {}' }));
  } }],
});
const code = fs.readFileSync(path.join(OUT, 'kep.js'), 'utf8');
const net = code.match(/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|indexedDB|localStorage)\b/g);
if (net) { fs.rmSync(path.join(OUT, 'kep.js')); console.error('У збірці є звернення назовні:', [...new Set(net)].join(', ')); process.exit(1); }
const used = [...new Set(Object.keys(r.metafile.inputs).map((f) => /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(f)?.[1]).filter(Boolean))].sort();
fs.writeFileSync(path.join(OUT, 'kep-licenses.txt'), 'Бібліотеки з відкритим кодом у файлі kep.js\n\n' + used.map((n) => {
  const d = path.join(HERE, 'node_modules', n), p = JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')), l = fs.readdirSync(d).find((x) => /^licen[cs]e/i.test(x));
  const who = typeof p.author === 'string' ? p.author : p.author?.name ?? '', url = typeof p.repository === 'string' ? p.repository : p.repository?.url ?? '';
  return `=== ${p.name} ${p.version} — ${p.license}\n${who.replace(/\s*<[^>]*>/, '')}\n${url}\n${l ? '\n' + fs.readFileSync(path.join(d, l), 'utf8').trim() + '\n' : ''}`;
}).join('\n'));
console.log('js/kep.js', Math.round(code.length / 1024) + ' КБ;', used.join(', '));
