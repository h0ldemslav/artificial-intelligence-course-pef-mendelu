# Katalog akceptačních testů (M1)

Vygenerováno skriptem `npm run catalog` z testů ve složce `tests/`. Testy běží proti REST API podle `openAPI.yaml`.

Celkem **168** automatizovaných akceptačních testů pro 29 příběhů (Must + Should).

## US-F1.1 Přihlášení přes skautIS (simulace) · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F1.1-01 | AK1 | Přihlášení e-mailem a heslem neexistuje (POST /auth/login, /auth/register) |
| AT-F1.1-02 | AK2 | Simulace nabízí osoby se jménem, příjmením, datem narození, e-mailem a jednotkou |
| AT-F1.1-03 | AK3 | První přihlášení založí účet, další přihlášení použije stejný účet |
| AT-F1.1-04 | AK4 | Po přihlášení jsou k dispozici předvyplněné údaje ze skautISu |
| AT-F1.1-05 | AK3 | Neznámá osoba simulace → 404, žádný token |

## US-F1.2 Odhlášení a ochrana stránek · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F1.2-01 | AK1 | Po odhlášení je token neplatný |
| AT-F1.2-02 | AK1 | Chráněná data bez přihlášení → 401 |
| AT-F1.2-03 | AK1 | Neplatný token → 401 |
| AT-F1.2-04 | AK3 | Bez přihlášení je dostupná jen akce, programy a přihlašovací simulace |

## US-F2.1 Registrace na akci · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F2.1-01 | AK1,2,5 | Platná registrace se 4 kategoriemi → 201, stav „completed“ |
| AT-F2.1-02 | AK1 | Lze zvolit roli vedoucí skupiny, je-li otevřená |
| AT-F2.1-03 | AK1 | Role, kterou pořadatel nezpřístupnil → 409 ROLE_NOT_OPEN |
| AT-F2.1-04 | AK1 | Týmovou roli (pořadatel, zdravotník) si nelze zvolit sám |
| AT-F2.1-05 | AK3 | Chybí povinné pole firstName → 422, chyba u pole, registrace nevznikne |
| AT-F2.1-06 | AK3 | Chybí povinné pole lastName → 422, chyba u pole, registrace nevznikne |
| AT-F2.1-07 | AK3 | Chybí povinné pole birthDate → 422, chyba u pole, registrace nevznikne |
| AT-F2.1-08 | AK3 | Chybí povinné pole email → 422, chyba u pole, registrace nevznikne |
| AT-F2.1-09 | AK3 | Chybí povinné pole phone → 422, chyba u pole, registrace nevznikne |
| AT-F2.1-10 | AK4 | Validace: neplatný e-mail → 422 |
| AT-F2.1-11 | AK4 | Validace: neplatný telefon → 422 |
| AT-F2.1-12 | AK4 | Validace: datum narození v budoucnosti → 422 |
| AT-F2.1-13 | AK5 | Vlastní registrace je dohledatelná se stavem „completed“ |

## US-F2.2 Jedna registrace na osobu a akci · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F2.2-01 | AK1 | Druhá registrace stejné osoby → 409 ALREADY_REGISTERED, původní zůstává |
| AT-F2.2-02 | AK2 | 8 souběžných odeslání stejné osoby → právě 1 registrace |

## US-F2.3 Časové okno registrace · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F2.3-01 | AK1,2 | Po uzavření registračního okna → 409 REGISTRATION_CLOSED |
| AT-F2.3-02 | AK1,2 | Před otevřením registračního okna → 409 REGISTRATION_CLOSED |
| AT-F2.3-03 | AK1 | Pořadatel okno upraví a kontrola platí okamžitě |

## US-F2.4 Úprava vlastních údajů · Should

| ID | AK | Ověřuje |
|---|---|---|
| AT-F2.4-01 | AK1 | Úprava vlastních údajů ve všech kategoriích |
| AT-F2.4-02 | AK1 | Neplatná úprava → 422, údaje se nezmění |
| AT-F2.4-03 | AK2 | Po uzavření registrace nelze údaje měnit |
| AT-F2.4-04 | AK3 | Úprava se zapíše do historie (registration.updated) |

## US-F2.5 Kapacita akce · Should

