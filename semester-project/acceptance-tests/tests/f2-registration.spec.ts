import { test, expect, expectProblem, expectStatus, regBody, isoAt } from '../helpers/world';

test.describe('F2 – Registrace jednotlivce na akci', () => {
  test('AT-F2.1-01 [AK1,2,5] Platná registrace se 4 kategoriemi → 201, stav „completed“', async ({ w }) => {
    const ev = await w.createEvent();
    const user = await w.newUser();
    const body = regBody(ev, {
      age: 25,
      data: {
        health: { conditions: 'astma', allergies: 'pyl', medications: 'Ventolin' },
        diet: { restrictions: ['vegetarian'], note: 'bez hub' },
      },
    });
    const r = await w.api.post(`/events/${ev.id}/registrations`, { token: user.token, body });
    expectStatus(r, 201);
    expect(r.json.status).toBe('completed');
    expect(r.json.roles).toContain('participant');
    expect(r.json.data.basic.firstName).toBe(body.data.basic.firstName);
    expect(r.json.data.contact.email).toBe(body.data.contact.email);
    expect(r.json.data.health.allergies).toBe('pyl');
    expect(r.json.data.diet.restrictions).toEqual(['vegetarian']);
  });

  test('AT-F2.1-02 [AK1] Lze zvolit roli vedoucí skupiny, je-li otevřená', async ({ w }) => {
    const ev = await w.createEvent();
    const user = await w.newUser();
    const r = await w.register(ev, user, { role: 'group_leader', age: 30 });
    expectStatus(r, 201);
    expect(r.json.roles).toContain('group_leader');
  });

  test('AT-F2.1-03 [AK1] Role, kterou pořadatel nezpřístupnil → 409 ROLE_NOT_OPEN', async ({ w }) => {
    const ev = await w.createEvent({ openRoles: ['participant'] });
    const user = await w.newUser();
    expectProblem(await w.register(ev, user, { role: 'group_leader', age: 30 }), 409, 'ROLE_NOT_OPEN');
    expectStatus(await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token }), 404);
  });

  test('AT-F2.1-04 [AK1] Týmovou roli (pořadatel, zdravotník) si nelze zvolit sám', async ({ w }) => {
    const ev = await w.createEvent();
    for (const role of ['organizer', 'medic', 'program_team']) {
      const user = await w.newUser();
      const body = { ...regBody(ev), role };
      const r = await w.api.post(`/events/${ev.id}/registrations`, { token: user.token, body });
      expect([409, 422], `role ${role} → ${r.status}`).toContain(r.status);
    }
  });

  for (const [n, field, mutate] of [
    ['05', 'firstName', (b: any) => delete b.data.basic.firstName],
    ['06', 'lastName', (b: any) => delete b.data.basic.lastName],
    ['07', 'birthDate', (b: any) => delete b.data.basic.birthDate],
    ['08', 'email', (b: any) => delete b.data.contact.email],
    ['09', 'phone', (b: any) => delete b.data.contact.phone],
  ] as const) {
    test(`AT-F2.1-${n} [AK3] Chybí povinné pole ${field} → 422, chyba u pole, registrace nevznikne`, async ({ w }) => {
      const ev = await w.createEvent();
      const user = await w.newUser();
      const body = regBody(ev);
      mutate(body);
      const r = await w.api.post(`/events/${ev.id}/registrations`, { token: user.token, body });
      expectProblem(r, 422, 'VALIDATION_ERROR');
      expect(JSON.stringify(r.json.errors ?? []), 'errors[] musí jmenovat pole').toContain(field);
      expectStatus(await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token }), 404);
    });
  }

  for (const [n, label, mutate, field] of [
    ['10', 'neplatný e-mail', (b: any) => (b.data.contact.email = 'neni-email'), 'email'],
    ['11', 'neplatný telefon', (b: any) => (b.data.contact.phone = 'abc'), 'phone'],
    ['12', 'datum narození v budoucnosti', (b: any) => (b.data.basic.birthDate = isoAt(30).slice(0, 10)), 'birthDate'],
  ] as const) {
    test(`AT-F2.1-${n} [AK4] Validace: ${label} → 422`, async ({ w }) => {
      const ev = await w.createEvent();
      const user = await w.newUser();
      const body = regBody(ev);
      mutate(body);
      const r = await w.api.post(`/events/${ev.id}/registrations`, { token: user.token, body });
      expectProblem(r, 422, 'VALIDATION_ERROR');
      expect(JSON.stringify(r.json.errors ?? [])).toContain(field);
    });
  }

  test('AT-F2.1-13 [AK5] Vlastní registrace je dohledatelná se stavem „completed“', async ({ w }) => {
    const ev = await w.createEvent();
    const { user, reg } = await w.registered(ev);
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expectStatus(me, 200);
    expect(me.json.id).toBe(reg.id);
    expect(me.json.status).toBe('completed');
  });

  test('AT-F2.2-01 [AK1] Druhá registrace stejné osoby → 409 ALREADY_REGISTERED, původní zůstává', async ({ w }) => {
    const ev = await w.createEvent();
    const { user, reg } = await w.registered(ev);
    const r = await w.register(ev, user);
    expectProblem(r, 409, 'ALREADY_REGISTERED');
    if (r.json?.existingRegistrationId) expect(r.json.existingRegistrationId).toBe(reg.id);
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expect(me.json.id).toBe(reg.id);
  });

  test('AT-F2.2-02 [AK2] 8 souběžných odeslání stejné osoby → právě 1 registrace', async ({ w }) => {
    const ev = await w.createEvent();
    const user = await w.newUser();
    const body = regBody(ev);
    const rs = await Promise.all(
      Array.from({ length: 8 }, () => w.api.post(`/events/${ev.id}/registrations`, { token: user.token, body })),
    );
    const statuses = rs.map((r) => r.status);
    expect(statuses.filter((s) => s === 201), `statusy: ${statuses}`).toHaveLength(1);
    expect(statuses.filter((s) => s >= 500), `žádné 5xx: ${statuses}`).toHaveLength(0);
    for (const r of rs.filter((r) => r.status !== 201)) expectProblem(r, 409, 'ALREADY_REGISTERED');
    const list = await w.api.get(`/events/${ev.id}/registrations`, {
      token: ev.organizer.token,
      query: { q: body.data.contact.email },
    });
    expectStatus(list, 200);
    expect(list.json.total).toBe(1);
  });

  test('AT-F2.3-01 [AK1,2] Po uzavření registračního okna → 409 REGISTRATION_CLOSED', async ({ w }) => {
    const ev = await w.createEvent({ registrationOpensAt: isoAt(-5), registrationClosesAt: isoAt(-1) });
    const user = await w.newUser();
    expectProblem(await w.register(ev, user), 409, 'REGISTRATION_CLOSED');
    expectStatus(await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token }), 404);
  });

  test('AT-F2.3-02 [AK1,2] Před otevřením registračního okna → 409 REGISTRATION_CLOSED', async ({ w }) => {
    const ev = await w.createEvent({ registrationOpensAt: isoAt(2), registrationClosesAt: isoAt(30) });
    const user = await w.newUser();
    expectProblem(await w.register(ev, user), 409, 'REGISTRATION_CLOSED');
  });

  test('AT-F2.3-03 [AK1] Pořadatel okno upraví a kontrola platí okamžitě', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.api.patch(`/events/${ev.id}`, {
      token: ev.organizer.token,
      body: { registrationOpensAt: isoAt(-5), registrationClosesAt: isoAt(-1) },
    });
    expectStatus(p, 200);
    const user = await w.newUser();
    expectProblem(await w.register(ev, user), 409, 'REGISTRATION_CLOSED');
    const reopen = await w.api.patch(`/events/${ev.id}`, { token: ev.organizer.token, body: { registrationClosesAt: isoAt(10) } });
    expectStatus(reopen, 200);
    expectStatus(await w.register(ev, user), 201);
  });

  test('AT-F2.4-01 [AK1] Úprava vlastních údajů ve všech kategoriích', async ({ w }) => {
    const ev = await w.createEvent();
    const { user } = await w.registered(ev);
    const r = await w.api.patch(`/events/${ev.id}/registrations/me`, {
      token: user.token,
      body: {
        data: {
          basic: { lastName: 'Opravené' },
          contact: { phone: '+420 602 000 111' },
          health: { allergies: 'ořechy' },
          diet: { restrictions: ['gluten_free'] },
        },
      },
    });
    expectStatus(r, 200);
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expect(me.json.data.basic.lastName).toBe('Opravené');
    expect(me.json.data.contact.phone).toBe('+420 602 000 111');
    expect(me.json.data.health.allergies).toBe('ořechy');
    expect(me.json.data.diet.restrictions).toEqual(['gluten_free']);
  });

  test('AT-F2.4-02 [AK1] Neplatná úprava → 422, údaje se nezmění', async ({ w }) => {
    const ev = await w.createEvent();
    const { user, reg } = await w.registered(ev);
    const r = await w.api.patch(`/events/${ev.id}/registrations/me`, {
      token: user.token,
      body: { data: { contact: { email: 'spatny' } } },
    });
    expectProblem(r, 422, 'VALIDATION_ERROR');
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expect(me.json.data.contact.email).toBe(reg.data.contact.email);
  });

  test('AT-F2.4-03 [AK2] Po uzavření registrace nelze údaje měnit', async ({ w }) => {
    const ev = await w.createEvent();
    const { user, reg } = await w.registered(ev);
    expectStatus(
      await w.api.patch(`/events/${ev.id}`, {
        token: ev.organizer.token,
        body: { registrationOpensAt: isoAt(-5), registrationClosesAt: isoAt(-1) },
      }),
      200,
    );
    const r = await w.api.patch(`/events/${ev.id}/registrations/me`, {
      token: user.token,
      body: { data: { contact: { phone: '+420 600 000 000' } } },
    });
    expectProblem(r, 409, 'REGISTRATION_CLOSED');
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expectStatus(me, 200);
    expect(me.json.data.contact.phone).toBe(reg.data.contact.phone);
  });

  test('AT-F2.4-04 [AK3] Úprava se zapíše do historie (registration.updated)', async ({ w }) => {
    const ev = await w.createEvent();
    const { user, reg } = await w.registered(ev);
    expectStatus(
      await w.api.patch(`/events/${ev.id}/registrations/me`, {
        token: user.token,
        body: { data: { contact: { phone: '+420 603 333 333' } } },
      }),
      200,
    );
    const log = await w.auditLog(ev, { targetRegistrationId: reg.id });
    expectStatus(log, 200);
    const upd = log.json.items.filter((e: any) => e.action === 'registration.updated');
    expect(upd.length).toBeGreaterThan(0);
    expect(JSON.stringify(upd[0].details?.changedFields ?? [])).toContain('phone');
  });

  test('AT-F2.5-01 [AK1] Naplněná kapacita akce → 409 EVENT_FULL', async ({ w }) => {
    const ev = await w.createEvent({ capacity: 2 });
    await w.registered(ev);
    await w.registered(ev);
    const third = await w.newUser();
    expectProblem(await w.register(ev, third), 409, 'EVENT_FULL');
    const e = await w.api.get(`/events/${ev.id}`);
    expect(e.json.registeredCount).toBe(2);
  });

  test('AT-F2.5-02 [AK2] 25 souběžných registrací na kapacitu 5 → právě 5 úspěšných, žádné 5xx', async ({ w }) => {
    const ev = await w.createEvent({ capacity: 5 });
    const users = await w.newUsers(25);
    const rs = await Promise.all(users.map((u) => w.register(ev, u)));
    const st = rs.map((r) => r.status);
    expect(st.filter((s) => s === 201), `statusy ${st}`).toHaveLength(5);
    expect(st.filter((s) => s >= 500)).toHaveLength(0);
    for (const r of rs.filter((r) => r.status !== 201)) expectProblem(r, 409, 'EVENT_FULL');
    const e = await w.api.get(`/events/${ev.id}`);
    expect(e.json.registeredCount).toBe(5);
  });

  test('AT-F2.5-03 [AK1] Kapacitu akce nastavuje pořadatel', async ({ w }) => {
    const ev = await w.createEvent();
    const r = await w.api.patch(`/events/${ev.id}`, { token: ev.organizer.token, body: { capacity: 150 } });
    expectStatus(r, 200);
    expect(r.json.capacity).toBe(150);
    const { user } = await w.registered(ev, { age: 20 });
    const deny = await w.api.patch(`/events/${ev.id}`, { token: user.token, body: { capacity: 999 } });
    expect([403, 404]).toContain(deny.status);
    expect((await w.api.get(`/events/${ev.id}`)).json.capacity).toBe(150);
  });
});
