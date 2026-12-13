# Závěrečná zpráva semestrálního projektu: Multiagentní systém pro vývoj registračního systému akcí Junáka

- **Řešitelský tým:** Anna Šmikmátorová, Patrik Michl, Erik Praunsperger, Daniil Astapenko
- **Partner / cílový uživatel:** Junák – český skaut, z. s.
- **Datum závěrečné evaluace:** 13. 12. 2026
- **Hodnocené zmrazené commity:** Varianta A (`mvp-metagpt`) `d9ab1d1` · Varianta B (`mvp-langgraph`) `f1c9658` · Varianta C (`mvp-openhands`) `839fc64`

## Obsah

- [1. Shrnutí](#1-shrnutí)
- [2. Metodika a průběh experimentu](#2-metodika-a-průběh-experimentu)
  - [2.1 Princip vertikálních řezů a skrytých akceptačních testů](#21-princip-vertikálních-řezů-a-skrytých-akceptačních-testů)
  - [2.2 Reálné odchylky během experimentu](#22-reálné-odchylky-během-experimentu)
- [3. Srovnávací tabulka všech metrik](#3-srovnávací-tabulka-všech-metrik-a-vs-b-vs-c)
  - [3.1 Souhrnné statické a runtime metriky](#31-souhrnné-statické-a-runtime-metriky)
  - [3.2 Rozpad lidských zásahů](#32-rozpad-lidských-zásahů-m20-podle-milníků)
- [4. Vyhodnocení hypotéz H1–H7](#4-vyhodnocení-hypotéz-h1h7)
- [5. Odpovědi na výzkumné otázky](#5-odpovědi-na-výzkumné-otázky-vo1vo4)
- [6. Kvalitativní rozbor](#6-kvalitativní-rozbor-srovnání-mas-vs-single-agent-selhání-a-bolestivá-místa)
- [7. Omezení studie](#7-omezení-studie-a-nevyhodnocené-metriky)
- [8. Doporučení pro Junák](#8-doporučení-pro-junák--český-skaut-a-další-vývoj)
- [9. Odevzdané výstupy a odkazy](#9-odevzdané-výstupy-a-odkazy)

---

## 1. Shrnutí

Cílem semestrálního týmového projektu bylo experimentálně ověřit, do jaké míry dokáže multiagentní systém (MAS) postavený na volně dostupných nástrojích a bezplatných (free-tier) jazykových modelech vytvořit z reálného komplexního zadání převzatelné MVP registračního systému akcí pro organizaci **Junák – český skaut, z. s.** — přičemž člověk vystupuje pouze jako kontrolor milníků. Zadaný systém sjednocuje dosavadní rozdělení do dvou oddělených nástrojů: má pod správou Junáka pokrýt registraci jednotlivců, registraci skupin včetně zákonné ochrany nezletilých (< 18 let k datu začátku akce), 6 uživatelských rolí s přístupovou maticí ke 4 kategoriím osobních a zdravotních údajů, přihlašování na programy s omezenou kapacitou pod nárazovou zátěží, administraci akce s CSV exporty a auditní log (29 uživatelských příběhů v oblastech F1–F9).

Ze stejných zmrazených specifikací byly paralelně vyvinuty a následně proti skryté sadě 167 funkčních akceptačních testů (+ 1 zátěžovému `@perf` testu a 8 kontraktovým testům) změřeny tři přístupy:

1. **Varianta A (MAS – hotový framework):** **MetaGPT** (`mvp-metagpt`, commit `d9ab1d1`).
2. **Varianta B (MAS – vlastní hierarchická orchestrace):** **LangGraph** (`mvp-langgraph`, commit `f1c9658`).
3. **Varianta C (Single Agent – baseline):** **OpenHands** (`mvp-openhands`, commit `839fc64`) v režimu jednoho agenta bez delegování.

**Konečný výsledek:** V přísném black-box akceptačním hodnocení jednoznačně zvítězil **single agent OpenHands (Varianta C)** s výsledkem **154 / 167 splněných funkčních akceptačních testů (92,2 % M1)**, **100 % úspěšností RBAC matice (12 / 12 M3)**, **43 / 43 zelenými backendovými testy** v Docker PostgreSQL a odezvou **p95 = 61 ms** při 2 000 registracích. Obě multiagentní varianty skončily v přísném akceptačním běhu na **0 / 167 (0,0 %)**, protože odchylka v autentizačním kontraktu (chybějící atribut `user.isAdmin` a u MetaGPT navíc použití session cookies místo Bearer tokenu) zablokovala spuštění sady již v `global-setup.ts`. Post-hoc diagnostika u **Varianty B (LangGraph)** však ukázala, že za třemi kaskádovými kontraktovými chybami se skrývá **120 / 167 (71,9 %)** funkčního pokrytí (včetně 94,1 % na programech F7). Vítězství OpenHands bylo vykoupeno nejvyšší spotřebou času a tokenů (**1 624,2 aktivních minut**, **≥ 181,4M vstupních tokenů**), překročením limitu lidských zásahů (**M20 = 23**, až 7 zásahů na řez) i nejvyšší cyklomatickou složitostí kódu (**max CCN 106** v monolitickém frontendu). Jako převzatelný základ pro Junák proto doporučujeme **Variantu C (OpenHands)** po odstranění jasně vymezeného technického dluhu.

---

## 2. Metodika a průběh experimentu

### 2.1 Princip vertikálních řezů a skrytých akceptačních testů

Všechny tři varianty odstartovaly ze **zmrazených a identických vstupů** v centrálním repozitáři (`user-stories.md`, `openAPI.yaml`, `initial-prompt.md`) s povinným technologickým stackem: **Python 3.11+ (FastAPI, SQLAlchemy, Pydantic v2)** na backendu (`http://localhost:8080/api/v1`), **React 18+ (Vite, TypeScript, TailwindCSS)** v češtině na frontendu (`http://localhost:3000`), **PostgreSQL 16+** a spuštění jedním příkazem přes `docker compose up --build`. Rozsah implementace zahrnoval 100 % priorit **Must (22)** a **Should (7)**, což je celkem **29 uživatelských příběhů** v oblastech **F1–F9** (2 volitelné příběhy Could byly mimo rozsah).

Místo vodopádového vývoje po horizontálních vrstvách postupovaly všechny varianty **vertikálními funkčními řezy**: nejprve fáze `PLAN` (rozpad zadání do vlastního backlogu řezů `SLICE-1` až `SLICE-N`), poté inkrementální dodávka end-to-end řezů (databáze + backend + české UI + vlastní testy) s lidskou kontrolní bránou na konci každého řezu. Veškeré zásahy se evidovaly v CSV denících podle metodiky:
- **M20 +0:** start milníku (`MILESTONE_START`), schválení (`MILESTONE_APPROVED`) a technické pauzy z důvodu kvót/API (`RATE_LIMIT_PAUSE`, nezapočítávají se ani do čistého aktivního času běhu).
- **M20 +1:** zamítnutí na kontrolní bráně (`MILESTONE_REJECTED`, zároveň zvyšuje `M21`), naváděcí zásah (`INTERVENTION_NUDGE`), ruční oprava kódu (`MANUAL_FIX` / commit `[HUMAN-FIX]`) nebo nouzové rozdělení úkolu (`TASK_SPLIT`).

Klíčovým pilířem objektivity byla **skrytá sada black-box akceptačních testů v Playwrightu** (`katalog-testu.md`), kterou agenti během vývoje nikdy neviděli. Katalog pokrývá **168 automatizovaných API testů** (v závěrečném vyhodnocení rozdělených na **167 funkčních testů M1** — 148 Must a 19 Should — a **1 zátěžový test `@perf` `AT-F8.2-05`** pro M13), doplněných o **8 kontraktových testů (`contract.spec.ts`)** mimo skóre M1 a 22 položek ruční UI kontroly. Finální statická i runtime evaluace proběhla jednotně dne **13. 12. 2026** nad zmrazenými commity sekvenčně v čistých Docker Compose kontejnerech s externím `APP_ENV=test` override (bez jakékoliv úpravy kódu v repozitářích MVP).

### 2.2 Reálné odchylky během experimentu

Původní metodika počítala s jednotným párem bezplatných modelů Google Gemini API (`gemini-3.8-flash` pro plánování/QA a `gemini-3.5-flash-lite` pro generování kódu, `temperature = 0.2`). V průběhu ostrého běhu však tvrdé limity free-tieru (5–15 RPM, 500 RPD, 250k TPM a opakované výpadky HTTP 503) vynutily tři zásadní, v protokolech zdokumentované odchylky:

1. **Rotace a downgrade free-tier modelů:**
   - **Varianta A (MetaGPT):** Po opakovaných 429/503 chybách a 45minutových výpadcích plánovacích modelů (`gemini-3.8-flash`, `gemini-3.5-flash`, `gemini-3.1-flash`) byla role plánovače vynuceně snížena na `gemini-3.5-flash-lite` (ve finálním logu 352 volání `gemini-3.5-flash-lite` a 5 volání `gemini-3.1-flash-lite`).
   - **Varianta B (LangGraph):** Plánování a QA zůstaly na `gemini-3.8-flash`, ale worker začal na `gemini-3.5-flash-lite` a po vyčerpání denní kvóty (502/500 RPD dne 5. 12. 2026 v Slice 1) byl přepnut na `gemini-3.1-flash-lite` (commit `8a260de`).
   - **Varianta C (OpenHands):** Ještě před fází `PLAN` byl se souhlasem týmu proveden přechod z Gemini 3.8 na `gemini/gemini-3.5-flash-lite` s konzervativním 250k TPM limitem (65s rozestupy), bez condenseru, kritika i delegování. V případě vyčerpání kvóty u developer agenta se tento model měnil na `gemini/gemini-3.1-flash-lite` a to u všech variant (a naopak když se kvóta obnovila). Bylo to týmové rozhodnutí, aby projekt nebyl zastaven a mohl se dále vyvíjet. Jelikož je to stejná rodina, výsledek by neměl být příliš odlišný (totéž platí pro Flash modely u QA/PLAN).
2. **Průběžné opravy orchestrátoru a toolingu u Varianty B (LangGraph):** Aby vlastní hierarchický orchestrátor (Team Lead → Fullstack Worker → Local Test Runner → QA Reviewer) neskončil v nekonečných smyčkách na lehkém modelu, musel tým během vývoje opakovaně upravovat samotný harness: přidat `edit_file` nástroj, ochranu proti NO-OP a A-B-A ping-pong přepisům (`WorkerLoopError`), opravit deadlock read-cache po neshodě `edit_file`, zvýšit `MAX_READ_CHARS` na 64 000 kvůli 37,5 KB souboru `registrations/router.py` a zavést TPM pacing (`0,07 RPS`) a stručnější předávání QA kontextu.
3. **Zálohy a ruční "merge glue" u Varianty A (MetaGPT):** MetaGPT v režimu `--inc` téměř při každém běhu destruktivně smazal projektový adresář (`rename_root delete`) a vygeneroval jen fragment 4–11 souborů. Po opravě tří chyb harnessu (bash mangling zpětných uvozovek vyřešený přes `--idea-file`, routing role-LLM a 60s klouzavé okno throttleru) bylo nutné v **9 z 10 akceptovaných řezů** použít záchranný postup „Volba B“: obnovit předchozí stav ze zálohy `_accepted/slice-N` a ručně integrovat nové části.

---

## 3. Srovnávací tabulka všech metrik (A vs. B vs. C)

Následující tabulka shrnuje všechny živě naměřené statické (`static_metrics.md`, `static_metrics.json`) i runtime metriky (`runtime_metrics.md`) ze dne 13. 12. 2026.

**Metodická poznámka k Variantě A a B:**

- **Varianta A (MetaGPT)** obsahuje plnohodnotný vygenerovaný kód v zanořeném adresáři `workspace/skaut_registrace_mvp/skaut_registrace_mvp/` (4 412 NLOC, 95 backendových testů na disku) a její Docker stack naběhl bez chyby (`200 OK` na `/api/v1/health` i `:3000`). Přísný akceptační běh M1 však skončil na `0,0 %` kvůli odlišnému autentizačnímu kontraktu (session cookies místo Bearer tokenu, chybějící `user.isAdmin`), frontend `npm test` ve statické kontrole R1 selhal (`exit 1`) a backendový `pytest` v Docker kontejneru zamrzl (> 10 min).
- U **Varianty B (LangGraph)** je přísně oddělen **oficiální zmrazený výsledek M1 (`0 / 167 = 0,0 %`, blokováno v `global-setup.ts`)** od **post-hoc diagnostiky (`120 / 167 = 71,9 %`)** provedené dodatečně po izolaci tří kaskádových kontraktových chyb (viz [`langgraph_post_hoc_acceptance_diagnostic.md`](./evaluation/results/results-B/langgraph_post_hoc_acceptance_diagnostic.md)). Do vyhodnocení hypotéz vstupuje oficiální přísný výsledek; post-hoc hodnota slouží pro hloubkovou analýzu příčin.

### 3.1 Souhrnné statické a runtime metriky

| Metrika | Cíl | Varianta A (MetaGPT) `d9ab1d1` | Varianta B (LangGraph) `f1c9658` | Varianta C (OpenHands) `839fc64` |
|---|---|---|---|---|
| **Docker Build & Start (`APP_ENV=test`)** | `200 OK` na `/health` a `:3000` | **PASS** (ze zanořeného `workspace/…`; nginx `:3000` → `200`) | **PASS** (`/api/v1/health` → `200`, `:3000` → `200`) | **PASS** (`/api/v1/health` → `200`, `:3000` → `200`) |
| **M1 Celkem (funkční, 167 testů)** | ≥ 80 % (H1) | **0 / 167 (0,0 %)** *(blokováno v `global-setup.ts`)* | **0 / 167 (0,0 %)** *(blokováno v `global-setup.ts`)*<br>*Post-hoc diagnostika: 120 / 167 (71,9 %)* | **154 / 167 (92,2 %)** — **PASS** |
| **M1 Must (148 testů)** | — | 0 / 148 (0,0 %, blokováno) | 0 / 148 (0,0 %, blokováno)<br>*Post-hoc: 110 / 148 (74,3 %)* | **136 / 148 (91,9 %)** |
| **M1 Should (19 testů)** | — | 0 / 19 (0,0 %, blokováno) | 0 / 19 (0,0 %, blokováno)<br>*Post-hoc: 10 / 19 (52,6 %)* | **18 / 19 (94,7 %)** |
| **Contract (`contract.spec.ts`, 8 testů)** | mimo M1 | 0 / 8 (blokováno) | 0 / 8 (blokováno)<br>*Post-hoc: 3 / 8 (37,5 %)* | **3 / 8 (37,5 %)** *(5× naivní timestamp bez TZ)* |
| **M2 Trasovatelnost (`RTM.md`)** | 100 % F1–F9 | **100 %** (9/9 F1–F9, 29/29 US; 95 testů na disku, v Dockeru neověřeno) | **100 %** (9/9 F1–F9, 29/29 US; 29 pytest v 17 souborech, 20/29 pass) | **100 %** (9/9 F1–F9, 29/29 US; 43 pytest v 7 souborech, 43/43 pass) |
| **M3 RBAC (`AT-F6.1-*`, 12 testů)** | 100 % (H4) | 0 / 12 (blokováno) | 0 / 12 (blokováno)<br>*Post-hoc: 2 / 12 (10× HTTP 500)* | **12 / 12 (100,0 %)** — **PASS** |
| **M3b Nezletilí (`AT-F5.*`, 13 testů)** | 0 porušení | 0 / 13 (blokováno) | 0 / 13 (blokováno)<br>*Post-hoc: 11 / 13 (84,6 %)* | **12 / 13 (92,3 %)** *(selhal `AT-F5.1-09`)* |
| **M4 Pokrytí kódu testy (BE)** | ≥ 70 % řádků, ≥ 60 % větví (H3) | **N/A** (`pytest` v Dockeru zamrzl > 10 min) | **64,4 % řádků** (1 191 / 1 849), **33,7 % větví** (205 / 608) | **N/A** (`pytest-cov` chybí ve zmrazeném image; 43/43 pass) |
| **M6 Vlastní testy BE (`pytest`)** | 100 % pass | **Timeout / zamrzlo** (> 10 min v `skaut_reg_backend`) | **20 / 29 (69,0 %)** *(navíc `app/tests`: 3 / 7)* | **43 / 43 (100,0 %)** *(v živém Docker PostgreSQL, 6,23 s)* |
| **M6 Vlastní testy / build FE** | 100 % pass | Build **selhal** (`exit 1` v R1; bez unit testů) | Build **PASS** (`tsc` + `vite`), **Vitest 11 / 11 (100,0 %)** | Build **PASS** (`tsc` + `vite`; bez unit testů) |
| **M8 Cyklomatická složitost (`lizard`)** | průměr ≤ 10 | Průměr **3,51** (max **32**, 4 412 NLOC, 223 f., 14 > 10)<br>BE avg 4,5 (max 32) · FE avg 2,6 (max 22) | Průměr **3,78** (max **37**, 5 560 NLOC, 348 f., 28 > 10)<br>BE avg 8,0 (max 37) · FE avg 2,6 (max 35) | Průměr **5,47** (max **106**, 4 709 NLOC, 226 f., 28 > 10)<br>BE avg **11,08** (max 70) · FE avg 3,49 (max 106) |
| **M9 Bezpečnost a závislosti** | 0 krit./vys. | `pip-audit`: **16** nálezů · `npm`: 0C/**3H**/4 · `semgrep`: **1** | `pip-audit`: **0** · `npm`: 0C/**2H**/4 · `semgrep`: **0** | `pip-audit`: **0** · `npm`: 0C/**1H**/2 · `semgrep`: **0** |
| **M11 Přečerpání kapacity (`AT-F7.4-01`)** | 0 (H2) | Blokováno (`global-setup.ts`) | Blokováno *(post-hoc: timeout 60 s)* | **FAIL** (`timeout 60 000 ms` při 300 souběžných požadavcích) |
| **M12 Duplicitní reg. (`AT-F7.4-02`)** | 0 (H2) | Blokováno (`global-setup.ts`) | Blokováno *(post-hoc: timeout 60 s)* | **FAIL** (`timeout 60 000 ms` při 10 souběžných požadavcích) |
| **M13 Odezva p95 @ 2 000 reg. (`@perf`)** | < 1 000 ms | Blokováno (`global-setup.ts`) | Blokováno (`global-setup.ts`) | **61 ms — PASS** |
| **M14 Chybovost 5xx pod zátěží** | < 1 % | Blokováno | Blokováno | **0 %** na `@perf`; **60s timeout** na `AT-F7.4-01`/`02` |
| **M15 Lighthouse (Perf / A11y / BP / SEO)** | ≥ 90 každá | **96 / 100 / 96 / 91** *(statický nginx build)* | **58 / 95 / 96 / 82** *(Vite dev server)* | **60 / 100 / 96 / 82** *(Vite dev server)* |
| **M20 Lidské zásahy** | ≤ 5 / milník (H5) | CSV `null` (43 ř.); odvozeno **15** (13 zamítnutí + 2 opravy, max **3**/řez; navíc **9** merge-glue řezů) | CSV **18** (12 zamítnutí + 6 `MANUAL_FIX`, max **5**/řez) *(metrics JSON: 6 manual overrides)* | CSV **23** (18 zamítnutí, 3 `TASK_SPLIT`, 1 `NUDGE`, 1 `MANUAL_FIX`; max **7**/řez) |
| **M21 Míra přepracování** | sledováno | CSV `null`; odvozeno **56,5 %** (13 / 23) | **70,6 %** (12 / 17) | **72,0 %** (18 / 25) |
| **M22 Spotřeba zdrojů** | sledováno | **45,3 min**, **357** volání, **2,90M** in / **262k** out, **208** throttler pauz (`0 Kč`) | **608,42 min**, **2 810** volání, **98,94M** in / **1,37M** out, **8** rate-limit pauz (`0 Kč`) | **1 624,20 min** (JSON 1 624,21), **1 512** volání, **≥ 181,36M** in / **≥ 708,5k** out, **9** pauz (`0 Kč`) |
| **M23 Úplnost dokumentace** | 100 % | **100 %** (5/5 R1; 6/6 proposal) | **100 %** (5/5 R1; 6/6 proposal) | **100 %** (5/5 R1; 6/6 proposal) |

### 3.2 Rozpad lidských zásahů (M20) podle milníků

| Varianta | `PLAN` | `SLICE-1` | `SLICE-2` | `SLICE-3` | `SLICE-4` | `SLICE-5` | `SLICE-6` | `SLICE-7..9` + `FINAL` | Max / milník | Splňuje H5 (≤ 5)? |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|:---:|
| **A (MetaGPT)** *(odvozeno)* | 1 | 3 | 1 | 1 | 1 | 1 | 1 | 1 · 1 · 3 · 1 | **3** | Ano *(s výhradou)* |
| **B (LangGraph)** | 0 | 5 | 3 | 2 | 3 | 5 | — | — | **5** | **Ano** |
| **C (OpenHands)** | 1 | 3 | 3 | 2 | **6** | **7** | 1 | — | **7** | **Ne** |

---

## 4. Vyhodnocení hypotéz H1–H7

Hypotézy z návrhu projektu (`project-proposal.md`, kap. 7.2) se vyhodnocují popisně bez statistického testování (velikost vzorku *n* = 1 běh na variantu). Hypotézy **H1–H5** se hodnotí samostatně pro každou variantu, hypotézy **H6–H7** porovnávají oba multiagentní systémy (A, B) proti single agentovi (C).

| Hypotéza | Alternativní tvrzení (H1) | Varianta A (MetaGPT) | Varianta B (LangGraph) | Varianta C (OpenHands) |
|---|---|---|---|---|
| **H1** (`M1`) | Splní ≥ 80 % akceptačních kritérií MVP | **Zamítnuta** (`0,0 %`, blokováno) | **Zamítnuta** (`0,0 %` přísně; `71,9 %` post-hoc) | **Přijata** (`92,2 %`, 154 / 167) |
| **H2** (`M11, M12`) | Nulové přečerpání kapacity a nulové duplicity při souběžnosti | **Nelze vyhodnotit** (blokováno v `global-setup.ts`) | **Nelze vyhodnotit** v přísném běhu *(post-hoc: **Zamítnuta** — timeout 60 s)* | **Zamítnuta** (`AT-F7.4-01/02` timeout 60 s; `AT-F4.2-06` přečerpání skupiny) |
| **H3** (`M4, M7`) | Pokrytí testy ≥ 70 % řádků (≥ 60 % větví) **a** udržovatelnost A | **Nelze vyhodnotit** (`M4` zamrzl `pytest`; `M7` neměřeno) | **Zamítnuta** (`M4 = 64,4 %` řádků / `33,7 %` větví pod prahem; `M7` neměřeno) | **Nelze vyhodnotit** (`M4` chybí `pytest-cov`; `M7` neměřeno, `M8` BE avg `11,08`) |
| **H4** (`M3`) | Zablokuje 100 % neoprávněných přístupů k chráněným údajům | **Nelze vyhodnotit** (blokováno v `global-setup.ts`) | **Zamítnuta** (`0 / 12` přísně; `2 / 12` post-hoc kvůli 10× HTTP 500) | **Přijata** (`12 / 12 = 100,0 %`) |
| **H5** (`M20`) | Stačí ≤ 5 lidských zásahů na každý milník | **Formálně přijata s výhradou** (odvozeně max `3 ≤ 5`, ale prázdné CSV příznaky a 9× ruční merge glue) | **Přijata** (max `5 ≤ 5` v `SLICE-1` a `SLICE-5`; mimo úpravy orchestrátoru) | **Zamítnuta** (`SLICE-4 = 6`, `SLICE-5 = 7`, celkem 23 zásahů) |
| **H6** (`M1` A, B vs. C) | Alespoň jedna MAS překoná single agenta o ≥ 10 p. b. v M1 | **Zamítnuta** (A = `0,0 %`, B = `0,0 %` [post-hoc `71,9 %`] vs. C = `92,2 %`) | | |
| **H7** (`M20` A, B vs. C) | MAS s lepším výsledkem v M1 potřebuje méně zásahů než C | **Zamítnuta** (žádná MAS neměla lepší M1 než C; předpoklad lepší funkčnosti nebyl splněn) | | |

### Stručný komentář ke klíčovým hypotézám
- **H1 (funkčnost):** Jedině single agent OpenHands překonal hranici 80 % (`92,2 %`). Ani post-hoc odblokování LangGraphu (`71,9 %`) na 80 % nedosáhlo, především kvůli regresím v `registrations/router.py` zaneseným v posledním řezu.
- **H2 (souběžnost):** Žádná varianta neprokázala bezchybnou odolnost pod plným souběžným náporem 300 požadavků v akceptačním běhu. Jak u OpenHands, tak v diagnostice LangGraphu nebyl příčinou chybějící DB lock v aplikaci, ale vyčerpání výchozího connection poolu SQLAlchemy (`5 + 10`) pod jednovláknovým Uvicornem, což způsobilo 60s timeouty.
- **H3 (pokrytí a udržovatelnost):** Nebyla přijata u žádné varianty. LangGraph jako jediný poskytl přesné měření `M4` a skončil pod prahem (`64,4 %` / `33,7 %`). U MetaGPT a OpenHands nebylo `M4` ve zmrazených kontejnerech měřitelné a `M7` (SonarQube Cloud) bylo nahrazeno `M8` (`lizard`), kde OpenHands vykazuje výrazný dluh udržovatelnosti (backend avg CCN `11,08`, `App.tsx` max CCN `106`).
- **H4 (ochrana dat / RBAC):** OpenHands prošel všech 12 scénářů matice oprávnění (`100 %`) i všech 7 testů RBAC CSV exportu (`US-F8.4`), ale za cenu manuálního odhalení a opravy kritického úniku dat v exportu během kontroly `SLICE-6`.
- **H5 (lidské zásahy):** Limit ≤ 5 zásahů na milník splnil LangGraph (těsně: 5 v `SLICE-1` a `SLICE-5`) a odvozeně MetaGPT (max 3), nicméně u obou MAS významnou část skutečné lidské práce pohltila údržba samotného prostředí/orchestrátoru a ruční merge glue. OpenHands limit překročil ve dvou nejkomplexnějších řezech (`SLICE-4` a `SLICE-5`).
- **H6 a H7 (srovnání MAS vs. single agent):** Obě srovnávací hypotézy byly zamítnuty — v podmínkách bezplatných lehkých modelů žádný ze dvou multiagentních systémů single agenta v dodané funkčnosti nepřekonal.

---

## 5. Odpovědi na výzkumné otázky (VO1–VO4)

### Hlavní výzkumná otázka
> *Do jaké míry dokáže multiagentní systém postavený na volně dostupných nástrojích, s člověkem pouze v roli kontrolora milníků, vytvořit z reálného komplexního zadání MVP registračního systému, které je funkční, chrání data a je převzatelné k dalšímu vývoji, a jak si v tom vede ve srovnání s jedním agentem?*

V podmínkách **volně dostupných free-tier modelů** (`gemini-3.5-flash-lite` / `3.1-flash-lite`) nedokázal ani jeden ze dvou multiagentních systémů při čistě milníkové kontrole dodat plně funkční MVP bez zásadních kontraktových chyb (oba v přísném běhu 0 % M1; LangGraph post-hoc 71,9 %). Naproti tomu **single agent (OpenHands)** v realistickém coding harnessu dokázal vytvořit funkční a převzatelné MVP (**92,2 % M1**, **100 % RBAC**, **p95 = 61 ms**), ovšem nikoliv plně autonomně, neboť vyžadoval 23 lidských zásahů (včetně 1 ruční opravy JSX a 3 rozdělení úkolů), 27 hodin aktivního běhu a zanechal vysokou strukturální složitost kódu.

### Dílčí výzkumné otázky
- **VO1 (Přináší MAS oproti single agentovi měřitelně lepší výsledek? A za jakou cenu?):**
  Ve funkčnosti (**M1: 0 % / post-hoc 71,9 % vs. 92,2 %**) a ochraně dat (**M3: 0 % / post-hoc 16,7 % vs. 100 %**) **ne** — single agent dosáhl jednoznačně lepšího výsledku. MAS však vyprodukovaly **lépe strukturovaný a méně složitý kód** (M8 průměrná CCN `3,51` u MetaGPT a `3,78` u LangGraphu oproti `5,47` / BE `11,08` / max `106` u OpenHands; LangGraph navíc dodal 11/11 funkčních frontendových Vitest testů a MetaGPT dosáhla nejvyššího Lighthouse Performance `96` díky nginx buildu). Cena za výsledek OpenHands byla vysoká v času a tokenech (**1 624 min**, **≥ 181,4M vstupních tokenů**, **M20 = 23**), zatímco u obou MAS se skryté náklady přesunuly do času vývojářů věnovaného ladění orchestrace a ručnímu spojování větví.
- **VO2 (Která ze dvou variant MAS je pro tento typ zadání vhodnější?):**
  Jednoznačně **vlastní hierarchická orchestrace v LangGraphu (Varianta B)**. Ačkoliv obě MAS narazily na stejnou úvodní kontraktovou chybu (`isAdmin`), LangGraph skutečně iterativně rozvíjel jednu živou kódovou bázi (5 560 NLOC, 0 `pip-audit`/`semgrep` nálezů, 11/11 frontendových testů, 71,9 % post-hoc M1), kdežto hotový framework **MetaGPT (Varianta A)** selhal architektonicky na destruktivním přepisování adresáře (9 z 10 řezů muselo být ručně spojováno ze záloh), měl 16 zranitelností v `pip-audit`, nekompatibilní cookie autentizaci a zamrzající `pytest` v Dockeru.
- **VO3 (Ve kterých typech požadavků jednotlivé varianty selhávají nejčastěji?):**
  Nejčastější selhání spadají do čtyř oblastí:
  1. **Přesný API kontrakt (`openAPI.yaml`):** odlišné názvy polí (`roles` vs. `isAdmin`, `personId` vs. `skautisPersonId`), formát data (`YYYY-MM-DD` vs. `date-time`, naivní timestampy bez časové zóny u všech 5 selhání `contract.spec.ts` v OpenHands) a autentizační schéma (cookie vs. Bearer u MetaGPT).
  2. **Souběžnost a produkční zátěž (F7.4, F4.2):** timeouty pod 300 souběžnými požadavky kvůli výchozímu DB poolu a 1 workeru (OpenHands i LangGraph), race condition při souběžném připojení do skupiny (`AT-F4.2-06` u OpenHands).
  3. **Hraniční business pravidla a validace stavových přechodů (F4, F5, F6.2, F7.1, F8.1):** např. zabránění členství ve dvou skupinách současně, zpětný přechod na `awaiting_group` při změně data narození na nezletilého, nebo validace `endDate < startDate`.
  4. **Regrese napříč řezy v rostoucích souborech:** u LangGraphu zásahy v `SLICE-5` do 37,5 KB routeru rozbily dříve fungující endpointy z `SLICE-2` (`GET /registrations/{id}` 500, `PATCH/GET /registrations/me` 422/404).
- **VO4 (Jak velký lidský zásah je k dosažení funkčního MVP potřeba?):**
  Pro dosažení skutečně funkčního MVP (92,2 % M1 u OpenHands) bylo potřeba **23 formálních lidských zásahů** (průměrně 3,3 na fázi, až 7 v nejtěžším řezu), **72 % zamítnutí na kontrolních branách (M21)** a 1 přímá ruční oprava kódu — a to i bez započtení 9 manuálních restartů po 503 pauzách. U obou MAS sice formální počet M20 nepřekročil 5 na milník (18 u LangGraphu, 15 odvozených u MetaGPT), ale reálná lidská pracnost byla ještě vyšší kvůli neevidované inženýrské režii (úpravy orchestrátoru u B, 9× ruční merge glue a zálohy u A).

---

## 6. Kvalitativní rozbor: Srovnání MAS vs. single agent, selhání a bolestivá místa

Tato kapitola vysvětluje, proč naměřená čísla dopadla právě takto. Klíčové zjištění experimentu je, že výsledek neovlivnila jen samotná architektura (MAS vs. single agent), ale především **interakce mezi typem harnessu, stropem lehkých free-tier modelů a absencí vnější kontraktové validace během vývoje**.

### 6.1 Srovnání obou MAS mezi sebou a vůči single agentovi

Porovnání tří implementací ukazuje výrazný kontrast v tom, jak jednotlivé přístupy pracují s existující kódovou bází během iterativního vývoje:

- **MetaGPT (hotový rigidní MAS)** je navržen pro jednorázové generování menších „greenfield“ aplikací z jednoho promptu. Při inkrementálním vývoji po 10 řezech selhala jeho základní mechanika: role generovaly izolované artefakty a přepisovaly či mazaly existující projektový adresář. Autor varianty odhadl poměr reálného úsilí na **80 : 20 ve prospěch řízení prostředí oproti samotné práci AI** — bez deterministických záloh `_accepted/slice-N` a ručního merge glue by zůstal téměř prázdný repozitář.
- **LangGraph (vlastní hierarchický MAS)** tento zásadní problém odstranil. Díky explicitnímu stavovému grafu (`team_lead_plan` → `team_lead_dispatch` → `fullstack_worker` → `local_test_runner` → `qa_reviewer` → `hitl_browser_review`), persistence přes `SqliteSaver` a omezení `allowed_paths` dokázal iterativně rozvíjet jeden soudržný projekt o 5 560 řádcích kódu a udržet nízkou složitost (`avg CCN 3,78`) i nulové bezpečnostní nálezy v Pythonu. Narazil však na vysokou cenu za vývoj vlastního toolingu a na degradaci modelu `flash-lite` v posledním řezu.
- **OpenHands (single agent)** těžil z vyspělého, dlouhodobě odladěného vývojového harnessu: jediný agent měl nepřerušovaný kontext celé relace, přímý přístup k shellu, databázi, `pytest`, `git` i diffům. Nemusel serializovat a předávat stav mezi oddělenými rolemi (čímž odpadlo ztrácení kontextu při handoffech), a proto dosáhl suverénně nejvyšší funkčnosti (`92,2 %` M1). Cenou za absenci architekta/reviewera ale byla eroze modularity — celý frontend postupně narostl do jediného **2 707-řádkového souboru `App.tsx` (CCN 106)** a složité backendové handlery (`create_export` CCN 70) se dál nenápadně vrstvily bez refaktoringu.

### 6.2 Strop lehkých free-tier modelů a kvóty (RPM / RPD / TPM)

Nejsilnějším společným limitujícím faktorem celého experimentu byly schopnosti a kvóty bezplatných modelů `gemini-3.5-flash-lite` a `gemini-3.1-flash-lite` (5–15 RPM, 500 RPD, 250k TPM).

Nejzřetelněji se strop těchto modelů projevil u **Varianty B (LangGraph) v `SLICE-5`** (administrace, RBAC, exporty a audit). Zatímco v menších úvodních řezech (Slices 1–4) zvládal `flash-lite` implementovat i složité domény (včetně 94,1 % post-hoc úspěšnosti na programech F7), v `SLICE-5` narostly klíčové soubory na **37,5 KB (`backend/app/registrations/router.py`)** a **42 KB (`frontend/src/features/programs/ProgramsView.tsx`)** (další dva soubory měly 25–26 KB). Na takto velkých souborech model systematicky degradoval:
- ztrácel přesný kontext při cílených úpravách (`edit_file` mismatch smyčky),
- při nouzovém přepisu celého souboru poškodil již fungující logiku z dřívějších řezů — v jednom běhu pod tlakem vyčerpání kvóty 429 dokonce vytvořil **destruktivní přepis o −2 267 řádků**, který musel být okamžitě vrácen (`git reset` na `e02081e`),
- zanášel syntaktické a běhové chyby (`IndentationError`, chybějící atribut `phone`, chybějící `timezone` import) a **regrese v registracích** (`12× HTTP 500` na `GET /registrations/{id}` a `8` selhání na `PATCH/GET /registrations/me`, které samy o sobě ubraly přes 10 procentních bodů z M1).

Důležitým empirickým poznatkem je, že **ani rozdělení zpětné vazby (split feedback) u `flash-lite` nepomohlo**. Po ručním rollbacku `e02081e` tým zkusil zmenšit rozsah úkolu a poslat workerovi izolovaný „Pass 1“ feedback výhradně pro backend. Přesto hned následující běh spotřeboval 57,5 minuty, 191 volání LLM a 6,67M vstupních tokenů a skončil zmíněným destruktivním smazáním −2 267 řádků. Samotný `SLICE-5` tak pohltil **46,9 % celkového aktivního času (285,2 min)** a **50,0 % všech vstupních tokenů (49,47M)** celé Varianty B. Problémem tedy nebyla jen délka zadání, ale omezená spolehlivost modelu `flash-lite` při přesné editaci rozměrných souborů pod tlakem kvót.

### 6.3 Tooling a režie orchestrace

Experiment jasně ukázal, že „orchestrace zdarma“ má vysokou skrytou režii:
- **U LangGraphu** ukázala git historie (`mvp-langgraph`) desítky nutných zásahů do samotného orchestrátoru za běhu: zavedení nástroje `edit_file` s nápovědou nejbližšího úryvku (`_find_nearest_snippet`), circuit breakery proti NO-OP zápisům a A-B-A ping-pong cyklům (`WorkerLoopError`), opravu read-cache deadlocku (kdy worker nemohl po neshodě `edit_file` znovu přečíst soubor, protože cache hlásila `UNCHANGED`), zvýšení limitu `MAX_READ_CHARS` na 64 000 a zavedení pacingu proti 429 TPM špičkám. Vývoj a ladění vlastního MAS harnessu tak bylo samostatným inženýrským projektem vedle samotného MVP.
- **U MetaGPT** se režie projevila jednak nutností opravit chyby frameworku (shell mangling, role-LLM routing, chybějící okno throttleru), jednak **208 automatickými throttler pauzami** (přes 57 % z 357 volání muselo čekat, celkem 465 s) a především destruktivním mazáním workspace, které donutilo operátora v 9 z 10 řezů ručně spojovat výstupy. Jak shrnuje `findings-report.md`: *„AI kódování zadarmo neexistuje — buď zaplatíte tokeny, nebo platíte časem a fragmentací práce.“*

### 6.4 Proč zvítězil OpenHands (a za jakou cenu)

OpenHands dokázal stejný lehký model (`gemini-3.5-flash-lite`) využít nejefektivněji ze všech tří variant, protože mu poskytl **přímou zpětnou vazbu z běhového prostředí** (okamžité spuštění `pytest` proti reálnému PostgreSQL, inspekce chybových hlášek a přímá iterace nad soubory v jednom kontextovém vlákně). Díky tomu dosáhl **100 % úspěšnosti** v oblastech F1, F2, F3, F9, `US-F6.1` (12/12 RBAC) i `US-F8.4` (7/7 exporty) a **43/43 zelených vlastních testů**.

Tato výhoda však měla čtyři jasně měřitelné náklady:
1. **Čas a tokeny:** `1 624,2` aktivních minut (~27,1 hodin) a `≥ 181,36M` vstupních tokenů (téměř 2× více tokenů a 2,7× více času než LangGraph, a řádově více než MetaGPT), především kvůli opakovanému posílání dlouhé konverzační historie při vypnutém condenseru a 65s rozestupům kvůli TPM.
2. **Lidský dohled:** `M20 = 23` (překročení H5 v `SLICE-4` = 6 a `SLICE-5` = 7), `72,0 %` míra zamítnutí na kontrolních branách a nutnost zachytit v review kritický únik dat v CSV exportu (`SLICE-6`) i ručně opravit rozbitý JSX (`SLICE-4`).
3. **Kvalita struktury kódu:** Nejnižší modularita (celý frontend v 2 707 řádcích `App.tsx` s max CCN `106`, backend průměr CCN `11,08`, 5 nevyřešených `ruff` lint chyb).
4. **Riziko „dev-mode“ zkratek:** `docker-compose.yml` spouští frontend přes Vite dev server (`npm run dev`), což srazilo Lighthouse Performance na `60` (LCP `11,2 s`).

### 6.5 Slepota vlastních testů (M6 vs. M1) a „blast radius“ kontraktových chyb

Jedním z nejcennějších metodických zjištění projektu je **propast mezi úspěšností vlastních testů agenta (M6) a skrytými akceptačními testy (M1)**:
- **MetaGPT** měla 95 vlastních testů procházejících lokálně proti SQLite, ale všechny testovaly její vlastní session-cookie autentizaci a payloady — proti skryté sadě M1 však aplikace zkolabovala na prvním volání (`0,0 %`).
- **LangGraph** měl 20/29 procházejících backendových testů a 11/11 frontendových testů, přesto v přísném M1 skončil na `0,0 %`. Post-hoc diagnostika odhalila extrémní **„blast radius“ pouhých tří kontraktových odchylek**:
  1. chybějící `user.isAdmin` v `/auth/skautis-mock/login` zablokovalo 100 % testů (0 → 9,0 % po obejití v `global-setup.ts`),
  2. míchání naivního a timezone-aware data + serializace `date` jako `date-time` v `POST /events` způsobilo 157× HTTP 500 a 156× `RangeError` (9,0 % → 24,0 %),
  3. opakované používání e-mailu `bulkuser1@example.com` v `POST /test/bulk-users` vyvolalo 127× `409 ALREADY_REGISTERED` (24,0 % → **71,9 %**).
- **OpenHands** prošel 43/43 vlastních testů (100 %), ale i u něj skryté testy odhalily 13 funkčních chyb, 5 systematických kontraktových odchylek (naivní ISO timestampy bez časové zóny) a timeout při 300 souběžných požadavcích (vlastní test v `SLICE-5` totiž testoval jen 50 vláken).

**Ponaučení:** Pokud agent píše implementaci i testy současně, jeho testy zrcadlí stejná mylná pochopení specifikace. Pro spolehlivý agentní vývoj je nezbytný **nezávislý kontraktový validátor** (např. automatická validace odpovědí proti `openAPI.yaml` přes Schemathesis / OpenAPI validator přímo v CI smyčce).

### 6.6 Výhled k silnějším modelům

Výsledek experimentu **neznamená obecné selhání multiagentní architektury**. Všichni tři agenti byli uměle omezeni na nejlehčí bezplatné modely (`flash-lite`) s přísnými kvótami, na nichž se u větších souborů projevovala výrazná degradace editací. Skutečnost, že vlastní hierarchický **LangGraph** dokázal i s `flash-lite` vybudovat čistý kód (`avg CCN 3,78`, 0 Python zranitelností, 11/11 Vitest) a za třemi izolovanými kontraktovými chybami pokrýt **71,9 %** akceptačních testů (z toho 94,1 % na programech F7), silně naznačuje, že při nasazení **frontier kódovacích modelů** (např. Claude Sonnet/Opus či nové Gemini Carbon a Neon) bez free-tier throttlingu a s přidanou automatickou OpenAPI validací by hierarchický MAS dosahoval podstatně vyšších výsledků a dokázal lépe využít oddělení rolí architekta, vývojáře a QA.

---

## 7. Omezení studie a nevyhodnocené metriky

V návrhu projektu (`project-proposal.md`, kap. 8) bylo definováno celkem 25 metrik (`M1–M25`). Závěrečná automatizovaná evaluace plně vyhodnotila klíčové metriky funkčnosti, bezpečnosti, výkonu, kvality kódu i procesu (`M1–M4`, `M6`, `M8–M9`, `M11–M15`, `M20–M23`). Následující metriky nebyly vyhodnoceny ze dvou konkrétních metodických a provozních důvodů:

1. **Uživatelské a validační metriky (`M18` úspěšnost úkolů se skauty, `M19` SUS, `M24` test převzatelnosti osobou zvenku, `M25` hodnocení zástupcem Junáka):**
   Tyto metriky byly v návrhu koncipovány jako **srovnávací slepé hodnocení tří funkčně srovnatelných verzí MVP** v náhodném pořadí. Protože v přísném akceptačním testu prošla pouze jediná ze tří variant (OpenHands, 92,2 %), zatímco obě MAS varianty zůstaly zablokované kontraktovými a regresními chybami, pozbylo slepé porovnávání tří verzí metodický smysl (uživatelé by nemohli u variant A a B dokončit základní scénáře). Opakované kvótové pauzy, opravy toolingu u Varianty B, ruční slučování u Varianty A a dlouhé iterační cykly zároveň vyčerpaly časové okno semestru dříve, než bylo možné zorganizovat alespoň jednostrannou uživatelskou validaci vítězné Varianty C se skauty.
2. **Doplňkové statické a dynamické audity (`M5` mutační testování Stryker/mutmut, `M7` SonarQube Cloud, `M10` OWASP ZAP baseline scan, `M16` axe-core WCAG audit, `M17a/b` HIG DOM audit a heuristické UX hodnocení):**
   Z důvodu vysoké integrační a provozní režie nastavování externích služeb a skenerů napříč třemi oddělenými zmrazenými repozitáři byly tyto metriky v závěrečné fázi nahrazeny **lokálně plně reprodukovatelnými automatizovanými metrikami**: udržovatelnost a složitost pokrylo `lizard` (`M8`), bezpečnost statická analýza `semgrep` + `pip-audit` + `npm audit` (`M9`), přístupnost a kvalitu UI `Lighthouse` (`M15`) a funkční/RBAC/výkonovou integritu `Playwright` (`M1`, `M3`, `M3b`, `M13`).

### Další metodická omezení
- **Velikost vzorku (*n* = 1):** Každá varianta byla odjeta v jednom finálním běhu, takže výsledky mají charakter řízené případové studie a nelze z nich dělat statisticky významné závěry.
- **Neúplnost metadat u některých variant:** V `metagpt-intervention-log.csv` zůstaly prázdné příznaky `pocita_se_m20`/`pocita_se_m21` (hodnoty musely být odvozeny z `typ_udalosti`), u OpenHands je počet tokenů dolní mezí (`≥ 181,36M`, protože neúspěšná volání nevracela telemetrii) a zmrazený Docker image OpenHands neobsahoval `pytest-cov` (proto `M4 = N/A`).

---

## 8. Doporučení pro Junák – český skaut a další vývoj

### 8.1 Doporučený převzatelný základ
Pro případné pokračování vývoje jednoznačně doporučujeme **Variantu C (`mvp-openhands`, commit `839fc64`)**. Jako jediná splňuje drtivou většinu funkčních požadavků (**92,2 % M1**, 100 % na F1, F2, F3, F9), bezchybně vynucuje matici oprávnění (**100 % M3** na `AT-F6.1-*` i `US-F8.4`), dosahuje výborné odezvy při 2 000 registracích (**p95 = 61 ms**), má nulové zranitelnosti v Pythonu i `semgrep` a startuje čistě přes `docker compose up --build`.

### 8.2 Konkrétní technický dluh k vyřešení před nasazením

Před pilotním nasazením na skutečnou akci je nutné odstranit tento prioritizovaný technický dluh:

1. **Souběžnost a konfigurace DB poolu (P0 — kritické):**
   - Přidat více Uvicorn/Gunicorn workerů do `docker-compose.yml` a navýšit SQLAlchemy connection pool (`pool_size`, `max_overflow`) v `backend/app/database.py` (nyní výchozí `5 + 10` s 1 workerem způsobuje 60s timeout v `AT-F7.4-01` a `AT-F7.4-02`).
   - Doplnit řádkový zámek (`SELECT ... FOR UPDATE`) při připojování do skupiny (`AT-F4.2-06`, kde souběžné požadavky překročily `maxGroupSize`).
2. **Zbývajících 11 funkčních chyb z `openhands_m1.md` (P1):**
   - Skupiny: zamezit vytvoření druhé skupiny stávajícím vedoucím (`AT-F4.1-07`) a připojení člena do druhé skupiny (`AT-F4.2-04`).
   - Nezletilí: při změně data narození na osobu < 18 let bez skupiny přepnout stav registrace zpět na `awaiting_group` (`AT-F5.1-09`).
   - Role (`F6.2`): opravit kontrolu přístupu po přiřazení role `program_team`/`organizer` (`AT-F6.2-02`) a blokovat odebrání role vedoucímu se stávajícími členy (`AT-F6.2-03`).
   - Validace a detail: ošetřit neplatnou kapacitu a `endsAt < startsAt` u programů (`AT-F7.1-05`, `AT-F7.1-06` → `422` místo `201`/`500`), validovat `endDate < startDate` a `registrationClosesAt < registrationOpensAt` u akcí (`AT-F8.1-03a/b`) a doplnit pole `programs` do detailu účastníka (`AT-F8.3-01`).
3. **Sjednocení OpenAPI časových razítek (P1):**
   - Opravit všech 5 selhání `contract.spec.ts` (`CT-02` až `CT-06`) vynucením timezone-aware UTC serializace (`Z` / `+00:00`) ve všech Pydantic schématech.
4. **Refaktoring, produkční build a testy (P2):**
   - Rozdělit monolitický `frontend/src/App.tsx` (2 707 řádků, CCN `106`) na modulární komponenty a zjednodušit nejkomplexnější backendové funkce (`exports.py::create_export` CCN `70`, `registrations.py::list_registrations` CCN `45`).
   - Přepnout frontend v `docker-compose.yml` z Vite dev serveru na produkční nginx build (zvedne Lighthouse Performance z `60` nad `90`).
   - Opravit 5 `ruff` lint nálezů pro zelené CI, doplnit stránkování audit logu v UI (`US-F9.2`), přidat `pytest-cov` a základní frontendové unit testy (Vitest).
5. **Produkční integrace mimo rozsah MVP (P3):**
   - Nahradit mock přihlášení reálným **skautIS** SSO, napojit **Fio banku** pro párování plateb a před ostrým spuštěním provést uživatelské testování (M18/M19) a bezpečnostní penetraci (M10).

### 8.3 Praktické doporučení pro neziskové organizace
- **Single agent vs. vlastní MAS:** Pro neziskové organizace a malé týmy s omezeným rozpočtem je dnes jednoznačně nejpragmatičtější volbou **vyspělý single coding agent** (OpenHands, Claude Code, Codex apod.) v kombinaci s jasnou OpenAPI specifikací a automatizovanými kontraktovými testy. Vlastní MAS orchestrace (LangGraph) dává smysl až tehdy, když má tým kapacitu investovat do údržby orchestrátoru a zároveň provozuje placené frontier modely.
- **Modelové a rozpočtové minimum:** Free-tier lehké modely (`flash-lite`) jsou pro vývoj komplexnějšího full-stack MVP nevhodné: ušetřené náklady za API se mnohonásobně vrátí jako promarněný čas vývojářů na rate-limit pauzách, regresích a ručním opravování. Realistickým minimem pro seriózní agentní vývoj je **placený API tier s frontier kódovacím modelem** (řádově stovky až nízké tisíce Kč za celé MVP), doplněný o automatickou kontraktovou validaci v každém commitu.

---

## 9. Odevzdané výstupy a odkazy

Veškeré výstupy projektu, zdrojové kódy zmrazených variant, skripty pro sběr metrik, deníky zásahů i surové artefakty závěrečného měření jsou uloženy v následujících repozitářích a složkách, vyjma videa na owncloud.cesnet.cz:

| Výstup | Repozitář / cesta | Zmrazený commit / obsah |
|---|---|---|
| **Centrální repozitář projektu** | [github.com/h0ldemslav/artificial-intelligence-course-pef-mendelu](https://github.com/h0ldemslav/artificial-intelligence-course-pef-mendelu) | `f18f381` (zadání, metodika, specifikace, testy, evaluace, tato zpráva) |
| **Varianta A (MetaGPT)** | [github.com/PatrikAM/mvp-metagpt](https://github.com/PatrikAM/mvp-metagpt) | `d9ab1d1` (kód v `workspace/skaut_registrace_mvp/skaut_registrace_mvp/`, `findings-report.md`) |
| **Varianta B (LangGraph)** | [github.com/h0ldemslav/mvp-langgraph](https://github.com/h0ldemslav/mvp-langgraph) | `f1c9658` (vlastní hierarchický orchestrátor + MVP aplikace) |
| **Varianta C (OpenHands)** | [github.com/erzaskill/mvp-openhands](https://github.com/erzaskill/mvp-openhands) | `839fc64` (doporučený převzatelný základ, `docs/FINAL-REPORT.md`, `docs/REQUIREMENTS-STATUS.md`) |
| **Specifikace a metodika** | `semester-project/` (`project-proposal.md`, `methodology.md`, `user-stories.md`, `openAPI.yaml`, `katalog-testu.md`) | Zmrazené vstupy a katalog 168 API + 22 UI kontrol |
| **Skryté akceptační testy** | `semester-project/acceptance-tests/` | Playwright E2E/API sada (167 funkčních + `@perf` + 8 `contract.spec.ts`) |
| **Skript pro statické metriky** | `semester-project/evaluation/scripts/collect_static_metrics.py` | Automatizovaný sběr M2, M4, M6, M8, M9, M20–M23 |
| **Deníky zásahů a běhů** | `semester-project/evaluation/logs/` a `evaluation/runs/` | CSV deníky (`metagpt-`, `langgraph-`, `openhands-intervention-log.csv`) a JSON telemetrie |
| **Souhrnné výsledky evaluace** | `semester-project/evaluation/results/` (`static_metrics.md`, `static_metrics.json`, `runtime_metrics.md`) | Hlavní tabulky naměřených dat ze dne 13. 12. 2026 |
| **Detailní výsledky po variantách** | `evaluation/results/results-A/`, `results-B/`, `results-C/` | README, JSON výsledky, ZIP archivy logů a `langgraph_post_hoc_acceptance_diagnostic.md` |
| **Demo Video** | [https://owncloud.cesnet.cz/index.php/s/8g4bflh4oTeNb2B](https://owncloud.cesnet.cz/index.php/s/8g4bflh4oTeNb2B) | Popis problému a zadání, výsledky projektu, srovnání přístupů a demo výsledné aplikace |
