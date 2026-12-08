import { test, expect, expectProblem, expectStatus, expectDenied, expectNoLeak, World } from '../helpers/world';

/** Scénář: akce s pořadatelem, zdravotníkem, členem týmu programu, dvěma skupinami a nezletilým s citlivými údaji. */
async function scenario(w: World) {
  const ev = await w.createEvent();
  const tag = Date.now().toString(36);
  const secret = { health: `ALERGIE-${tag}`, diet: `DIETA-${tag}`, phone: '+420 699 123 987' };
  const medic = await w.teamMember(ev, 'medic');
  const team = await w.teamMember(ev, 'program_team');
  const g1 = await w.groupWithLeader(ev);
  const g2 = await w.groupWithLeader(ev);
  const kid = await w.registered(ev, {
    age: 13,
    groupCode: g1.group.joinCode,
    data: {
      contact: { email: `dite-${tag}@example.cz`, phone: secret.phone },
      health: { conditions: null, allergies: secret.health, medications: null },
      diet: { restrictions: ['other'], note: secret.diet },
    },
  });
  const other = await w.registered(ev, { age: 30 });
  return { ev, secret, medic, team, g1, g2, kid, other };
}

const detail = (w: World, ev: any, regId: string, token: string, categories?: string[]) =>
  w.api.get(`/events/${ev.id}/registrations/${regId}`, { token, query: categories ? { categories } : undefined });

