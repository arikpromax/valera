/* Міста й села, де є Нова пошта: data/np/<номер області>.json, рядок [назва, код, «село» чи «селище»].
   Оновити перелік: node dev/np-cities.mjs (близько 10 секунд). Порядок областей — AREAS у js/np.js. */
import fs from 'node:fs';
const AREAS = [...fs.readFileSync(new URL('../js/np.js', import.meta.url), 'utf8').match(/AREAS = \[(.*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const ask = async (modelName, calledMethod, methodProperties, tries = 3) => {
  try {
    const r = await fetch('https://api.novaposhta.ua/v2.0/json/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ apiKey: '', modelName, calledMethod, methodProperties }) });
    const j = await r.json(); if (!j.success) throw new Error(j.errors.join(', ')); return j;
  } catch (e) { if (tries > 1) return ask(modelName, calledMethod, methodProperties, tries - 1); throw e; }
};
const page = (n) => ask('Address', 'getCities', { Limit: '500', Page: String(n) });
// у дужках буває район, область і все разом у різному порядку. Область уже обрано, лишаємо тільки решту
const clean = (d, area) => {
  const [, name, rest = ''] = d.trim().match(/^([^(]*)\(?(.*)$/);
  const more = rest.replace(/\)\s*$/, '').replace(/[А-ЯІЇЄҐ][^\s,(]*?,?\s*обл[а-я]*\.?/g, '').replace(area, '').replace(/([,.])[\s,.]*$|^[\s,.]+/g, '').replace(/р-н[\s,.]*$/, 'р-н').trim();
  return name.trim() + (more && !/^(місто|село|селище|селище міського типу)$/.test(more) ? ` (${more})` : '');
};
const first = await page(1), all = [...first.data], rest = Array.from({ length: Math.ceil(first.info.totalCount / 500) - 1 }, (_, i) => i + 2);
await Promise.all(Array.from({ length: 6 }, async () => { for (let n; (n = rest.shift());) all.push(...(await page(n)).data); }));
if (all.length !== first.info.totalCount) throw new Error(`отримали ${all.length} з ${first.info.totalCount}, файли не міняємо`);

const by = AREAS.map(() => []);
for (const c of all) {
  const i = AREAS.indexOf(c.AreaDescription); if (i < 0) { console.log('невідома область:', c.Description, c.AreaDescription); continue; }
  const kind = c.SettlementTypeDescription.replace(' міського типу', '');
  by[i].push([clean(c.Description, c.AreaDescription), c.Ref, ...(kind === 'місто' ? [] : [kind])]);
}
// Однойменні села розрізняє район: беремо його з першого-ліпшого відділення, а запис без відділень зайвий.
// Місто й село в одному районі розрізняє слово «село»
const same = (a) => a.filter((c) => a.filter((x) => x[0] === c[0]).length > 1), twins = by.flatMap(same), empty = new Set();
await Promise.all(Array.from({ length: 6 }, async () => { for (let c; (c = twins.shift());) {
  const w = (await ask('AddressGeneral', 'getWarehouses', { CityRef: c[1], Limit: '1', Page: '1' })).data[0];
  if (!w) empty.add(c); else if (w.SettlementRegionsDescription && !c[0].includes('(')) c.region = w.SettlementRegionsDescription.replace(/\s*р-н\.?$/, '') + ' р-н';
} }));
by.forEach((a, i) => {
  by[i] = a = a.filter((c) => !empty.has(c)); a.forEach((c) => { if (c.region) c[0] += ` (${c.region})`; });
  same(a).forEach((c) => { if (c[2]) c[0] = c[0].endsWith(')') ? c[0].replace(/\)$/, `, ${c[2]})`) : `${c[0]} (${c[2]})`; });
});
const dir = new URL('../data/np/', import.meta.url); fs.mkdirSync(dir, { recursive: true });
by.forEach((a, i) => {
  a.sort((x, y) => x.length - y.length || x[0].localeCompare(y[0], 'uk')); // спершу міста, далі села й селища
  const twice = same(a).map((c) => c[0]); if (twice.length) console.log(AREAS[i], 'однакові назви:', twice.join('; '));
  if (!a.length) throw new Error('порожня область ' + AREAS[i]);
  fs.writeFileSync(new URL(i + '.json', dir), JSON.stringify(a).replaceAll('],[', '],\n['));
});
console.log(`${by.flat().length} міст і сіл (без відділень пропущено ${empty.size}), ${AREAS.length} областей`);