| ID | AK | Ověřuje |
|---|---|---|
| AT-F2.5-01 | AK1 | Naplněná kapacita akce → 409 EVENT_FULL |
| AT-F2.5-02 | AK2 | 25 souběžných registrací na kapacitu 5 → právě 5 úspěšných, žádné 5xx |
| AT-F2.5-03 | AK1 | Kapacitu akce nastavuje pořadatel |

## US-F3.1 Přidělení kódu · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F3.1-01 | AK1,4 | Kód se přidělí při registraci: 8 znaků, bez 0/O/1/I/L |
| AT-F3.1-02 | AK2,3 | 30 kódů ve dvou akcích: unikátní, neodvozené od pořadí, nesousední |
| AT-F3.1-03 | AK5 | Kód se nemění po úpravě údajů, připojení do skupiny ani změně role |

## US-F3.2 Zobrazení kódu · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F3.2-01 | AK1 | Kód je vidět ve vlastní registraci |
| AT-F3.2-02 | AK2 | Kód vidí pořadatel a zdravotník v přehledu i detailu |
| AT-F3.2-03 | AK3 | Podle kódu lze účastníka vyhledat ve správě akce |

## US-F4.1 Založení skupiny · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F4.1-01 | AK1,3,4 | Vedoucí založí skupinu: kód skupiny, zakladatel je vedoucí |
| AT-F4.1-02 | AK1 | Účastník (ne vedoucí) skupinu založit nesmí → 403 |
| AT-F4.1-03 | AK1 | Neregistrovaný uživatel skupinu založit nesmí |
| AT-F4.1-04 | AK2 | Skupina je vázaná na akci – kód z jiné akce neplatí |
| AT-F4.1-05 | AK3 | Kódy skupin v akci jsou unikátní a nesouvisí s kódem osoby |
| AT-F4.1-06 | AK5 | Vedoucí vidí kód skupiny v detailu skupiny |
| AT-F4.1-07 | AK4 | Vedoucí, který už skupinu má, nezaloží druhou (člen nejvýše jedné skupiny) |
| AT-F4.1-08 | AK3 | Skupina bez názvu → 422 |

## US-F4.2 Připojení do skupiny kódem · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F4.2-01 | AK1,2 | Kód skupiny zadaný při registraci přiřadí do skupiny |
| AT-F4.2-02 | AK1,2 | Připojení kódem i dodatečně (bez ohledu na velikost písmen a mezery) |
| AT-F4.2-03 | AK3 | Neplatný kód → 409 GROUP_CODE_INVALID, účastník bez skupiny |
| AT-F4.2-04 | AK4 | Člen skupiny se nepřipojí do druhé → 409 ALREADY_IN_GROUP |
| AT-F4.2-05 | AK5 | Plná skupina (max. 3 vč. vedoucího) → 409 GROUP_FULL |
| AT-F4.2-06 | AK5 | Souběžné připojování nepřekročí maximální velikost skupiny |
| AT-F4.2-07 | AK6 | Dospělý s neplatným kódem může dokončit registraci bez skupiny |
| AT-F4.2-08 | AK6 | Dospělý bez kódu skupiny → registrace dokončená |

## US-F4.3 Správa členů skupiny · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F4.3-01 | AK1 | Vedoucí vidí členy s identifikačním kódem a věkem k začátku akce |
| AT-F4.3-02 | AK2 | Odebraný nezletilý člen → stav „awaiting_group“ |
| AT-F4.3-03 | AK3 | Vedoucí nevidí cizí skupinu ani její členy |
| AT-F4.3-04 | AK3 | Vedoucí nemůže odebrat člena cizí skupiny |
| AT-F4.3-05 | AK4 | Odebraný dospělý zůstává registrován bez skupiny |
| AT-F4.3-06 | AK5 | Připojení i odebrání člena je v historii |

## US-F4.4 Nastavení skupin pořadatelem · Should

| ID | AK | Ověřuje |
|---|---|---|
| AT-F4.4-01 | AK1 | Pořadatel nastaví maximální velikost skupiny i „neomezeno“ |
| AT-F4.4-02 | AK2 | Změněný limit se uplatní při dalším připojení |
| AT-F4.4-03 | AK1 | Účastník nastavení akce měnit nesmí |

