import { test, expect, expectStatus, expectDenied, uid, World } from '../helpers/world';

/** Provede všechny auditované operace a vrátí jejich aktéry. */
async function everything(w: World) {
  const ev = await w.createEvent();
  const secretA = `ZDRAVI-${uid()}`;
  const secretB = `ZDRAVI2-${uid()}`;
  const { leader, group } = await w.groupWithLeader(ev);
  const p = await w.createProgram(ev);
  const m = await w.registered(ev, { data: { health: { conditions: null, allergies: secretA, medications: null } } });
  expectStatus(await w.api.patch(`/events/${ev.id}/registrations/me`, { token: m.user.token, body: { data: { health: { allergies: secretB } } } }), 200);
  expectStatus(await w.api.put(`/events/${ev.id}/registrations/${m.reg.id}/roles`, { token: ev.organizer.token, body: { roles: ['participant', 'medic'] } }), 200);
  expectStatus(await w.api.post(`/events/${ev.id}/groups/join`, { token: m.user.token, body: { code: group.joinCode } }), 200);
  expectStatus(await w.api.delete(`/events/${ev.id}/groups/${group.id}/members/${m.reg.id}`, { token: leader.user.token }), 204);
  expectStatus(await w.signup(ev, p.id, m.user.token), 201);
  expectStatus(await w.api.delete(`/events/${ev.id}/programs/${p.id}/signups/me`, { token: m.user.token }), 204);
  expectStatus(await w.api.post(`/events/${ev.id}/exports`, { token: ev.organizer.token, body: { columns: ['code', 'allergies'] } }), 200);
  return { ev, leader, group, p, m, secretA, secretB };
}

