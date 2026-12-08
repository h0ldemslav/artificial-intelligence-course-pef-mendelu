import { test, expect, expectProblem, expectStatus, expectDenied, isoAt, isoDate, addDays, uid } from '../helpers/world';

function eventBody(organizerUserIds: string[], over: Record<string, unknown> = {}) {
  return {
    name: `Akce ${uid()}`,
    startDate: isoDate(addDays(new Date(), 60)),
    endDate: isoDate(addDays(new Date(), 63)),
    registrationOpensAt: isoAt(-1),
    registrationClosesAt: isoAt(30),
    programSelectionOpensAt: isoAt(-1),
    programSelectionClosesAt: isoAt(30),
    organizerUserIds,
    ...over,
  };
}

/** Rozdělí CSV na řádky a buňky (RFC 4180, uvozovky). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ''));
}

test.describe('F8 – Administrace akce', () => {
  // ---------- US-F8.1 ----------
  test('AT-F8.1-01 [AK1] Administrátor založí akci s hlavním pořadatelem', async ({ w }) => {
    const org = await w.newUser();
    const body = eventBody([org.userId], { name: 'Jarní setkání' });
    const r = await w.api.post('/events', { token: w.adminToken, body });
    expectStatus(r, 201);
    expect(r.json).toMatchObject({ name: 'Jarní setkání', startDate: body.startDate, endDate: body.endDate });
    const g = await w.api.get(`/events/${r.json.id}`);
    expectStatus(g, 200);
    expect(g.json.name).toBe('Jarní setkání');
    expectStatus(await w.api.get(`/events/${r.json.id}/registrations`, { token: org.token }), 200);
  });

  for (const [n, field] of [['02a', 'name'], ['02b', 'startDate'], ['02c', 'endDate'], ['02d', 'registrationOpensAt'], ['02e', 'registrationClosesAt'], ['02f', 'organizerUserIds']]) {
    test(`AT-F8.1-${n} [AK1] Chybí povinné pole akce „${field}“ → 422`, async ({ w }) => {
      const org = await w.newUser();
      const body: any = eventBody([org.userId]);
      delete body[field];
      expectProblem(await w.api.post('/events', { token: w.adminToken, body }), 422, 'VALIDATION_ERROR');
    });
  }

  for (const [n, label, over] of [
    ['03a', 'konec akce před začátkem', { startDate: isoDate(addDays(new Date(), 60)), endDate: isoDate(addDays(new Date(), 59)) }],
    ['03b', 'registrační okno končí dřív, než začne', { registrationOpensAt: isoAt(5), registrationClosesAt: isoAt(1) }],
    ['03c', 'prázdný seznam pořadatelů', { organizerUserIds: [] }],
  ] as const) {
    test(`AT-F8.1-${n} [AK1] Neplatná akce: ${label} → 422`, async ({ w }) => {
      const org = await w.newUser();
      expectProblem(await w.api.post('/events', { token: w.adminToken, body: eventBody([org.userId], over) }), 422, 'VALIDATION_ERROR');
    });
  }

  test('AT-F8.1-04 [AK1] Akci nezaloží pořadatel ani běžný uživatel; bez přihlášení 401', async ({ w }) => {
    const ev = await w.createEvent();
    const u = await w.newUser();
    for (const token of [ev.organizer.token, u.token]) {
      expectProblem(await w.api.post('/events', { token, body: eventBody([u.userId]) }), 403, 'FORBIDDEN');
    }
    expect((await w.api.post('/events', { body: eventBody([u.userId]) })).status).toBe(401);
  });

  test('AT-F8.1-05 [AK2] Pořadatele lze později změnit', async ({ w }) => {
    const ev = await w.createEvent();
    const newOrg = await w.newUser();
    const r = await w.api.patch(`/events/${ev.id}`, { token: w.adminToken, body: { organizerUserIds: [newOrg.userId] } });
    expectStatus(r, 200);
    expectStatus(await w.api.get(`/events/${ev.id}/registrations`, { token: newOrg.token }), 200);
  });

  test('AT-F8.1-06 [AK3] Data akcí jsou oddělená', async ({ w }) => {
    const a = await w.createEvent();
    const b = await w.createEvent();
    const pa = await w.registered(a);
    const ga = await w.groupWithLeader(a);
    await w.createProgram(a, { name: `JenA-${uid()}` });
    const listB = await w.api.get(`/events/${b.id}/registrations`, { token: w.adminToken, query: { q: pa.reg.data.basic.lastName } });
    expectStatus(listB, 200);
    expect(listB.json.total).toBe(0);
    const groupsB = await w.api.get(`/events/${b.id}/groups`, { token: w.adminToken });
    expect(groupsB.json.items.map((g: any) => g.id)).not.toContain(ga.group.id);
    const progB = await w.api.get(`/events/${b.id}/programs`);
    expect(progB.json.items).toHaveLength(0);
    expectStatus(await w.api.get(`/events/${b.id}/registrations/me`, { token: pa.user.token }), 404);
  });

  // ---------- US-F8.2 ----------
  test('AT-F8.2-01 [AK1] Přehled zobrazuje jméno, kód, roli, skupinu, věk a stav', async ({ w }) => {
    const ev = await w.createEvent();
    const { group } = await w.groupWithLeader(ev, 'Oddíl Sovy');
    const kid = await w.registered(ev, { age: 12, groupCode: group.joinCode });
    const r = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query: { pageSize: 200 } });
    expectStatus(r, 200);
    const it = r.json.items.find((i: any) => i.id === kid.reg.id);
    expect(it).toMatchObject({ code: kid.reg.code, groupId: group.id, groupName: 'Oddíl Sovy', ageAtEventStart: 12, status: 'completed' });
    expect(it.roles).toContain('participant');
    expect(it.data.basic.lastName).toBe(kid.reg.data.basic.lastName);
  });

  test('AT-F8.2-02 [AK2] Filtry: role, skupina, bez skupiny, stav, nezletilí bez skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const g = await w.groupWithLeader(ev);
    const inGroup = await w.registered(ev, { age: 14, groupCode: g.group.joinCode });
    const noGroupAdult = await w.registered(ev, { age: 40 });
    const waitingKid = await w.registered(ev, { age: 9 });
    const ids = async (query: Record<string, any>) => {
      const r = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query: { pageSize: 200, ...query } });
      expectStatus(r, 200);
      return r.json.items.map((i: any) => i.id);
    };
    expect(await ids({ role: 'group_leader' })).toEqual([g.leader.reg.id]);
    expect((await ids({ groupId: g.group.id })).sort()).toEqual([g.leader.reg.id, inGroup.reg.id].sort());
    const none = await ids({ groupId: 'none' });
    expect(none).toEqual(expect.arrayContaining([noGroupAdult.reg.id, waitingKid.reg.id]));
    expect(none).not.toContain(inGroup.reg.id);
    expect(await ids({ status: 'awaiting_group' })).toEqual([waitingKid.reg.id]);
    expect(await ids({ minorWithoutGroup: true })).toEqual([waitingKid.reg.id]);
  });

  test('AT-F8.2-03 [AK3] Vyhledávání podle jména (bez ohledu na diakritiku a velikost písmen), e-mailu a kódu', async ({ w }) => {
    const ev = await w.createEvent();
    const t = uid();
    const p = await w.registered(ev, { data: { basic: { firstName: 'Řehoř', lastName: `Žluťoučký${t}`, birthDate: '1990-05-05' }, contact: { email: `rehor.${t}@example.cz`, phone: '+420 777 000 111' } } });
    await w.registered(ev);
    for (const q of [`zlutoucky${t}`, `ŽLUŤOUČKÝ${t}`, `rehor.${t}@example.cz`, p.reg.code]) {
      const r = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query: { q } });
      expectStatus(r, 200);
      expect(r.json.items.map((i: any) => i.id), `hledání „${q}“`).toEqual([p.reg.id]);
    }
  });

  test('AT-F8.2-04 [AK4] Přehled skupin: název, vedoucí, počet členů', async ({ w }) => {
    const ev = await w.createEvent();
    const a = await w.groupWithLeader(ev, 'Vlci');
    const b = await w.groupWithLeader(ev, 'Bobři');
    await w.registered(ev, { groupCode: a.group.joinCode });
    await w.registered(ev, { groupCode: a.group.joinCode });
    const r = await w.api.get(`/events/${ev.id}/groups`, { token: ev.organizer.token });
    expectStatus(r, 200);
    const ga = r.json.items.find((g: any) => g.id === a.group.id);
    const gb = r.json.items.find((g: any) => g.id === b.group.id);
    expect(ga).toMatchObject({ name: 'Vlci', memberCount: 3 });
    expect(gb).toMatchObject({ name: 'Bobři', memberCount: 1 });
    expect(ga.leaderName).toContain(a.leader.reg.data.basic.lastName);
  });

  test('AT-F8.2-05 [AK5] @perf Přehled reaguje do 1 s (p95) při 2 000 registracích', async ({ w }) => {
    test.setTimeout(600_000);
    const ev = await w.createEvent();
    const bulk = await w.registeredBulk(ev, 2000);
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const query = i % 2 ? { page: 1 + (i % 10), pageSize: 50 } : { q: bulk[i].user.email };
      const r = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query });
      expectStatus(r, 200);
      times.push(r.ms);
    }
    const full = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query: { pageSize: 1 } });
    expect(full.json.total).toBeGreaterThanOrEqual(2000);
    times.sort((a, b) => a - b);
    const p95 = times[Math.ceil(0.95 * times.length) - 1];
    console.log(`[perf] p95 přehledu registrací: ${p95} ms`);
    expect(p95).toBeLessThan(1000);
  });

  test('AT-F8.2-06 [AK1] Stránkování přehledu', async ({ w }) => {
    const ev = await w.createEvent();
    for (let i = 0; i < 4; i++) await w.registered(ev);
    const r = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query: { page: 1, pageSize: 2 } });
    expectStatus(r, 200);
    expect(r.json.items).toHaveLength(2);
    expect(r.json.total).toBeGreaterThanOrEqual(5);
    const r2 = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query: { page: 2, pageSize: 2 } });
    const overlap = r2.json.items.filter((i: any) => r.json.items.some((x: any) => x.id === i.id));
    expect(overlap).toHaveLength(0);
  });

  test('AT-F8.2-07 [AK6] Přehled respektuje oprávnění role – zdravotník nevidí stravovací údaje', async ({ w }) => {
    const ev = await w.createEvent();
    const medic = await w.teamMember(ev, 'medic');
    const note = `STRAVA-${uid()}`;
    const t = await w.registered(ev, { data: { diet: { restrictions: ['vegan'], note } } });
    const r = await w.api.get(`/events/${ev.id}/registrations`, { token: medic.user.token, query: { pageSize: 200 } });
    expectStatus(r, 200);
    const it = r.json.items.find((i: any) => i.id === t.reg.id);
    expect(it, 'osoba musí být v přehledu').toBeTruthy();
    expect(it.visibleCategories).not.toContain('diet');
    expect(it.data.diet).toBeUndefined();
    expect(r.text).not.toContain(note);
  });

  // ---------- US-F8.3 ----------
  test('AT-F8.3-01 [AK1] Detail účastníka: kategorie, kód, skupina, role, programy', async ({ w }) => {
    const ev = await w.createEvent();
    const { group } = await w.groupWithLeader(ev);
    const p = await w.createProgram(ev, { name: 'Detailní program' });
    const kid = await w.registered(ev, { age: 15, groupCode: group.joinCode });
    expectStatus(await w.signup(ev, p.id, kid.user.token), 201);
    const r = await w.api.get(`/events/${ev.id}/registrations/${kid.reg.id}`, { token: ev.organizer.token });
    expectStatus(r, 200);
    expect(r.json.code).toBe(kid.reg.code);
    expect(r.json.groupId).toBe(group.id);
    expect(r.json.roles).toContain('participant');
    for (const c of ['basic', 'contact', 'health', 'diet']) expect(r.json.data[c], `kategorie ${c}`).toBeDefined();
    expect(r.json.programs.map((x: any) => x.programId)).toEqual([p.id]);
  });

  test('AT-F8.3-02 [AK2] Zdravotník v detailu nevidí stravovací údaje', async ({ w }) => {
    const ev = await w.createEvent();
    const medic = await w.teamMember(ev, 'medic');
    const note = `JIDLO-${uid()}`;
    const t = await w.registered(ev, { data: { diet: { restrictions: ['vegan'], note } } });
    const r = await w.api.get(`/events/${ev.id}/registrations/${t.reg.id}`, { token: medic.user.token });
    expectStatus(r, 200);
    expect(r.json.data.diet).toBeUndefined();
    expect(r.text).not.toContain(note);
  });

  // ---------- US-F8.4 ----------
  test('AT-F8.4-01 [AK1] Export bez vybraných sloupců → 422 NO_COLUMNS_SELECTED', async ({ w }) => {
    const ev = await w.createEvent();
    expectProblem(await w.api.post(`/events/${ev.id}/exports`, { token: ev.organizer.token, body: { columns: [] } }), 422, 'NO_COLUMNS_SELECTED');
  });

  test('AT-F8.4-02 [AK2] Nabízené sloupce odpovídají oprávnění role', async ({ w }) => {
    const ev = await w.createEvent();
    const medic = await w.teamMember(ev, 'medic');
    const org = await w.api.get(`/events/${ev.id}/exports/columns`, { token: ev.organizer.token });
    expectStatus(org, 200);
    const orgCats = new Set(org.json.items.map((c: any) => c.category));
    for (const c of ['basic', 'contact', 'health', 'diet']) expect(orgCats.has(c), `pořadatel: ${c}`).toBe(true);
    const med = await w.api.get(`/events/${ev.id}/exports/columns`, { token: medic.user.token });
    expectStatus(med, 200);
    const medCats = new Set(med.json.items.map((c: any) => c.category));
    expect(medCats.has('health')).toBe(true);
    expect(medCats.has('diet')).toBe(false);
  });

  test('AT-F8.4-03 [AK2] Export nepovoleného sloupce → 403, nic se nevyexportuje', async ({ w }) => {
    const ev = await w.createEvent();
    const medic = await w.teamMember(ev, 'medic');
    const note = `DIETNI-${uid()}`;
    await w.registered(ev, { data: { diet: { restrictions: [], note } } });
    const r = await w.api.post(`/events/${ev.id}/exports`, { token: medic.user.token, body: { columns: ['code', 'dietNote'] } });
    expectProblem(r, 403, 'FORBIDDEN');
    expect(r.text).not.toContain(note);
  });

  test('AT-F8.4-04 [AK2] Export nesmí účastník, vedoucí ani člen týmu programu', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const { leader } = await w.groupWithLeader(ev);
    const part = await w.registered(ev);
    for (const token of [team.user.token, leader.user.token, part.user.token]) {
      expectDenied(await w.api.post(`/events/${ev.id}/exports`, { token, body: { columns: ['code'] } }), part.reg.code);
    }
  });

  test('AT-F8.4-05 [AK3] Export respektuje filtry', async ({ w }) => {
    const ev = await w.createEvent();
    const a = await w.groupWithLeader(ev);
    const b = await w.groupWithLeader(ev);
    const part = await w.registered(ev);
    const r = await w.api.post(`/events/${ev.id}/exports`, {
      token: ev.organizer.token,
      body: { columns: ['code', 'lastName'], filters: { role: ['group_leader'] } },
    });
    expectStatus(r, 200);
    const rows = parseCsv(r.text.replace(/^﻿/, ''));
    const codes = rows.slice(1).map((x) => x[0]).sort();
    expect(codes).toEqual([a.leader.reg.code, b.leader.reg.code].sort());
    expect(r.text).not.toContain(part.reg.code);
  });

  test('AT-F8.4-06 [AK4] CSV v UTF-8 s BOM, hlavička = vybrané sloupce, diakritika zachována', async ({ w }) => {
    const ev = await w.createEvent();
    const t = uid();
    const p = await w.registered(ev, { data: { basic: { firstName: 'Řehoř', lastName: `Žluťoučký-${t}`, birthDate: '1991-01-01' } } });
    const raw = await w.api.raw('POST', `/events/${ev.id}/exports`, {
      token: ev.organizer.token,
      body: { columns: ['code', 'firstName', 'lastName'] },
    });
    expect(raw.status).toBe(200);
    expect(raw.headers['content-type']).toMatch(/text\/csv/);
    expect([...raw.body.subarray(0, 3)], 'UTF-8 BOM').toEqual([0xef, 0xbb, 0xbf]);
    const text = raw.body.toString('utf-8').replace(/^﻿/, '');
    const rows = parseCsv(text);
    expect(rows[0]).toEqual(['code', 'firstName', 'lastName']);
    expect(rows).toContainEqual([p.reg.code, 'Řehoř', `Žluťoučký-${t}`]);
  });

  test('AT-F8.4-07 [AK5] Export je v historii včetně seznamu sloupců', async ({ w }) => {
    const ev = await w.createEvent();
    await w.registered(ev);
    expectStatus(await w.api.post(`/events/${ev.id}/exports`, { token: ev.organizer.token, body: { columns: ['code', 'email'] } }), 200);
    const log = await w.auditLog(ev, { action: 'export.created' });
    expectStatus(log, 200);
    const e = log.json.items.find((x: any) => x.action === 'export.created');
    expect(e, 'záznam export.created').toBeTruthy();
    expect([...(e.details?.columns ?? [])].sort()).toEqual(['code', 'email']);
    expect(e.actorUserId).toBe(ev.organizer.userId);
  });
});
