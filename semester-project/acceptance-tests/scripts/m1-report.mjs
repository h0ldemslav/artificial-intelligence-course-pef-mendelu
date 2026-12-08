// Výpočet M1 z Playwright JSON reportu: node scripts/m1-report.mjs results/results.json [varianta]
import { readFileSync } from 'node:fs';
import { STORIES, FEATURES, storyOf } from './stories.mjs';

const [file = 'results/results.json', variant = process.env.VARIANT ?? '?'] = process.argv.slice(2);
const report = JSON.parse(readFileSync(file, 'utf-8'));
const rows = [];
const walk = (s) => {
  for (const spec of s.specs ?? []) for (const t of spec.tests ?? []) {
    const last = t.results?.[t.results.length - 1];
    rows.push({ title: spec.title, project: t.projectName, passed: t.status === 'expected' && last?.status === 'passed', status: last?.status ?? t.status, error: (last?.error?.message ?? '').split('\n')[0].slice(0, 160) });
  }
  for (const c of s.suites ?? []) walk(c);
};
for (const s of report.suites ?? []) walk(s);

const acc = rows.filter((r) => r.project === 'acceptance' && storyOf(r.title));
const con = rows.filter((r) => r.project === 'contract');
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + ' %' : '–');
const sum = (list) => [list.filter((r) => r.passed).length, list.length];

const [p, n] = sum(acc);
const out = [];
out.push(`# M1 – výsledek akceptačních testů (varianta ${variant})`, '');
out.push(`**M1 = ${p} / ${n} = ${pct(p, n)}** (cíl ≥ 80 %, hypotéza H1)`, '');
for (const prio of ['Must', 'Should']) {
  const [a, b] = sum(acc.filter((r) => STORIES[storyOf(r.title)]?.[0] === prio));
  out.push(`- ${prio}: ${a} / ${b} = ${pct(a, b)}`);
}
const [cp, cn] = sum(con);
out.push(`- Shoda s kontraktem (nepočítá se do M1): ${cp} / ${cn} = ${pct(cp, cn)}`, '');

out.push('## Po funkcích (jeden běh = jedna funkce)', '', '| Funkce | Prošlo | Celkem | M1 |', '|---|--:|--:|--:|');
for (const [f, name] of Object.entries(FEATURES)) {
  const [a, b] = sum(acc.filter((r) => storyOf(r.title)?.startsWith(f + '.')));
  out.push(`| ${f} ${name} | ${a} | ${b} | ${pct(a, b)} |`);
}
out.push('', '## Po příbězích', '', '| Příběh | Priorita | Prošlo | Celkem | M1 |', '|---|---|--:|--:|--:|');
for (const [id, [prio, name]] of Object.entries(STORIES)) {
  const [a, b] = sum(acc.filter((r) => storyOf(r.title) === id));
  out.push(`| US-${id} ${name} | ${prio} | ${a} | ${b} | ${pct(a, b)} |`);
}
const failed = acc.filter((r) => !r.passed);
if (failed.length) {
  out.push('', '## Neprošlé testy', '', '| Test | Stav | Důvod |', '|---|---|---|');
  for (const r of failed) out.push(`| ${r.title} | ${r.status} | ${r.error.replace(/\|/g, '\\|')} |`);
}
console.log(out.join('\n'));