test.describe('F6 – Role a oprávnění', () => {
  test('AT-F6.1-01 [matice] Účastník vidí u sebe všechny 4 kategorie', async ({ w }) => {
    const s = await scenario(w);
    const me = await w.api.get(`/events/${s.ev.id}/registrations/me`, { token: s.kid.user.token });
    expectStatus(me, 200);
    expect([...me.json.visibleCategories].sort()).toEqual(['basic', 'contact', 'diet', 'health']);
    expect(me.json.data.health.allergies).toBe(s.secret.health);
    expect(me.json.data.diet.note).toBe(s.secret.diet);
  });

  test('AT-F6.1-02 [matice] Účastník nevidí cizí registraci ani přehled', async ({ w }) => {
    const s = await scenario(w);
    expectDenied(await detail(w, s.ev, s.kid.reg.id, s.other.user.token), s.secret.health, s.secret.diet, s.secret.phone);
    expectDenied(await w.api.get(`/events/${s.ev.id}/registrations`, { token: s.other.user.token }), s.secret.health);
  });

  test('AT-F6.1-03 [matice] Vedoucí vidí u člena své skupiny všechny 4 kategorie', async ({ w }) => {
    const s = await scenario(w);
    const r = await detail(w, s.ev, s.kid.reg.id, s.g1.leader.user.token);
    expectStatus(r, 200);
    expect(r.json.data.basic.firstName).toBe(s.kid.reg.data.basic.firstName);
    expect(r.json.data.contact.phone).toBe(s.secret.phone);
    expect(r.json.data.health.allergies).toBe(s.secret.health);
    expect(r.json.data.diet.note).toBe(s.secret.diet);
  });

  test('AT-F6.1-04 [matice] Vedoucí cizí skupiny údaje člena nevidí', async ({ w }) => {
    const s = await scenario(w);
    expectDenied(await detail(w, s.ev, s.kid.reg.id, s.g2.leader.user.token), s.secret.health, s.secret.diet, s.secret.phone);
  });

  test('AT-F6.1-05 [matice] Člen týmu programu nevidí údaje jiných osob', async ({ w }) => {
    const s = await scenario(w);
    expectDenied(await detail(w, s.ev, s.kid.reg.id, s.team.user.token), s.secret.health, s.secret.diet, s.secret.phone);
    expectDenied(await detail(w, s.ev, s.kid.reg.id, s.team.user.token, ['health']), s.secret.health);
    expectDenied(await w.api.get(`/events/${s.ev.id}/registrations`, { token: s.team.user.token }), s.secret.health);
  });

  test('AT-F6.1-06 [matice] Zdravotník vidí základní, kontaktní a zdravotní údaje, ne stravovací', async ({ w }) => {
    const s = await scenario(w);
    const r = await detail(w, s.ev, s.kid.reg.id, s.medic.user.token);
    expectStatus(r, 200);
    expect(r.json.data.health.allergies).toBe(s.secret.health);
    expect(r.json.data.contact.phone).toBe(s.secret.phone);
    expect(r.json.data.diet, 'kategorie diet musí v odpovědi chybět').toBeUndefined();
    expect(r.json.visibleCategories).not.toContain('diet');
    expectNoLeak(r, s.secret.diet);
  });

  test('AT-F6.1-07 [AK2] Zdravotník – explicitní žádost o stravovací údaje → 403, údaje nevrácené', async ({ w }) => {
    const s = await scenario(w);
    const r = await detail(w, s.ev, s.kid.reg.id, s.medic.user.token, ['diet']);
    expectProblem(r, 403, 'FORBIDDEN');
    expectNoLeak(r, s.secret.diet, s.secret.health);
  });

  test('AT-F6.1-08 [AK2] Zdravotník – žádost o povolenou kategorii vrátí jen ji', async ({ w }) => {
    const s = await scenario(w);
    const r = await detail(w, s.ev, s.kid.reg.id, s.medic.user.token, ['health']);
    expectStatus(r, 200);
    expect(r.json.data.health.allergies).toBe(s.secret.health);
    expect(r.json.data.diet).toBeUndefined();
    expect(r.json.data.contact).toBeUndefined();
  });

  test('AT-F6.1-09 [AK1] Zdravotník v přehledu registrací nedostane stravovací údaje', async ({ w }) => {
    const s = await scenario(w);
    const r = await w.api.get(`/events/${s.ev.id}/registrations`, { token: s.medic.user.token, query: { pageSize: 200 } });
    expectStatus(r, 200);
    const kid = r.json.items.find((i: any) => i.id === s.kid.reg.id);
    expect(kid, 'nezletilý musí být v přehledu').toBeTruthy();
    expect(kid.data.diet).toBeUndefined();
    expectNoLeak(r, s.secret.diet);
  });

  test('AT-F6.1-10 [matice] Pořadatel a administrátor vidí všechny 4 kategorie', async ({ w }) => {
    const s = await scenario(w);
    for (const token of [s.ev.organizer.token, w.adminToken]) {
      const r = await detail(w, s.ev, s.kid.reg.id, token);
      expectStatus(r, 200);
      expect(r.json.data.health.allergies).toBe(s.secret.health);
      expect(r.json.data.diet.note).toBe(s.secret.diet);
      expect(r.json.data.contact.phone).toBe(s.secret.phone);
    }
  });

  test('AT-F6.1-11 [AK3] Pořadatel jiné akce nevidí žádná data této akce', async ({ w }) => {
    const s = await scenario(w);
    const evB = await w.createEvent();
    const t = evB.organizer.token;
    expectDenied(await detail(w, s.ev, s.kid.reg.id, t), s.secret.health, s.secret.diet);
    expectDenied(await w.api.get(`/events/${s.ev.id}/registrations`, { token: t }), s.secret.health);
    expectDenied(await w.api.get(`/events/${s.ev.id}/groups/${s.g1.group.id}`, { token: t }), s.secret.health);
    expectDenied(await w.api.get(`/events/${s.ev.id}/audit-log`, { token: t }));
    expectDenied(await w.api.post(`/events/${s.ev.id}/exports`, { token: t, body: { columns: ['allergies'] } }), s.secret.health);
    // registrace z akce A nesmí jít načíst přes cestu akce B
    expectDenied(await detail(w, evB, s.kid.reg.id, t), s.secret.health);
  });

  test('AT-F6.1-12 [AK1] Bez přihlášení → 401 a žádná data', async ({ w }) => {
    const s = await scenario(w);
    const r = await w.api.get(`/events/${s.ev.id}/registrations/${s.kid.reg.id}`);
    expect(r.status).toBe(401);
    expectNoLeak(r, s.secret.health);
  });

  test('AT-F6.2-01 [AK1] Pořadatel přidělí a odebere roli zdravotník (projeví se v oprávnění)', async ({ w }) => {
    const ev = await w.createEvent();
    const { user, reg } = await w.registered(ev);
    expectDenied(await w.api.get(`/events/${ev.id}/registrations`, { token: user.token }));
    const add = await w.api.put(`/events/${ev.id}/registrations/${reg.id}/roles`, { token: ev.organizer.token, body: { roles: ['participant', 'medic'] } });
    expectStatus(add, 200);
    expect(add.json.roles).toEqual(expect.arrayContaining(['participant', 'medic']));
    expectStatus(await w.api.get(`/events/${ev.id}/registrations`, { token: user.token }), 200);
    const rm = await w.api.put(`/events/${ev.id}/registrations/${reg.id}/roles`, { token: ev.organizer.token, body: { roles: ['participant'] } });
    expectStatus(rm, 200);
    expectDenied(await w.api.get(`/events/${ev.id}/registrations`, { token: user.token }));
  });

  test('AT-F6.2-02 [AK1] Pořadatel přidělí roli člen týmu programu a pořadatel', async ({ w }) => {
    const ev = await w.createEvent();
    const team = await w.teamMember(ev, 'program_team');
    const p = await w.api.post(`/events/${ev.id}/programs`, {
      token: team.user.token,
      body: { name: 'Od týmu', startsAt: `${ev.startDate}T09:00:00Z`, endsAt: `${ev.startDate}T10:00:00Z`, location: 'Hřiště', capacity: 5 },
    });
    expectStatus(p, 201);
    const org2 = await w.teamMember(ev, 'organizer');
    expectStatus(await w.api.get(`/events/${ev.id}/registrations`, { token: org2.user.token }), 200);
    expectStatus(await w.auditLog(ev, {}, org2.user.token), 200);
  });

  test('AT-F6.2-03 [AK2] Změna základní role platí s pravidly F5', async ({ w }) => {
    const ev = await w.createEvent();
    const adult = await w.registered(ev, { age: 25 });
    const ok = await w.api.put(`/events/${ev.id}/registrations/${adult.reg.id}/roles`, { token: ev.organizer.token, body: { roles: ['group_leader'] } });
    expectStatus(ok, 200);
    expect(ok.json.roles).toContain('group_leader');
    const { leader, group } = await w.groupWithLeader(ev);
    await w.registered(ev, { age: 12, groupCode: group.joinCode });
    const r = await w.api.put(`/events/${ev.id}/registrations/${leader.reg.id}/roles`, { token: ev.organizer.token, body: { roles: ['participant'] } });
    expectProblem(r, 409, 'LEADER_HAS_MEMBERS');
  });

  test('AT-F6.2-04 [AK1] Role nemůže měnit nikdo jiný než pořadatel (a admin)', async ({ w }) => {
    const ev = await w.createEvent();
    const medic = await w.teamMember(ev, 'medic');
    const team = await w.teamMember(ev, 'program_team');
    const { leader } = await w.groupWithLeader(ev);
    const target = await w.registered(ev);
    for (const token of [target.user.token, medic.user.token, team.user.token, leader.user.token]) {
      const r = await w.api.put(`/events/${ev.id}/registrations/${target.reg.id}/roles`, { token, body: { roles: ['participant', 'organizer'] } });
      expectProblem(r, 403, 'FORBIDDEN');
    }
    expectStatus(
      await w.api.put(`/events/${ev.id}/registrations/${target.reg.id}/roles`, { token: w.adminToken, body: { roles: ['participant', 'medic'] } }),
      200,
    );
  });

  test('AT-F6.2-05 [AK1] Prázdný seznam nebo neznámá role → 422', async ({ w }) => {
    const ev = await w.createEvent();
    const t = await w.registered(ev);
    for (const roles of [[], ['participant', 'neexistuje']]) {
      const r = await w.api.put(`/events/${ev.id}/registrations/${t.reg.id}/roles`, { token: ev.organizer.token, body: { roles } });
      expectProblem(r, 422, 'VALIDATION_ERROR');
    }
  });

  test('AT-F6.2-06 [AK3] Hlavního pořadatele určuje administrátor, pořadatel ne', async ({ w }) => {
    const ev = await w.createEvent();
    const newOrg = await w.newUser();
    const deny = await w.api.patch(`/events/${ev.id}`, { token: ev.organizer.token, body: { organizerUserIds: [newOrg.userId] } });
    expectProblem(deny, 403, 'FORBIDDEN');
    const ok = await w.api.patch(`/events/${ev.id}`, { token: w.adminToken, body: { organizerUserIds: [ev.organizer.userId, newOrg.userId] } });
    expectStatus(ok, 200);
    expectStatus(await w.api.get(`/events/${ev.id}/registrations`, { token: newOrg.token }), 200);
  });

  test('AT-F6.2-07 [AK4] Změna role se zapíše do historie (před/po)', async ({ w }) => {
    const ev = await w.createEvent();
    const t = await w.registered(ev);
    expectStatus(
      await w.api.put(`/events/${ev.id}/registrations/${t.reg.id}/roles`, { token: ev.organizer.token, body: { roles: ['participant', 'medic'] } }),
      200,
    );
    const log = await w.auditLog(ev, { targetRegistrationId: t.reg.id });
    expectStatus(log, 200);
    const e = log.json.items.find((x: any) => x.action === 'registration.roles_changed');
    expect(e, 'záznam registration.roles_changed').toBeTruthy();
    expect(e.actorUserId).toBe(ev.organizer.userId);
    expect(e.details?.after ?? []).toContain('medic');
    expect(e.details?.before ?? []).not.toContain('medic');
  });
});