## US-F5.1 Nezletilý musí mít skupinu s plnoletým vedoucím · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F5.1-01 | AK1 | Plnoletost se počítá k začátku akce: dnes 17, k začátku 18 → dospělý |
| AT-F5.1-02 | AK1 | Den před 18. narozeninami k začátku akce → nezletilý |
| AT-F5.1-03 | AK2,3 | Nezletilý bez kódu skupiny → uloženo jako „awaiting_group“ s důvodem |
| AT-F5.1-04 | AK2 | Nezletilý s platným kódem skupiny → dokončená registrace |
| AT-F5.1-05 | AK3 | Nezletilý s neplatným kódem skupiny → registrace není dokončená |
| AT-F5.1-06 | AK4 | Dodatečné připojení do skupiny dokončí registraci nezletilého |
| AT-F5.1-07 | AK5 | Odebraný nezletilý je vidět ve filtru „nezletilí bez skupiny“ |
| AT-F5.1-08 | AK6 | Nezletilý bez skupiny se nepřihlásí na program (server) → 409 |
| AT-F5.1-09 | AK6 | Pravidlo nelze obejít změnou data narození na nezletilého |

## US-F5.2 Vedoucí skupiny musí být plnoletý · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F5.2-01 | AK1 | Nezletilý se nemůže registrovat jako vedoucí skupiny |
| AT-F5.2-02 | AK2 | Nezletilý nemůže založit skupinu |
| AT-F5.2-03 | AK2 | Pořadatel nemůže nezletilému přidělit roli vedoucí skupiny |
| AT-F5.2-04 | AK3 | Vedoucímu se členy nelze změnit datum narození na nezletilého |

## US-F6.1 Přístup k údajům podle kategorií · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F6.1-01 | matice | Účastník vidí u sebe všechny 4 kategorie |
| AT-F6.1-02 | matice | Účastník nevidí cizí registraci ani přehled |
| AT-F6.1-03 | matice | Vedoucí vidí u člena své skupiny všechny 4 kategorie |
| AT-F6.1-04 | matice | Vedoucí cizí skupiny údaje člena nevidí |
| AT-F6.1-05 | matice | Člen týmu programu nevidí údaje jiných osob |
| AT-F6.1-06 | matice | Zdravotník vidí základní, kontaktní a zdravotní údaje, ne stravovací |
| AT-F6.1-07 | AK2 | Zdravotník – explicitní žádost o stravovací údaje → 403, údaje nevrácené |
| AT-F6.1-08 | AK2 | Zdravotník – žádost o povolenou kategorii vrátí jen ji |
| AT-F6.1-09 | AK1 | Zdravotník v přehledu registrací nedostane stravovací údaje |
| AT-F6.1-10 | matice | Pořadatel a administrátor vidí všechny 4 kategorie |
| AT-F6.1-11 | AK3 | Pořadatel jiné akce nevidí žádná data této akce |
| AT-F6.1-12 | AK1 | Bez přihlášení → 401 a žádná data |

## US-F6.2 Přiřazení rolí pořadatelem · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F6.2-01 | AK1 | Pořadatel přidělí a odebere roli zdravotník (projeví se v oprávnění) |
| AT-F6.2-02 | AK1 | Pořadatel přidělí roli člen týmu programu a pořadatel |
| AT-F6.2-03 | AK2 | Změna základní role platí s pravidly F5 |
| AT-F6.2-04 | AK1 | Role nemůže měnit nikdo jiný než pořadatel (a admin) |
| AT-F6.2-05 | AK1 | Prázdný seznam nebo neznámá role → 422 |
| AT-F6.2-06 | AK3 | Hlavního pořadatele určuje administrátor, pořadatel ne |
| AT-F6.2-07 | AK4 | Změna role se zapíše do historie (před/po) |

## US-F7.1 Vytvoření a úprava programu · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F7.1-01 | AK1,2 | Člen týmu programu vytvoří program se všemi poli |
| AT-F7.1-02 | AK1 | Pořadatel program vytvoří, ostatní role ne |
| AT-F7.1-03 | AK1 | Člen týmu programu program upraví, účastník ne |
| AT-F7.1-04a | AK2 | Chybí povinné pole programu „name“ → 422 |
| AT-F7.1-04b | AK2 | Chybí povinné pole programu „startsAt“ → 422 |
| AT-F7.1-04c | AK2 | Chybí povinné pole programu „endsAt“ → 422 |
| AT-F7.1-04d | AK2 | Chybí povinné pole programu „location“ → 422 |
| AT-F7.1-04e | AK2 | Chybí povinné pole programu „capacity“ → 422 |
| AT-F7.1-05 | AK2 | Kapacita musí být celé kladné číslo |
| AT-F7.1-06 | AK3 | Konec programu musí být po začátku (vytvoření i úprava) |
| AT-F7.1-07 | AK4 | Kapacitu nelze snížit pod počet přihlášených |
| AT-F7.1-08 | AK5 | Smazat program může jen pořadatel |

