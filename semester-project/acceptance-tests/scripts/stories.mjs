// Příběhy z user-stories.md: priorita a název (pro report M1 a katalog).
export const STORIES = {
  'F1.1': ['Must', 'Přihlášení přes skautIS (simulace)'],
  'F1.2': ['Must', 'Odhlášení a ochrana stránek'],
  'F2.1': ['Must', 'Registrace na akci'],
  'F2.2': ['Must', 'Jedna registrace na osobu a akci'],
  'F2.3': ['Must', 'Časové okno registrace'],
  'F2.4': ['Should', 'Úprava vlastních údajů'],
  'F2.5': ['Should', 'Kapacita akce'],
  'F3.1': ['Must', 'Přidělení kódu'],
  'F3.2': ['Must', 'Zobrazení kódu'],
  'F4.1': ['Must', 'Založení skupiny'],
  'F4.2': ['Must', 'Připojení do skupiny kódem'],
  'F4.3': ['Must', 'Správa členů skupiny'],
  'F4.4': ['Should', 'Nastavení skupin pořadatelem'],
  'F5.1': ['Must', 'Nezletilý musí mít skupinu s plnoletým vedoucím'],
  'F5.2': ['Must', 'Vedoucí skupiny musí být plnoletý'],
  'F6.1': ['Must', 'Přístup k údajům podle kategorií'],
  'F6.2': ['Must', 'Přiřazení rolí pořadatelem'],
  'F7.1': ['Must', 'Vytvoření a úprava programu'],
  'F7.2': ['Should', 'Veřejný přehled programů'],
  'F7.3': ['Must', 'Přihlášení na program'],
  'F7.4': ['Must', 'Žádné přečerpání kapacity při náporu'],
  'F7.5': ['Should', 'Můj harmonogram'],
  'F7.6': ['Must', 'Přehled obsazenosti programů'],
  'F8.1': ['Must', 'Založení akce administrátorem'],
  'F8.2': ['Must', 'Přehled účastníků a skupin'],
  'F8.3': ['Should', 'Detail účastníka'],
  'F8.4': ['Must', 'Export s výběrem sloupců'],
  'F9.1': ['Must', 'Záznam operací'],
  'F9.2': ['Should', 'Prohlížení historie'],
};
export const FEATURES = {
  F1: 'Účet a přihlášení', F2: 'Registrace jednotlivce', F3: 'Identifikační kód', F4: 'Skupiny a vedoucí',
  F5: 'Pravidlo pro nezletilé', F6: 'Role a oprávnění', F7: 'Programy s kapacitou', F8: 'Administrace akce', F9: 'Historie operací',
};
export const idOf = (title) => title.match(/^(AT-F(\d)\.(\d)-[0-9a-z]+)/)?.[1];
export const storyOf = (title) => { const m = title.match(/^AT-F(\d\.\d)-/); return m ? `F${m[1]}` : null; };
