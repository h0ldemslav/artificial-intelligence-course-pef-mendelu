import { test, expect, expectProblem, expectStatus, expectDenied } from '../helpers/world';

const JOIN_RE = /^[A-HJKMNP-Z2-9]{6}$/;

test.describe('F4 – Skupiny a vedoucí', () => {
  test('AT-F4.1-01 [AK1,3,4] Vedoucí založí skupinu: kód skupiny, zakladatel je vedoucí', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev, 'Oddíl Lišky');
    expect(group.name).toBe('Oddíl Lišky');
    expect(group.joinCode).toMatch(JOIN_RE);
    expect(group.leaderRegistrationId).toBe(leader.reg.id);
    expect(group.memberCount).toBe(1);
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: leader.user.token });
    expect(me.json.groupId).toBe(group.id);
  });

  test('AT-F4.1-02 [AK1] Účastník (ne vedoucí) skupinu založit nesmí → 403', async ({ w }) => {
    const ev = await w.createEvent();
    const { user } = await w.registered(ev);
    expectProblem(await w.api.post(`/events/${ev.id}/groups`, { token: user.token, body: { name: 'Nesmí' } }), 403, 'FORBIDDEN');
  });

  test('AT-F4.1-03 [AK1] Neregistrovaný uživatel skupinu založit nesmí', async ({ w }) => {
    const ev = await w.createEvent();
    const user = await w.newUser();
    expectDenied(await w.api.post(`/events/${ev.id}/groups`, { token: user.token, body: { name: 'Nesmí' } }));
  });

  test('AT-F4.1-04 [AK2] Skupina je vázaná na akci – kód z jiné akce neplatí', async ({ w }) => {
    const evA = await w.createEvent();
    const evB = await w.createEvent();
    const { group } = await w.groupWithLeader(evA);
    const { user } = await w.registered(evB);
    expectProblem(
      await w.api.post(`/events/${evB.id}/groups/join`, { token: user.token, body: { code: group.joinCode } }),
      409,
      'GROUP_CODE_INVALID',
    );
  });

  test('AT-F4.1-05 [AK3] Kódy skupin v akci jsou unikátní a nesouvisí s kódem osoby', async ({ w }) => {
    const ev = await w.createEvent();
    const codes: string[] = [];
    for (let i = 0; i < 8; i++) {
      const { leader, group } = await w.groupWithLeader(ev);
      expect(group.joinCode).toMatch(JOIN_RE);
      expect(leader.reg.code.includes(group.joinCode)).toBe(false);
      codes.push(group.joinCode);
    }
    expect(new Set(codes).size).toBe(codes.length);
  });

  test('AT-F4.1-06 [AK5] Vedoucí vidí kód skupiny v detailu skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    const d = await w.api.get(`/events/${ev.id}/groups/${group.id}`, { token: leader.user.token });
    expectStatus(d, 200);
    expect(d.json.joinCode).toBe(group.joinCode);
  });

  test('AT-F4.1-07 [AK4] Vedoucí, který už skupinu má, nezaloží druhou (člen nejvýše jedné skupiny)', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader } = await w.groupWithLeader(ev);
    expectProblem(await w.api.post(`/events/${ev.id}/groups`, { token: leader.user.token, body: { name: 'Druhá' } }), 409, ['ALREADY_HAS_GROUP', 'ALREADY_IN_GROUP']);
  });

  test('AT-F4.1-08 [AK3] Skupina bez názvu → 422', async ({ w }) => {
    const ev = await w.createEvent();
    const l2 = await w.registered(ev, { role: 'group_leader' });
    expectProblem(await w.api.post(`/events/${ev.id}/groups`, { token: l2.user.token, body: { name: '' } }), 422, 'VALIDATION_ERROR');
  });

  test('AT-F4.2-01 [AK1,2] Kód skupiny zadaný při registraci přiřadí do skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const { group } = await w.groupWithLeader(ev);
    const { reg } = await w.registered(ev, { groupCode: group.joinCode });
    expect(reg.groupId).toBe(group.id);
  });

  test('AT-F4.2-02 [AK1,2] Připojení kódem i dodatečně (bez ohledu na velikost písmen a mezery)', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    const { user } = await w.registered(ev);
    const r = await w.api.post(`/events/${ev.id}/groups/join`, { token: user.token, body: { code: ` ${group.joinCode.toLowerCase()} ` } });
    expectStatus(r, 200);
    expect(r.json.groupId).toBe(group.id);
    const d = await w.api.get(`/events/${ev.id}/groups/${group.id}`, { token: leader.user.token });
    expect(d.json.memberCount).toBe(2);
  });

  test('AT-F4.2-03 [AK3] Neplatný kód → 409 GROUP_CODE_INVALID, účastník bez skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const { user } = await w.registered(ev);
    expectProblem(await w.api.post(`/events/${ev.id}/groups/join`, { token: user.token, body: { code: 'ZZZZZZ' } }), 409, 'GROUP_CODE_INVALID');
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expect(me.json.groupId).toBeNull();
  });

  test('AT-F4.2-04 [AK4] Člen skupiny se nepřipojí do druhé → 409 ALREADY_IN_GROUP', async ({ w }) => {
    const ev = await w.createEvent();
    const g1 = await w.groupWithLeader(ev);
    const g2 = await w.groupWithLeader(ev);
    const { user } = await w.registered(ev, { groupCode: g1.group.joinCode });
    expectProblem(await w.api.post(`/events/${ev.id}/groups/join`, { token: user.token, body: { code: g2.group.joinCode } }), 409, 'ALREADY_IN_GROUP');
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expect(me.json.groupId).toBe(g1.group.id);
  });

  test('AT-F4.2-05 [AK5] Plná skupina (max. 3 vč. vedoucího) → 409 GROUP_FULL', async ({ w }) => {
    const ev = await w.createEvent({ maxGroupSize: 3 });
    const { leader, group } = await w.groupWithLeader(ev);
    await w.registered(ev, { groupCode: group.joinCode });
    await w.registered(ev, { groupCode: group.joinCode });
    const late = await w.registered(ev);
    expectProblem(await w.api.post(`/events/${ev.id}/groups/join`, { token: late.user.token, body: { code: group.joinCode } }), 409, 'GROUP_FULL');
    const d = await w.api.get(`/events/${ev.id}/groups/${group.id}`, { token: leader.user.token });
    expect(d.json.memberCount).toBe(3);
  });

  test('AT-F4.2-06 [AK5] Souběžné připojování nepřekročí maximální velikost skupiny', async ({ w }) => {
    const ev = await w.createEvent({ maxGroupSize: 3 });
    const { leader, group } = await w.groupWithLeader(ev);
    const people = [];
    for (let i = 0; i < 6; i++) people.push(await w.registered(ev));
    const rs = await Promise.all(
      people.map((p) => w.api.post(`/events/${ev.id}/groups/join`, { token: p.user.token, body: { code: group.joinCode } })),
    );
    const st = rs.map((r) => r.status);
    expect(st.filter((s) => s === 200), `statusy ${st}`).toHaveLength(2);
    expect(st.filter((s) => s >= 500)).toHaveLength(0);
    const d = await w.api.get(`/events/${ev.id}/groups/${group.id}`, { token: leader.user.token });
    expect(d.json.memberCount).toBe(3);
  });

  test('AT-F4.2-07 [AK6] Dospělý s neplatným kódem může dokončit registraci bez skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const user = await w.newUser();
    const first = await w.register(ev, user, { age: 30, groupCode: 'ZZZZZZ' });
    let final = first;
    if (first.status !== 201) {
      expectProblem(first, 409, 'GROUP_CODE_INVALID');
      final = await w.register(ev, user, { age: 30 });
    }
    expectStatus(final, 201);
    expect(final.json.groupId).toBeNull();
    expect(final.json.status).toBe('completed');
  });

  test('AT-F4.2-08 [AK6] Dospělý bez kódu skupiny → registrace dokončená', async ({ w }) => {
    const ev = await w.createEvent();
    const { reg } = await w.registered(ev, { age: 19 });
    expect(reg.status).toBe('completed');
    expect(reg.groupId).toBeNull();
  });

  test('AT-F4.3-01 [AK1] Vedoucí vidí členy s identifikačním kódem a věkem k začátku akce', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    const kid = await w.registered(ev, { age: 14, groupCode: group.joinCode });
    const d = await w.api.get(`/events/${ev.id}/groups/${group.id}`, { token: leader.user.token });
    expectStatus(d, 200);
    const m = d.json.members.find((x: any) => x.registrationId === kid.reg.id);
    expect(m, 'člen musí být v seznamu').toBeTruthy();
    expect(m.code).toBe(kid.reg.code);
    expect(m.ageAtEventStart).toBe(14);
    expect(m.isMinor).toBe(true);
    expect(d.json.members.find((x: any) => x.registrationId === leader.reg.id)?.isLeader).toBe(true);
  });

  test('AT-F4.3-02 [AK2] Odebraný nezletilý člen → stav „awaiting_group“', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    const kid = await w.registered(ev, { age: 13, groupCode: group.joinCode });
    expect(kid.reg.status).toBe('completed');
    expectStatus(await w.api.delete(`/events/${ev.id}/groups/${group.id}/members/${kid.reg.id}`, { token: leader.user.token }), 204);
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: kid.user.token });
    expect(me.json.status).toBe('awaiting_group');
    expect(me.json.groupId).toBeNull();
    expect(me.json.blockingReasons).toContain('MINOR_REQUIRES_GROUP');
  });

  test('AT-F4.3-03 [AK3] Vedoucí nevidí cizí skupinu ani její členy', async ({ w }) => {
    const ev = await w.createEvent();
    const a = await w.groupWithLeader(ev);
    const b = await w.groupWithLeader(ev);
    const secret = `Tajemný${Date.now()}`;
    const member = await w.registered(ev, { groupCode: b.group.joinCode, data: { health: { conditions: null, allergies: secret, medications: null } } });
    expectDenied(await w.api.get(`/events/${ev.id}/groups/${b.group.id}`, { token: a.leader.user.token }), member.reg.data.basic.lastName);
    expectDenied(await w.api.get(`/events/${ev.id}/registrations/${member.reg.id}`, { token: a.leader.user.token }), secret);
    const list = await w.api.get(`/events/${ev.id}/groups`, { token: a.leader.user.token });
    if (list.status === 200) expect(list.json.items.map((g: any) => g.id)).toEqual([a.group.id]);
    else expect([403]).toContain(list.status);
  });

  test('AT-F4.3-04 [AK3] Vedoucí nemůže odebrat člena cizí skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const a = await w.groupWithLeader(ev);
    const b = await w.groupWithLeader(ev);
    const m = await w.registered(ev, { groupCode: b.group.joinCode });
    expectDenied(await w.api.delete(`/events/${ev.id}/groups/${b.group.id}/members/${m.reg.id}`, { token: a.leader.user.token }));
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: m.user.token });
    expect(me.json.groupId).toBe(b.group.id);
  });

  test('AT-F4.3-05 [AK4] Odebraný dospělý zůstává registrován bez skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    const adult = await w.registered(ev, { age: 22, groupCode: group.joinCode });
    expectStatus(await w.api.delete(`/events/${ev.id}/groups/${group.id}/members/${adult.reg.id}`, { token: leader.user.token }), 204);
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: adult.user.token });
    expectStatus(me, 200);
    expect(me.json.groupId).toBeNull();
    expect(me.json.status).toBe('completed');
  });

  test('AT-F4.3-06 [AK5] Připojení i odebrání člena je v historii', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    const m = await w.registered(ev);
    expectStatus(await w.api.post(`/events/${ev.id}/groups/join`, { token: m.user.token, body: { code: group.joinCode } }), 200);
    expectStatus(await w.api.delete(`/events/${ev.id}/groups/${group.id}/members/${m.reg.id}`, { token: leader.user.token }), 204);
    const log = await w.auditLog(ev, { targetRegistrationId: m.reg.id });
    expectStatus(log, 200);
    const actions = log.json.items.map((e: any) => e.action);
    expect(actions).toContain('group.member_joined');
    expect(actions).toContain('group.member_removed');
  });

  test('AT-F4.4-01 [AK1] Pořadatel nastaví maximální velikost skupiny i „neomezeno“', async ({ w }) => {
    const ev = await w.createEvent();
    const a = await w.api.patch(`/events/${ev.id}`, { token: ev.organizer.token, body: { maxGroupSize: 4 } });
    expectStatus(a, 200);
    expect(a.json.maxGroupSize).toBe(4);
    const b = await w.api.patch(`/events/${ev.id}`, { token: ev.organizer.token, body: { maxGroupSize: null } });
    expectStatus(b, 200);
    expect(b.json.maxGroupSize).toBeNull();
    const { group } = await w.groupWithLeader(ev);
    for (let i = 0; i < 6; i++) await w.registered(ev, { groupCode: group.joinCode });
  });

  test('AT-F4.4-02 [AK2] Změněný limit se uplatní při dalším připojení', async ({ w }) => {
    const ev = await w.createEvent();
    const { group } = await w.groupWithLeader(ev);
    await w.registered(ev, { groupCode: group.joinCode });
    expectStatus(await w.api.patch(`/events/${ev.id}`, { token: ev.organizer.token, body: { maxGroupSize: 2 } }), 200);
    const late = await w.registered(ev);
    expectProblem(await w.api.post(`/events/${ev.id}/groups/join`, { token: late.user.token, body: { code: group.joinCode } }), 409, 'GROUP_FULL');
  });

  test('AT-F4.4-03 [AK1] Účastník nastavení akce měnit nesmí', async ({ w }) => {
    const ev = await w.createEvent();
    const { user } = await w.registered(ev);
    expectDenied(await w.api.patch(`/events/${ev.id}`, { token: user.token, body: { maxGroupSize: 99 } }));
  });
});