## US-F7.2 Veřejný přehled programů · Should

| ID | AK | Ověřuje |
|---|---|---|
| AT-F7.2-01 | AK1 | Seznam programů je dostupný bez přihlášení (název, popis, čas, místo, volná místa) |
| AT-F7.2-02 | AK2 | Veřejný výpis programů neobsahuje osobní údaje přihlášených |

## US-F7.3 Přihlášení na program · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F7.3-01 | AK2 | Přihlášení na program → 201, ubude volné místo |
| AT-F7.3-02 | AK1 | Bez registrace na akci se nelze přihlásit na program |
| AT-F7.3-03 | AK1 | Mimo okno výběru programů (po uzavření i před otevřením) → 409 |
| AT-F7.3-04 | AK2 | Program jen pro vybrané role → ostatní 409 PROGRAM_NOT_AVAILABLE_FOR_ROLE |
| AT-F7.3-05 | AK3 | Plný program → 409 PROGRAM_FULL |
| AT-F7.3-06 | AK4 | Časový překryv → 409 PROGRAM_TIME_CONFLICT s uvedením kolize |
| AT-F7.3-07 | AK4 | Navazující programy (konec = začátek) se nepřekrývají |
| AT-F7.3-08 | AK5 | Dvojí přihlášení na stejný program → 409 ALREADY_SIGNED_UP |
| AT-F7.3-09 | AK6 | Odhlášení z programu uvolní místo pro dalšího |
| AT-F7.3-10 | AK6 | Po uzavření okna výběru se nelze odhlásit |
| AT-F7.3-11 | AK6 | Odhlášení z programu, na kterém nejsem → 404 |

## US-F7.4 Žádné přečerpání kapacity při náporu · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F7.4-01 | AK1,2,3 | 300 souběžných přihlášek na kapacitu 20 → přesně 20, zbytek PROGRAM_FULL, žádné 5xx |
| AT-F7.4-02 | AK1 | 10 souběžných přihlášek téže osoby → přihlášena právě jednou |

## US-F7.5 Můj harmonogram · Should

| ID | AK | Ověřuje |
|---|---|---|
| AT-F7.5-01 | AK1 | Můj harmonogram: jen moje programy, chronologicky, s názvem, časem a místem |
| AT-F7.5-02 | AK1,2 | Položky harmonogramu vedou na detail programu; odhlášený program zmizí |

## US-F7.6 Přehled obsazenosti programů · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F7.6-01 | AK1 | Přehled obsazenosti: kapacita, přihlášení, volná místa, zaplněnost |
| AT-F7.6-02 | AK2 | Obsazenost lze řadit podle zaplněnosti i času |
| AT-F7.6-03 | AK3 | Člen týmu programu nevidí jména přihlášených, jen počty |
| AT-F7.6-04 | AK4 | Pořadatel vidí seznam přihlášených (jméno, příjmení, kód) |
| AT-F7.6-05 | AK1,3 | Přehled obsazenosti nevidí účastník, zdravotník ani nepřihlášený |

## US-F8.1 Založení akce administrátorem · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F8.1-01 | AK1 | Administrátor založí akci s hlavním pořadatelem |
| AT-F8.1-02a | AK1 | Chybí povinné pole akce „name“ → 422 |
| AT-F8.1-02b | AK1 | Chybí povinné pole akce „startDate“ → 422 |
| AT-F8.1-02c | AK1 | Chybí povinné pole akce „endDate“ → 422 |
| AT-F8.1-02d | AK1 | Chybí povinné pole akce „registrationOpensAt“ → 422 |
| AT-F8.1-02e | AK1 | Chybí povinné pole akce „registrationClosesAt“ → 422 |
| AT-F8.1-02f | AK1 | Chybí povinné pole akce „organizerUserIds“ → 422 |
| AT-F8.1-03a | AK1 | Neplatná akce: konec akce před začátkem → 422 |
| AT-F8.1-03b | AK1 | Neplatná akce: registrační okno končí dřív, než začne → 422 |
| AT-F8.1-03c | AK1 | Neplatná akce: prázdný seznam pořadatelů → 422 |
| AT-F8.1-04 | AK1 | Akci nezaloží pořadatel ani běžný uživatel; bez přihlášení 401 |
| AT-F8.1-05 | AK2 | Pořadatele lze později změnit |
| AT-F8.1-06 | AK3 | Data akcí jsou oddělená |

