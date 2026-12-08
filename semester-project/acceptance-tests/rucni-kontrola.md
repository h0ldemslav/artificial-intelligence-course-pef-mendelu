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
