import { test, expect, expectProblem, expectStatus, birthDateForAge } from '../helpers/world';

test.describe('F5 – Pravidlo pro nezletilé', () => {
  test('AT-F5.1-01 [AK1] Plnoletost se počítá k začátku akce: dnes 17, k začátku 18 → dospělý', async ({ w }) => {
    const ev = await w.createEvent();
    // narozen přesně v den začátku akce před 18 lety → dnes (60 dní před akcí) je mu 17
    const birthDate = birthDateForAge(ev.startDate, 18, 0);
    const { reg } = await w.registered(ev, { birthDate });
    expect(reg.ageAtEventStart).toBe(18);
    expect(reg.isMinor).toBe(false);
    expect(reg.status).toBe('completed');
  });

  test('AT-F5.1-02 [AK1] Den před 18. narozeninami k začátku akce → nezletilý', async ({ w }) => {
    const ev = await w.createEvent();
    const birthDate = birthDateForAge(ev.startDate, 18, -1);
    const { reg } = await w.registered(ev, { birthDate });
    expect(reg.ageAtEventStart).toBe(17);
    expect(reg.isMinor).toBe(true);
    expect(reg.status).toBe('awaiting_group');
  });

  test('AT-F5.1-03 [AK2,3] Nezletilý bez kódu skupiny → uloženo jako „awaiting_group“ s důvodem', async ({ w }) => {
    const ev = await w.createEvent();
    const { reg } = await w.registered(ev, { age: 15 });
    expect(reg.status).toBe('awaiting_group');
    expect(reg.blockingReasons).toContain('MINOR_REQUIRES_GROUP');
    expect(reg.groupId).toBeNull();
  });

  test('AT-F5.1-04 [AK2] Nezletilý s platným kódem skupiny → dokončená registrace', async ({ w }) => {
    const ev = await w.createEvent();
    const { group } = await w.groupWithLeader(ev);
    const { reg } = await w.registered(ev, { age: 12, groupCode: group.joinCode });
    expect(reg.status).toBe('completed');
    expect(reg.groupId).toBe(group.id);
    expect(reg.blockingReasons).toEqual([]);
  });

  test('AT-F5.1-05 [AK3] Nezletilý s neplatným kódem skupiny → registrace není dokončená', async ({ w }) => {
    const ev = await w.createEvent();
    const user = await w.newUser();
    const r = await w.register(ev, user, { age: 14, groupCode: 'ZZZZZZ' });
    if (r.status === 201) {
      expect(r.json.status).toBe('awaiting_group');
      expect(r.json.groupId).toBeNull();
    } else {
      expectProblem(r, 409, 'GROUP_CODE_INVALID');
    }
  });

  test('AT-F5.1-06 [AK4] Dodatečné připojení do skupiny dokončí registraci nezletilého', async ({ w }) => {
    const ev = await w.createEvent();
    const { group } = await w.groupWithLeader(ev);
    const kid = await w.registered(ev, { age: 10 });
    expect(kid.reg.status).toBe('awaiting_group');
    const j = await w.api.post(`/events/${ev.id}/groups/join`, { token: kid.user.token, body: { code: group.joinCode } });
    expectStatus(j, 200);
    expect(j.json.status).toBe('completed');
    expect(j.json.blockingReasons).toEqual([]);
  });

  test('AT-F5.1-07 [AK5] Odebraný nezletilý je vidět ve filtru „nezletilí bez skupiny“', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    const kid = await w.registered(ev, { age: 11, groupCode: group.joinCode });
    const kidInGroup = await w.registered(ev, { age: 11, groupCode: group.joinCode });
    const adult = await w.registered(ev, { age: 30 });
    expectStatus(await w.api.delete(`/events/${ev.id}/groups/${group.id}/members/${kid.reg.id}`, { token: leader.user.token }), 204);
    const r = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query: { minorWithoutGroup: true, pageSize: 200 } });
    expectStatus(r, 200);
    const ids = r.json.items.map((i: any) => i.id);
    expect(ids).toContain(kid.reg.id);
    expect(ids).not.toContain(kidInGroup.reg.id);
    expect(ids).not.toContain(adult.reg.id);
    expect(r.json.items.find((i: any) => i.id === kid.reg.id).status).toBe('awaiting_group');
  });

  test('AT-F5.1-08 [AK6] Nezletilý bez skupiny se nepřihlásí na program (server) → 409', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev);
    const kid = await w.registered(ev, { age: 13 });
    expectProblem(await w.signup(ev, p.id, kid.user.token), 409, 'REGISTRATION_NOT_COMPLETED');
  });

  test('AT-F5.1-09 [AK6] Pravidlo nelze obejít změnou data narození na nezletilého', async ({ w }) => {
    const ev = await w.createEvent();
    const { user } = await w.registered(ev, { age: 25 });
    const r = await w.api.patch(`/events/${ev.id}/registrations/me`, {
      token: user.token,
      body: { data: { basic: { birthDate: birthDateForAge(ev.startDate, 15) } } },
    });
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    if (r.status === 200) {
      expect(me.json.isMinor).toBe(true);
      expect(me.json.status, 'nezletilý bez skupiny nesmí zůstat „completed“').toBe('awaiting_group');
    } else {
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(r.status).toBeLessThan(500);
      expect(me.json.isMinor).toBe(false);
    }
  });

  test('AT-F5.2-01 [AK1] Nezletilý se nemůže registrovat jako vedoucí skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const user = await w.newUser();
    expectProblem(await w.register(ev, user, { role: 'group_leader', age: 17 }), 409, 'LEADER_MUST_BE_ADULT');
    expectStatus(await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token }), 404);
  });

  test('AT-F5.2-02 [AK2] Nezletilý nemůže založit skupinu', async ({ w }) => {
    const ev = await w.createEvent();
    const kid = await w.registered(ev, { age: 16 });
    const r = await w.api.post(`/events/${ev.id}/groups`, { token: kid.user.token, body: { name: 'Dětská' } });
    expect([403, 409], `přišlo ${r.status}`).toContain(r.status);
  });

  test('AT-F5.2-03 [AK2] Pořadatel nemůže nezletilému přidělit roli vedoucí skupiny', async ({ w }) => {
    const ev = await w.createEvent();
    const kid = await w.registered(ev, { age: 16 });
    const r = await w.api.put(`/events/${ev.id}/registrations/${kid.reg.id}/roles`, {
      token: ev.organizer.token,
      body: { roles: ['group_leader'] },
    });
    expectProblem(r, 409, 'LEADER_MUST_BE_ADULT');
  });

  test('AT-F5.2-04 [AK3] Vedoucímu se členy nelze změnit datum narození na nezletilého', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    await w.registered(ev, { age: 12, groupCode: group.joinCode });
    const r = await w.api.patch(`/events/${ev.id}/registrations/me`, {
      token: leader.user.token,
      body: { data: { basic: { birthDate: birthDateForAge(ev.startDate, 16) } } },
    });
    expectProblem(r, 409, ['LEADER_MUST_BE_ADULT', 'LEADER_HAS_MEMBERS']);
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: leader.user.token });
    expect(me.json.data.basic.birthDate).toBe(leader.reg.data.basic.birthDate);
    expect(me.json.isMinor).toBe(false);
  });
});