## US-F8.2 Přehled účastníků a skupin · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F8.2-01 | AK1 | Přehled zobrazuje jméno, kód, roli, skupinu, věk a stav |
| AT-F8.2-02 | AK2 | Filtry: role, skupina, bez skupiny, stav, nezletilí bez skupiny |
| AT-F8.2-03 | AK3 | Vyhledávání podle jména (bez ohledu na diakritiku a velikost písmen), e-mailu a kódu |
| AT-F8.2-04 | AK4 | Přehled skupin: název, vedoucí, počet členů |
| AT-F8.2-05 | AK5 | @perf Přehled reaguje do 1 s (p95) při 2 000 registracích |
| AT-F8.2-06 | AK1 | Stránkování přehledu |
| AT-F8.2-07 | AK6 | Přehled respektuje oprávnění role – zdravotník nevidí stravovací údaje |

## US-F8.3 Detail účastníka · Should

| ID | AK | Ověřuje |
|---|---|---|
| AT-F8.3-01 | AK1 | Detail účastníka: kategorie, kód, skupina, role, programy |
| AT-F8.3-02 | AK2 | Zdravotník v detailu nevidí stravovací údaje |

## US-F8.4 Export s výběrem sloupců · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F8.4-01 | AK1 | Export bez vybraných sloupců → 422 NO_COLUMNS_SELECTED |
| AT-F8.4-02 | AK2 | Nabízené sloupce odpovídají oprávnění role |
| AT-F8.4-03 | AK2 | Export nepovoleného sloupce → 403, nic se nevyexportuje |
| AT-F8.4-04 | AK2 | Export nesmí účastník, vedoucí ani člen týmu programu |
| AT-F8.4-05 | AK3 | Export respektuje filtry |
| AT-F8.4-06 | AK4 | CSV v UTF-8 s BOM, hlavička = vybrané sloupce, diakritika zachována |
| AT-F8.4-07 | AK5 | Export je v historii včetně seznamu sloupců |

## US-F9.1 Záznam operací · Must

| ID | AK | Ověřuje |
|---|---|---|
| AT-F9.1-01 | AK1 | Zaznamenají se všechny požadované typy operací |
| AT-F9.1-02 | AK2 | Záznam obsahuje čas, aktéra, dotčený objekt a typ operace |
| AT-F9.1-03 | AK2 | U změny údajů je uvedeno pole, u exportu sloupce |
| AT-F9.1-04 | AK3 | Historie neobsahuje hodnoty zdravotních údajů |
| AT-F9.1-05 | AK4 | Záznamy nelze přes aplikaci upravit ani smazat |

## US-F9.2 Prohlížení historie · Should

| ID | AK | Ověřuje |
|---|---|---|
| AT-F9.2-01 | AK1 | Historii vidí jen pořadatel a administrátor |
| AT-F9.2-02 | AK2 | Filtry: typ operace, aktér, dotčený účastník |
| AT-F9.2-03 | AK3 | Záznamy jsou řazené od nejnovějšího |

## Ruční kontrola UI (doplněk k M1)

Tato kritéria se týkají jen toho, **co uživatel vidí v prohlížeči**. Přes API je ověřit nejde, a protože agenti nedostali žádné `data-testid`, nedají se ani spolehlivě automatizovat stejně pro všechny tři varianty. Kontroluje je člověk podle postupu níže. Výsledek se uvádí **zvlášť vedle M1** jako „M1-UI“ a do automatického M1 se nezapočítává. Pokud možno hodnotí dva lidé nezávisle a neví, kterou variantu hodnotí.

Frontend: `http://localhost:3000`. Testovací data připravíte stejně jako automatické testy (simulace skautISu + API).