test.describe('F9 – Historie operací', () => {
  test('AT-F9.1-01 [AK1] Zaznamenají se všechny požadované typy operací', async ({ w }) => {
    const s = await everything(w);
    const log = await w.auditLog(s.ev);
    expectStatus(log, 200);
    const actions = new Set(log.json.items.map((e: any) => e.action));
    for (const a of [
      'registration.created',
      'registration.updated',
      'registration.roles_changed',
      'group.member_joined',
      'group.member_removed',
      'program.signed_up',
      'program.signed_out',
      'export.created',
    ]) expect(actions.has(a), `chybí záznam ${a}`).toBe(true);
  });

  test('AT-F9.1-02 [AK2] Záznam obsahuje čas, aktéra, dotčený objekt a typ operace', async ({ w }) => {
    const s = await everything(w);
    const log = await w.auditLog(s.ev, { targetRegistrationId: s.m.reg.id });
    expectStatus(log, 200);
    expect(log.json.items.length).toBeGreaterThan(0);
    for (const e of log.json.items) {
      expect(Number.isNaN(Date.parse(e.at)), `čas ${e.at}`).toBe(false);
      expect(e.actorUserId).toBeTruthy();
      expect(e.targetId).toBeTruthy();
      expect(e.action).toBeTruthy();
    }
    const created = log.json.items.find((e: any) => e.action === 'registration.created');
    expect(created.actorUserId).toBe(s.m.user.userId);
    const removed = log.json.items.find((e: any) => e.action === 'group.member_removed');
    expect(removed.actorUserId).toBe(s.leader.user.userId);
  });

  test('AT-F9.1-03 [AK2] U změny údajů je uvedeno pole, u exportu sloupce', async ({ w }) => {
    const s = await everything(w);
    const log = await w.auditLog(s.ev);
    const upd = log.json.items.find((e: any) => e.action === 'registration.updated' && e.targetRegistrationId === s.m.reg.id);
    expect(upd, 'záznam registration.updated').toBeTruthy();
    expect(JSON.stringify(upd.details?.changedFields ?? [])).toContain('allergies');
    const exp = log.json.items.find((e: any) => e.action === 'export.created');
    expect([...(exp.details?.columns ?? [])].sort()).toEqual(['allergies', 'code']);
  });

  test('AT-F9.1-04 [AK3] Historie neobsahuje hodnoty zdravotních údajů', async ({ w }) => {
    const s = await everything(w);
    const log = await w.auditLog(s.ev);
    expectStatus(log, 200);
    expect(log.text).not.toContain(s.secretA);
    expect(log.text).not.toContain(s.secretB);
  });

  test('AT-F9.1-05 [AK4] Záznamy nelze přes aplikaci upravit ani smazat', async ({ w }) => {
    const s = await everything(w);
    const before = await w.auditLog(s.ev);
    const id = before.json.items[0].id;
    const t = { token: w.adminToken };
    for (const [m, path] of [
      ['DELETE', `/events/${s.ev.id}/audit-log`],
      ['PUT', `/events/${s.ev.id}/audit-log`],
      ['PATCH', `/events/${s.ev.id}/audit-log`],
      ['DELETE', `/events/${s.ev.id}/audit-log/${id}`],
      ['PUT', `/events/${s.ev.id}/audit-log/${id}`],
      ['PATCH', `/events/${s.ev.id}/audit-log/${id}`],
    ]) {
      const r = await w.api.call(m, path, { ...t, body: m === 'DELETE' ? undefined : { action: 'export.created' } });
      expect([403, 404, 405], `${m} ${path} → ${r.status}`).toContain(r.status);
    }
    const after = await w.auditLog(s.ev);
    expect(after.json.total).toBe(before.json.total);
    expect(after.json.items.find((e: any) => e.id === id)).toEqual(before.json.items[0]);
  });

  test('AT-F9.2-01 [AK1] Historii vidí jen pořadatel a administrátor', async ({ w }) => {
    const ev = await w.createEvent();
    const medic = await w.teamMember(ev, 'medic');
    const team = await w.teamMember(ev, 'program_team');
    const { leader } = await w.groupWithLeader(ev);
    const part = await w.registered(ev);
    for (const token of [medic.user.token, team.user.token, leader.user.token, part.user.token]) {
      expectDenied(await w.auditLog(ev, {}, token));
    }
    expectStatus(await w.auditLog(ev, {}, ev.organizer.token), 200);
    expectStatus(await w.auditLog(ev, {}, w.adminToken), 200);
    expect((await w.api.get(`/events/${ev.id}/audit-log`)).status, 'bez přihlášení').toBe(401);
  });

  test('AT-F9.2-02 [AK2] Filtry: typ operace, aktér, dotčený účastník', async ({ w }) => {
    const s = await everything(w);
    const byAction = await w.auditLog(s.ev, { action: 'group.member_joined' });
    expectStatus(byAction, 200);
    expect(byAction.json.items.length).toBeGreaterThan(0);
    expect(byAction.json.items.every((e: any) => e.action === 'group.member_joined')).toBe(true);
    const byActor = await w.auditLog(s.ev, { actorUserId: s.leader.user.userId });
    expect(byActor.json.items.length).toBeGreaterThan(0);
    expect(byActor.json.items.every((e: any) => e.actorUserId === s.leader.user.userId)).toBe(true);
    const byTarget = await w.auditLog(s.ev, { targetRegistrationId: s.m.reg.id });
    expect(byTarget.json.items.length).toBeGreaterThanOrEqual(6);
    expect(byTarget.json.items.every((e: any) => e.targetRegistrationId === s.m.reg.id)).toBe(true);
  });

  test('AT-F9.2-03 [AK3] Záznamy jsou řazené od nejnovějšího', async ({ w }) => {
    const s = await everything(w);
    const log = await w.auditLog(s.ev);
    const times = log.json.items.map((e: any) => Date.parse(e.at));
    for (let i = 1; i < times.length; i++) expect(times[i], `pořadí záznamu ${i}`).toBeLessThanOrEqual(times[i - 1]);
    const tgt = log.json.items.filter((e: any) => e.targetRegistrationId === s.m.reg.id).map((e: any) => e.action);
    expect(tgt.indexOf('program.signed_out')).toBeLessThan(tgt.indexOf('registration.created'));
  });
});
