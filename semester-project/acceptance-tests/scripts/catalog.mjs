// Vygeneruje katalog testů z Playwright --list (testy se nespouštějí).
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { STORIES, storyOf, idOf } from './stories.mjs';

const json = JSON.parse(execSync('npx playwright test --list --reporter=json --project=acceptance', { encoding: 'utf-8', maxBuffer: 1 << 26 }));
const titles = [];
const walk = (s) => { for (const sp of s.specs ?? []) titles.push(sp.title); for (const c of s.suites ?? []) walk(c); };
for (const s of json.suites ?? []) walk(s);

const out = ['# Katalog akceptačních testů (M1)', '', 'Vygenerováno skriptem `npm run catalog` z testů ve složce `tests/`. Testy běží proti REST API podle `openAPI.yaml`.', ''];
let total = 0;
for (const [id, [prio, name]] of Object.entries(STORIES)) {
  const list = titles.filter((t) => storyOf(t) === id);
  total += list.length;
  out.push(`## US-${id} ${name} · ${prio}`, '', '| ID | AK | Ověřuje |', '|---|---|---|');
  for (const t of list) {
    const m = t.match(/^AT-\S+\s+\[([^\]]+)\]\s+(.*)$/);
    out.push(`| ${idOf(t)} | ${m?.[1] ?? ''} | ${(m?.[2] ?? t).replace(/\|/g, '\\|')} |`);
  }
  out.push('');
}
out.splice(4, 0, `Celkem **${total}** automatizovaných akceptačních testů pro ${Object.keys(STORIES).length} příběhů (Must + Should).`, '');
out.push(readFileSync('rucni-kontrola.md', 'utf-8'));
console.log(out.join('\n'));
