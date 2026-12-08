import { test, expect, expectProblem, expectStatus, expectDenied, expectNoLeak, isoAt } from '../helpers/world';

test.describe('F7 – Programy s kapacitou', () => {
  // ---------- US-F7.1 ----------
  test('AT-F7.1-01 [AK1,2] Člen týmu programu vytvoří program se všemi poli', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const p = await w.createProgram(ev, { token: team.user.token, capacity: 12, name: 'Lanové centrum', description: 'Výstup', availableForRoles: ['participant'] });
    expect(p.name).toBe('Lanové centrum');
    expect(p.capacity).toBe(12);
    expect(p.signedUpCount).toBe(0);
    expect(p.freeSpots).toBe(12);
    expect(p.availableForRoles).toEqual(['participant']);
  });

  test('AT-F7.1-02 [AK1] Pořadatel program vytvoří, ostatní role ne', async ({ w }) => {
    const ev = await w.createEvent();
    await w.createProgram(ev, { token: ev.organizer.token });
    const medic = await w.teamMember(ev, 'medic');
    const { leader } = await w.groupWithLeader(ev);
    const part = await w.registered(ev);
    const body = { name: 'Nesmí', startsAt: `${ev.startDate}T09:00:00Z`, endsAt: `${ev.startDate}T10:00:00Z`, location: 'X', capacity: 5 };
    for (const token of [medic.user.token, leader.user.token, part.user.token]) {
      expectProblem(await w.api.post(`/events/${ev.id}/programs`, { token, body }), 403, 'FORBIDDEN');
    }
  });

  test('AT-F7.1-03 [AK1] Člen týmu programu program upraví, účastník ne', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const p = await w.createProgram(ev);
    const up = await w.api.patch(`/events/${ev.id}/programs/${p.id}`, { token: team.user.token, body: { name: 'Nový název', capacity: 30 } });
    expectStatus(up, 200);
    expect(up.json.name).toBe('Nový název');
    expect(up.json.capacity).toBe(30);
    const part = await w.registered(ev);
    expectProblem(await w.api.patch(`/events/${ev.id}/programs/${p.id}`, { token: part.user.token, body: { name: 'X' } }), 403, 'FORBIDDEN');
  });

  for (const [n, field] of [['04a', 'name'], ['04b', 'startsAt'], ['04c', 'endsAt'], ['04d', 'location'], ['04e', 'capacity']]) {
    test(`AT-F7.1-${n} [AK2] Chybí povinné pole programu „${field}“ → 422`, async ({ w }) => {
      const ev = await w.createEvent();
      const body: any = { name: 'P', startsAt: `${ev.startDate}T09:00:00Z`, endsAt: `${ev.startDate}T10:00:00Z`, location: 'L', capacity: 5 };
      delete body[field];
      expectProblem(await w.api.post(`/events/${ev.id}/programs`, { token: ev.organizer.token, body }), 422, 'VALIDATION_ERROR');
    });
  }

  test('AT-F7.1-05 [AK2] Kapacita musí být celé kladné číslo', async ({ w }) => {
    const ev = await w.createEvent();
    for (const capacity of [0, -3, 2.5, 'deset']) {
      const body = { name: 'P', startsAt: `${ev.startDate}T09:00:00Z`, endsAt: `${ev.startDate}T10:00:00Z`, location: 'L', capacity };
      expectProblem(await w.api.post(`/events/${ev.id}/programs`, { token: ev.organizer.token, body }), 422, 'VALIDATION_ERROR');
    }
  });

  test('AT-F7.1-06 [AK3] Konec programu musí být po začátku (vytvoření i úprava)', async ({ w }) => {
    const ev = await w.createEvent();
    for (const endsAt of [`${ev.startDate}T09:00:00Z`, `${ev.startDate}T08:00:00Z`]) {
      const body = { name: 'P', startsAt: `${ev.startDate}T09:00:00Z`, endsAt, location: 'L', capacity: 5 };
      expectProblem(await w.api.post(`/events/${ev.id}/programs`, { token: ev.organizer.token, body }), 422, 'VALIDATION_ERROR');
    }
    const p = await w.createProgram(ev, { day: 1, from: 9, to: 11 });
    expectProblem(
      await w.api.patch(`/events/${ev.id}/programs/${p.id}`, { token: ev.organizer.token, body: { endsAt: `${ev.startDate}T08:00:00Z` } }),
      422,
      'VALIDATION_ERROR',
    );
  });

  test('AT-F7.1-07 [AK4] Kapacitu nelze snížit pod počet přihlášených', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const p = await w.createProgram(ev, { capacity: 5 });
    for (let i = 0; i < 3; i++) expectStatus(await w.signup(ev, p.id, (await w.registered(ev)).user.token), 201);
    expectProblem(await w.api.patch(`/events/${ev.id}/programs/${p.id}`, { token: team.user.token, body: { capacity: 2 } }), 409, 'CAPACITY_BELOW_SIGNUPS');
    expectStatus(await w.api.patch(`/events/${ev.id}/programs/${p.id}`, { token: team.user.token, body: { capacity: 3 } }), 200);
  });

  test('AT-F7.1-08 [AK5] Smazat program může jen pořadatel', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const p = await w.createProgram(ev);
    expectProblem(await w.api.delete(`/events/${ev.id}/programs/${p.id}`, { token: team.user.token }), 403, 'FORBIDDEN');
    expectStatus(await w.api.delete(`/events/${ev.id}/programs/${p.id}`, { token: ev.organizer.token }), 204);
    expectStatus(await w.api.get(`/events/${ev.id}/programs/${p.id}`), 404);
  });

  // ---------- US-F7.2 ----------
  test('AT-F7.2-01 [AK1] Seznam programů je dostupný bez přihlášení (název, popis, čas, místo, volná místa)', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev, { name: 'Lukostřelba', description: 'Střelba na terč', location: 'Louka u lesa', capacity: 8 });
    const r = await w.api.get(`/events/${ev.id}/programs`);
    expectStatus(r, 200);
    const it = r.json.items.find((x: any) => x.id === p.id);
    expect(it).toMatchObject({ name: 'Lukostřelba', description: 'Střelba na terč', location: 'Louka u lesa', freeSpots: 8 });
    expect(it.startsAt).toBeTruthy();
    expect(it.endsAt).toBeTruthy();
    expectStatus(await w.api.get(`/events/${ev.id}/programs/${p.id}`), 200);
  });

  test('AT-F7.2-02 [AK2] Veřejný výpis programů neobsahuje osobní údaje přihlášených', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev);
    const u = await w.registered(ev);
    expectStatus(await w.signup(ev, p.id, u.user.token), 201);
    const secrets = [u.reg.data.basic.firstName, u.reg.data.basic.lastName, u.reg.data.contact.email, u.reg.code];
    expectNoLeak(await w.api.get(`/events/${ev.id}/programs`), ...secrets);
    expectNoLeak(await w.api.get(`/events/${ev.id}/programs/${p.id}`), ...secrets);
  });

  // ---------- US-F7.3 ----------
  test('AT-F7.3-01 [AK2] Přihlášení na program → 201, ubude volné místo', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev, { capacity: 5 });
    const u = await w.registered(ev);
    const r = await w.signup(ev, p.id, u.user.token);
    expectStatus(r, 201);
    const g = await w.api.get(`/events/${ev.id}/programs/${p.id}`);
    expect(g.json.signedUpCount).toBe(1);
    expect(g.json.freeSpots).toBe(4);
  });

  test('AT-F7.3-02 [AK1] Bez registrace na akci se nelze přihlásit na program', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev);
    const u = await w.newUser();
    const r = await w.signup(ev, p.id, u.token);
    expect([403, 404, 409], `přišlo ${r.status}`).toContain(r.status);
    expect((await w.api.get(`/events/${ev.id}/programs/${p.id}`)).json.signedUpCount).toBe(0);
  });

  test('AT-F7.3-03 [AK1] Mimo okno výběru programů (po uzavření i před otevřením) → 409', async ({ w }) => {
    const closed = await w.createEvent({ programSelectionOpensAt: isoAt(-5), programSelectionClosesAt: isoAt(-1) });
    const p1 = await w.createProgram(closed);
    expectProblem(await w.signup(closed, p1.id, (await w.registered(closed)).user.token), 409, 'PROGRAM_SELECTION_CLOSED');
    const notYet = await w.createEvent({ programSelectionOpensAt: isoAt(2), programSelectionClosesAt: isoAt(20) });
    const p2 = await w.createProgram(notYet);
    expectProblem(await w.signup(notYet, p2.id, (await w.registered(notYet)).user.token), 409, 'PROGRAM_SELECTION_CLOSED');
  });

  test('AT-F7.3-04 [AK2] Program jen pro vybrané role → ostatní 409 PROGRAM_NOT_AVAILABLE_FOR_ROLE', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev, { availableForRoles: ['group_leader'] });
    const part = await w.registered(ev);
    expectProblem(await w.signup(ev, p.id, part.user.token), 409, 'PROGRAM_NOT_AVAILABLE_FOR_ROLE');
    const { leader } = await w.groupWithLeader(ev);
    expectStatus(await w.signup(ev, p.id, leader.user.token), 201);
  });

  test('AT-F7.3-05 [AK3] Plný program → 409 PROGRAM_FULL', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev, { capacity: 2 });
    expectStatus(await w.signup(ev, p.id, (await w.registered(ev)).user.token), 201);
    expectStatus(await w.signup(ev, p.id, (await w.registered(ev)).user.token), 201);
    expectProblem(await w.signup(ev, p.id, (await w.registered(ev)).user.token), 409, 'PROGRAM_FULL');
    expect((await w.api.get(`/events/${ev.id}/programs/${p.id}`)).json.freeSpots).toBe(0);
  });

  test('AT-F7.3-06 [AK4] Časový překryv → 409 PROGRAM_TIME_CONFLICT s uvedením kolize', async ({ w }) => {
    const ev = await w.createEvent();
    const a = await w.createProgram(ev, { from: 9, to: 11, name: 'Ranní hra' });
    const b = await w.createProgram(ev, { from: 10, to: 12 });
    const u = await w.registered(ev);
    expectStatus(await w.signup(ev, a.id, u.user.token), 201);
    const r = await w.signup(ev, b.id, u.user.token);
    expectProblem(r, 409, 'PROGRAM_TIME_CONFLICT');
    const identified = r.json?.conflictingProgramId === a.id || String(r.json?.detail ?? '').includes('Ranní hra');
    expect(identified, 'odpověď musí uvést kolidující program').toBe(true);
  });

  test('AT-F7.3-07 [AK4] Navazující programy (konec = začátek) se nepřekrývají', async ({ w }) => {
    const ev = await w.createEvent();
    const a = await w.createProgram(ev, { from: 9, to: 11 });
    const b = await w.createProgram(ev, { from: 11, to: 12 });
    const u = await w.registered(ev);
    expectStatus(await w.signup(ev, a.id, u.user.token), 201);
    expectStatus(await w.signup(ev, b.id, u.user.token), 201);
  });

  test('AT-F7.3-08 [AK5] Dvojí přihlášení na stejný program → 409 ALREADY_SIGNED_UP', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev);
    const u = await w.registered(ev);
    expectStatus(await w.signup(ev, p.id, u.user.token), 201);
    expectProblem(await w.signup(ev, p.id, u.user.token), 409, 'ALREADY_SIGNED_UP');
    expect((await w.api.get(`/events/${ev.id}/programs/${p.id}`)).json.signedUpCount).toBe(1);
  });

  test('AT-F7.3-09 [AK6] Odhlášení z programu uvolní místo pro dalšího', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev, { capacity: 1 });
    const a = await w.registered(ev);
    const b = await w.registered(ev);
    expectStatus(await w.signup(ev, p.id, a.user.token), 201);
    expectProblem(await w.signup(ev, p.id, b.user.token), 409, 'PROGRAM_FULL');
    expectStatus(await w.api.delete(`/events/${ev.id}/programs/${p.id}/signups/me`, { token: a.user.token }), 204);
    expect((await w.api.get(`/events/${ev.id}/programs/${p.id}`)).json.freeSpots).toBe(1);
    expectStatus(await w.signup(ev, p.id, b.user.token), 201);
  });

  test('AT-F7.3-10 [AK6] Po uzavření okna výběru se nelze odhlásit', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev);
    const u = await w.registered(ev);
    expectStatus(await w.signup(ev, p.id, u.user.token), 201);
    expectStatus(
      await w.api.patch(`/events/${ev.id}`, { token: ev.organizer.token, body: { programSelectionOpensAt: isoAt(-5), programSelectionClosesAt: isoAt(-1) } }),
      200,
    );
    expectProblem(await w.api.delete(`/events/${ev.id}/programs/${p.id}/signups/me`, { token: u.user.token }), 409, 'PROGRAM_SELECTION_CLOSED');
    expect((await w.api.get(`/events/${ev.id}/programs/${p.id}`)).json.signedUpCount).toBe(1);
  });

  test('AT-F7.3-11 [AK6] Odhlášení z programu, na kterém nejsem → 404', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev);
    const u = await w.registered(ev);
    expectProblem(await w.api.delete(`/events/${ev.id}/programs/${p.id}/signups/me`, { token: u.user.token }), 404, 'NOT_FOUND');
  });

  // ---------- US-F7.4 ----------
  test('AT-F7.4-01 [AK1,2,3] 300 souběžných přihlášek na kapacitu 20 → přesně 20, zbytek PROGRAM_FULL, žádné 5xx', async ({ w }) => {
    test.setTimeout(240_000);
    const ev = await w.createEvent();
    const p = await w.createProgram(ev, { capacity: 20 });
    const tokens = (await w.registeredBulk(ev, 300)).map((x) => x.user.token);
    expect(tokens).toHaveLength(300);
    const started = Date.now();
    const rs = await Promise.all(tokens.map((t) => w.signup(ev, p.id, t)));
    const elapsed = Date.now() - started;
    const st = rs.map((r) => r.status);
    const count = (s: number) => st.filter((x) => x === s).length;
    expect(st.filter((s) => s >= 500), `5xx odpovědi: ${st.filter((s) => s >= 500).length}`).toHaveLength(0);
    expect(count(201), 'úspěšných přihlášek').toBe(20);
    expect(count(409), 'odmítnutých přihlášek').toBe(280);
    for (const r of rs.filter((r) => r.status === 409)) expect(r.json?.code).toBe('PROGRAM_FULL');
    expect(elapsed, 'všech 300 požadavků vyřízeno do 60 s').toBeLessThan(60_000);
    const g = await w.api.get(`/events/${ev.id}/programs/${p.id}`);
    expect(g.json.signedUpCount).toBe(20);
    expect(g.json.freeSpots).toBe(0);
    const su = await w.api.get(`/events/${ev.id}/programs/${p.id}/signups`, { token: ev.organizer.token });
    expectStatus(su, 200);
    expect(su.json.total).toBe(20);
    expect(new Set(su.json.items.map((i: any) => i.registrationId)).size).toBe(20);
  });

  test('AT-F7.4-02 [AK1] 10 souběžných přihlášek téže osoby → přihlášena právě jednou', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev, { capacity: 10 });
    const u = await w.registered(ev);
    const rs = await Promise.all(Array.from({ length: 10 }, () => w.signup(ev, p.id, u.user.token)));
    const st = rs.map((r) => r.status);
    expect(st.filter((s) => s === 201), `statusy ${st}`).toHaveLength(1);
    expect(st.filter((s) => s >= 500)).toHaveLength(0);
    expect((await w.api.get(`/events/${ev.id}/programs/${p.id}`)).json.signedUpCount).toBe(1);
  });

  // ---------- US-F7.5 ----------
  test('AT-F7.5-01 [AK1] Můj harmonogram: jen moje programy, chronologicky, s názvem, časem a místem', async ({ w }) => {
    const ev = await w.createEvent();
    const late = await w.createProgram(ev, { day: 3, from: 14, to: 15, name: 'Odpolední', location: 'Les' });
    const early = await w.createProgram(ev, { day: 2, from: 8, to: 9, name: 'Ranní', location: 'Louka' });
    const mid = await w.createProgram(ev, { day: 2, from: 13, to: 14, name: 'Polední' });
    await w.createProgram(ev, { day: 2, from: 16, to: 17, name: 'Cizí' });
    const u = await w.registered(ev);
    for (const p of [late, early, mid]) expectStatus(await w.signup(ev, p.id, u.user.token), 201);
    const r = await w.api.get(`/events/${ev.id}/registrations/me/schedule`, { token: u.user.token });
    expectStatus(r, 200);
    expect(r.json.items.map((i: any) => i.programId)).toEqual([early.id, mid.id, late.id]);
    expect(r.json.items[0]).toMatchObject({ name: 'Ranní', location: 'Louka' });
    expect(r.json.items[0].startsAt).toBeTruthy();
    expect(r.json.items[0].endsAt).toBeTruthy();
  });

  test('AT-F7.5-02 [AK1,2] Položky harmonogramu vedou na detail programu; odhlášený program zmizí', async ({ w }) => {
    const ev = await w.createEvent();
    const a = await w.createProgram(ev, { from: 9, to: 10 });
    const b = await w.createProgram(ev, { from: 11, to: 12 });
    const u = await w.registered(ev);
    expectStatus(await w.signup(ev, a.id, u.user.token), 201);
    expectStatus(await w.signup(ev, b.id, u.user.token), 201);
    const r = await w.api.get(`/events/${ev.id}/registrations/me/schedule`, { token: u.user.token });
    for (const it of r.json.items) expectStatus(await w.api.get(`/events/${ev.id}/programs/${it.programId}`), 200);
    expectStatus(await w.api.delete(`/events/${ev.id}/programs/${a.id}/signups/me`, { token: u.user.token }), 204);
    const r2 = await w.api.get(`/events/${ev.id}/registrations/me/schedule`, { token: u.user.token });
    expect(r2.json.items.map((i: any) => i.programId)).toEqual([b.id]);
  });

  // ---------- US-F7.6 ----------
  test('AT-F7.6-01 [AK1] Přehled obsazenosti: kapacita, přihlášení, volná místa, zaplněnost', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const p = await w.createProgram(ev, { capacity: 4, name: 'Obsazenost', location: 'Tábořiště' });
    expectStatus(await w.signup(ev, p.id, (await w.registered(ev)).user.token), 201);
    const r = await w.api.get(`/events/${ev.id}/programs/occupancy`, { token: team.user.token });
    expectStatus(r, 200);
    const it = r.json.items.find((i: any) => i.programId === p.id);
    expect(it).toMatchObject({ name: 'Obsazenost', location: 'Tábořiště', capacity: 4, signedUpCount: 1, freeSpots: 3 });
    expect(it.fillRate).toBeCloseTo(0.25, 2);
    expect(it.startsAt).toBeTruthy();
  });

  test('AT-F7.6-02 [AK2] Obsazenost lze řadit podle zaplněnosti i času', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const empty = await w.createProgram(ev, { day: 2, from: 8, to: 9, capacity: 4 });
    const half = await w.createProgram(ev, { day: 2, from: 10, to: 11, capacity: 4 });
    const full = await w.createProgram(ev, { day: 2, from: 12, to: 13, capacity: 2 });
    const users = [];
    for (let i = 0; i < 2; i++) users.push(await w.registered(ev));
    for (const u of users) {
      expectStatus(await w.signup(ev, half.id, u.user.token), 201);
      expectStatus(await w.signup(ev, full.id, u.user.token), 201);
    }
    const byFill = await w.api.get(`/events/${ev.id}/programs/occupancy`, { token: team.user.token, query: { sort: '-fillRate' } });
    expectStatus(byFill, 200);
    expect(byFill.json.items.map((i: any) => i.programId)).toEqual([full.id, half.id, empty.id]);
    const byTime = await w.api.get(`/events/${ev.id}/programs/occupancy`, { token: team.user.token, query: { sort: 'startsAt' } });
    expect(byTime.json.items.map((i: any) => i.programId)).toEqual([empty.id, half.id, full.id]);
  });

  test('AT-F7.6-03 [AK3] Člen týmu programu nevidí jména přihlášených, jen počty', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const p = await w.createProgram(ev);
    const u = await w.registered(ev);
    expectStatus(await w.signup(ev, p.id, u.user.token), 201);
    const secrets = [u.reg.data.basic.firstName, u.reg.data.basic.lastName, u.reg.data.contact.email, u.reg.code];
    expectNoLeak(await w.api.get(`/events/${ev.id}/programs/occupancy`, { token: team.user.token }), ...secrets);
    expectDenied(await w.api.get(`/events/${ev.id}/programs/${p.id}/signups`, { token: team.user.token }), ...secrets);
  });

  test('AT-F7.6-04 [AK4] Pořadatel vidí seznam přihlášených (jméno, příjmení, kód)', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev);
    const u = await w.registered(ev);
    expectStatus(await w.signup(ev, p.id, u.user.token), 201);
    const r = await w.api.get(`/events/${ev.id}/programs/${p.id}/signups`, { token: ev.organizer.token });
    expectStatus(r, 200);
    expect(r.json.total).toBe(1);
    expect(r.json.items[0]).toMatchObject({
      registrationId: u.reg.id,
      code: u.reg.code,
      firstName: u.reg.data.basic.firstName,
      lastName: u.reg.data.basic.lastName,
    });
  });

  test('AT-F7.6-05 [AK1,3] Přehled obsazenosti nevidí účastník, zdravotník ani nepřihlášený', async ({ w }) => {
    const ev = await w.createEvent();
    const medic = await w.teamMember(ev, 'medic');
    const part = await w.registered(ev);
    for (const token of [medic.user.token, part.user.token]) {
      expectProblem(await w.api.get(`/events/${ev.id}/programs/occupancy`, { token }), 403, 'FORBIDDEN');
    }
    expect((await w.api.get(`/events/${ev.id}/programs/occupancy`)).status, 'bez přihlášení').toBe(401);
  });
});
