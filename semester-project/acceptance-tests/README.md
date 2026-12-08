# Skryté akceptační testy (M1)

Automatizované akceptační testy pro MVP registračního systému akcí. **Stejná sada běží beze změny na všech třech variantách** (A MetaGPT, B LangGraph, C OpenHands) a měří metriku **M1 = podíl splněných akceptačních kritérií** (hypotézy H1 a H6).

> ⚠️ **Sada je skrytá.** Nesmí se dostat do repozitářů variant, do `specs/` ani do žádného promptu agenta. Do zpětné vazby agentům se nesmí kopírovat názvy testů ani jejich obsah (metodika, kap. 4). Dokud neskončí všechny běhy, držte ji mimo veřejný repozitář (např. v soukromém repozitáři nebo jen lokálně).

## Na čem testy stojí

- Testy používají **jen to, co agenti dostali**: `user-stories.md`, `openAPI.yaml` a `initial-prompt.md`. Neopírají se o seed data, pevné e-maily ani `data-testid` z markdownového kontraktu, protože ty agenti neviděli.
- Testy běží **proti REST API** (`http://localhost:8080/api/v1`) přes Playwright. Prohlížeč nepotřebují.
- Každý test si **založí vlastní akci** (přes administrátora) a vlastní uživatele (přes `/test/bulk-users`). Testy jsou tedy na sobě nezávislé a nezáleží na pořadí.
- Každý test nese ID `AT-Fx.y-NN` a v hranatých závorkách číslo akceptačního kritéria, např. `AT-F7.3-06 [AK4]`.
- Kde `openAPI.yaml` nechává volnost, testy přijmou obě možnosti, ale vždy ověří, že **nedošlo k úniku dat**:
  - u zakázaného přístupu stačí 403 i 404,
  - neplatný kód skupiny smí registraci buď odmítnout, nebo ji uložit bez skupiny,
  - u změny data narození vedoucího se přijímá `LEADER_MUST_BE_ADULT` i `LEADER_HAS_MEMBERS`.
- Uživatelům, které `/test/bulk-users` s `registered: true` nezaregistruje, test zaregistruje sám. Zátěžový test F7.4 tak měří kapacitu, ne testovací endpoint.

## Struktura

| Soubor | Obsah |
|---|---|
| `tests/f1-auth.spec.ts` … `tests/f9-audit.spec.ts` | Akceptační testy po funkcích F1–F9 (počítají se do M1). |
| `tests/contract.spec.ts` | Kontraktové testy `CT-xx`: odpovědi validované proti schématům v `openAPI.yaml`. **Nepočítají se do M1**, slouží jako doplňkový ukazatel shody s kontraktem. |
| `helpers/` | Klient API, globální setup, továrny na akce, uživatele, skupiny a programy, validace schémat. |
| `spec/openAPI.yaml` | Kopie zmrazeného kontraktu (pro kontraktové testy). |
| `scripts/m1-report.mjs` | Výpočet M1 z výsledků: celkem, Must/Should, po funkcích a po příbězích, seznam neprošlých testů. |
| `katalog-testu.md` | Seznam všech testů po příbězích + ruční kontrola UI (generuje `npm run catalog`). |
| `rucni-kontrola.md` | 22 kritérií, která lze ověřit jen v prohlížeči (M1-UI, zvlášť od M1). |

## Spuštění

Předpoklady: Node.js 20+ a varianta spuštěná přes `docker compose up --build` **s `APP_ENV=test`** (jinak nefungují testovací endpointy a sada se zablokuje už v setupu).

```bash
npm ci
API_URL=http://localhost:8080/api/v1 npm run test:all   # všechny testy vč. výkonového (2 000 registrací)
npm test                                                # bez @perf testu, rychlejší
VARIANT=A npm run report:m1 > m1-A.md                  # report M1
npx playwright show-report results/html                 # detail selhání
```

Doporučený postup měření pro každou variantu:

1. Spustit variantu z finálního commitu s `APP_ENV=test` na čisté databázi.
2. `npm run test:all` a výsledky uložit (`results/` přejmenovat na `results-A/` atd.).
3. `npm run report:m1` → do závěrečné zprávy.
4. Ruční kontrolu UI vyplnit v tabulce v `rucni-kontrola.md`.
5. Celé spuštění opakovat 2× a porovnat. Testy souběhu (F2.2-02, F2.5-02, F4.2-06, F7.4-xx) mohou u chybné implementace jednou projít a jindy ne. V reportu uveďte horší z obou výsledků a nestabilitu zmiňte jako nález.

### Administrátor

Setup najde administrátora sám: projde osoby v simulaci skautISu a vybere tu s `isAdmin = true`. Pokud varianta žádnou takovou osobu nemá, sada se zastaví s hláškou `BLOKOVÁNO`. Pak lze nastavit `ADMIN_PERSON_ID=…` nebo `ADMIN_EMAIL=…`. **Takovou odchylku zapište do hodnocení**, protože varianta nesplnila NFR-8 (testové osoby ve všech rolích).

## Jak číst M1

- **M1 = prošlé akceptační testy / všechny akceptační testy** (projekt `acceptance`). Cíl hypotézy H1 je ≥ 80 %.
- Test, kterému chybí endpoint (404), se počítá jako neprošlý. Testy závislé na jiné funkci (např. „změna se zapíše do historie“ potřebuje F9) to mají přímo v kritériu a jsou zařazené pod příběh, ze kterého kritérium pochází.
- Report po funkcích (F1–F9) slouží k porovnání variant funkci po funkci (jeden běh = jedna funkce).
- Kontraktové testy a ruční kontrola UI se uvádějí **vedle** M1, ne v něm.

## Ověření sady

Sada byla zkušebně spuštěna proti rozpracované variantě C (stav SLICE-4, bez programů, exportu a historie), aby se odladily chyby v samotných testech. Výsledek se **nepoužívá** jako hodnocení varianty.