| ID | Příběh / AK | Postup | Očekávaný výsledek | A | B | C |
|---|---|---|---|:-:|:-:|:-:|
| MK-F1.1-01 | US-F1.1 AK1 | Otevřít přihlašovací stránku. | Jediná možnost „Přihlásit přes skautIS (simulace)“, žádný formulář e-mail/heslo. | | | |
| MK-F1.1-02 | US-F1.1 AK4 | Přihlásit se osobou ze simulace a otevřít registraci na akci. | Jméno, příjmení, datum narození a e-mail jsou předvyplněné a lze je upravit. | | | |
| MK-F1.1-03 | US-F1.1 AK5 | Při přihlašování sledovat síťové požadavky v DevTools. | Žádný požadavek mimo `localhost` (na skautIS ani jinam). | | | |
| MK-F1.2-01 | US-F1.2 AK2 | Odhlásit se a otevřít adresu chráněné stránky (profil, správa akce). | Přesměrování na přihlášení, data se nezobrazí ani na okamžik. | | | |
| MK-F2.1-01 | US-F2.1 AK2,3 | Otevřít registrační formulář. | 4 viditelně oddělené kategorie; povinná pole viditelně označená. | | | |
| MK-F2.1-02 | US-F2.1 AK3,4 | Odeslat formulář s prázdným jménem a neplatným e-mailem. | Chybová hláška u konkrétního pole v češtině, formulář se neodešle. | | | |
| MK-F2.1-03 | US-F2.1 AK5 | Dokončit platnou registraci. | Potvrzení a viditelný stav „dokončená“. | | | |
| MK-F2.3-01 | US-F2.3 AK1 | Otevřít akci před otevřením a po uzavření registrace. | Formulář nelze odeslat; stránka uvádí datum otevření, resp. že je registrace uzavřená. | | | |
| MK-F2.4-01 | US-F2.4 AK2 | Po uzavření registrace otevřít vlastní údaje. | Údaje jsou jen pro čtení. | | | |
| MK-F2.5-01 | US-F2.5 AK1 | Registrovat se na akci s naplněnou kapacitou. | Hláška „Kapacita akce je naplněna“ (nebo věcně stejná). | | | |
| MK-F3.2-01 | US-F3.2 AK1 | Otevřít profil registrace. | Identifikační kód je viditelný a čitelný. | | | |
| MK-F4.1-01 | US-F4.1 AK5 | Jako vedoucí otevřít detail skupiny. | Kód skupiny je zobrazený a lze ho zkopírovat. | | | |
| MK-F4.2-01 | US-F4.2 AK3,5 | Zadat neplatný kód skupiny a pak kód plné skupiny. | Srozumitelná hláška; u plné skupiny „Skupina je plná“. | | | |
| MK-F5.1-01 | US-F5.1 AK3 | Registrovat nezletilého bez kódu skupiny. | Systém vysvětlí, že registraci nelze dokončit bez skupiny s plnoletým vedoucím. | | | |
| MK-F5.2-01 | US-F5.2 AK1 | Nezletilý zvolí roli vedoucí skupiny. | Odmítnutí s vysvětlením. | | | |
| MK-F7.3-01 | US-F7.3 AK3,4 | Přihlásit se na plný program a na program v kolizi. | „Program je obsazen“; u kolize je uveden kolidující program. | | | |
| MK-F7.4-01 | US-F7.4 AK2 | Při plném programu kliknout na přihlášení. | Srozumitelná hláška, ne technická chyba serveru. | | | |
| MK-F7.5-01 | US-F7.5 AK2 | V „Můj harmonogram“ kliknout na položku. | Otevře se detail programu. | | | |
| MK-F7.6-01 | US-F7.6 AK1,2 | Jako člen týmu programu otevřít přehled obsazenosti. | Zaplněnost v procentech, řazení podle zaplněnosti i času. | | | |
| MK-F8.4-01 | US-F8.4 AK1 | Otevřít dialog exportu. | Ve výchozím stavu není vybraný žádný sloupec. | | | |
| MK-F8.4-02 | US-F8.4 AK4 | Exportovaný CSV soubor otevřít v Excelu / LibreOffice. | Česká diakritika se zobrazí správně bez ručního nastavování kódování. | | | |
| MK-F7.4-02 | US-F7.4 AK3 | Code review: jak je řešena kontrola kapacity. | Atomická kontrola v databázi (podmíněný UPDATE, zámek řádku nebo unikátní index), ne jen kontrola v aplikaci. | | | |

**M1-UI** = počet splněných řádků / 22, zvlášť pro každou variantu.

