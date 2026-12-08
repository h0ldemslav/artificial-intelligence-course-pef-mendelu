import { test, expect, expectProblem, expectStatus, regBody } from '../helpers/world';

test.describe('F1 – Přihlášení přes skautIS a ochrana stránek', () => {
  async function anyPerson(w: any) {
    const r = await w.api.get('/auth/skautis-mock/persons');
    expectStatus(r, 200);
    // přednost má osoba z kontraktu skautis-001, jinak první osoba seznamu
    return r.json.items.find((p: any) => p.personId === 'skautis-001') ?? r.json.items[0];
  }

  test('AT-F1.1-01 [AK1] Přihlášení e-mailem a heslem neexistuje (POST /auth/login, /auth/register)', async ({ w }) => {
    for (const path of ['/auth/login', '/auth/register']) {
      const r = await w.api.post(path, { body: { email: 'kdokoli@example.cz', password: 'Heslo12345' } });
      expect([404, 405], `${path} nesmí existovat, přišlo ${r.status}`).toContain(r.status);
    }
  });

  test('AT-F1.1-02 [AK2] Simulace nabízí osoby se jménem, příjmením, datem narození, e-mailem a jednotkou', async ({ w }) => {
    const r = await w.api.get('/auth/skautis-mock/persons');
    expectStatus(r, 200);
    expect(r.json.items.length).toBeGreaterThan(0);
    for (const p of r.json.items) {
      for (const k of ['personId', 'firstName', 'lastName', 'birthDate', 'email', 'unit']) {
        expect(p[k], `osoba ${p.personId} nemá ${k}`).toBeTruthy();
      }
      expect(p.birthDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test('AT-F1.1-03 [AK3] První přihlášení založí účet, další přihlášení použije stejný účet', async ({ w }) => {
    const p = await anyPerson(w);
    const a = await w.api.post('/auth/skautis-mock/login', { body: { personId: p.personId } });
    expectStatus(a, 200);
    expect(a.json.token).toBeTruthy();
    expect(a.json.user.skautisPersonId).toBe(p.personId);
    const b = await w.api.post('/auth/skautis-mock/login', { body: { personId: p.personId } });
    expectStatus(b, 200);
    expect(b.json.user.id).toBe(a.json.user.id);
    const me = await w.api.get('/auth/me', { token: b.json.token });
    expectStatus(me, 200);
    expect(me.json.user.id).toBe(a.json.user.id);
  });

  test('AT-F1.1-04 [AK4] Po přihlášení jsou k dispozici předvyplněné údaje ze skautISu', async ({ w }) => {
    const p = await anyPerson(w);
    const r = await w.api.post('/auth/skautis-mock/login', { body: { personId: p.personId } });
    expectStatus(r, 200);
    expect(r.json.prefill?.basic?.firstName).toBe(p.firstName);
    expect(r.json.prefill?.basic?.lastName).toBe(p.lastName);
    expect(r.json.prefill?.basic?.birthDate).toBe(p.birthDate);
    expect(r.json.prefill?.contact?.email).toBe(p.email);
  });

  test('AT-F1.1-05 [AK3] Neznámá osoba simulace → 404, žádný token', async ({ w }) => {
    const r = await w.api.post('/auth/skautis-mock/login', { body: { personId: `neexistuje-${Date.now()}` } });
    expectProblem(r, 404, 'NOT_FOUND');
    expect(r.json?.token).toBeFalsy();
  });

  test('AT-F1.2-01 [AK1] Po odhlášení je token neplatný', async ({ w }) => {
    const p = await anyPerson(w);
    const login = await w.api.post('/auth/skautis-mock/login', { body: { personId: p.personId } });
    expectStatus(login, 200);
    const t = login.json.token;
    expectStatus(await w.api.get('/auth/me', { token: t }), 200);
    expectStatus(await w.api.post('/auth/logout', { token: t }), 204);
    expectProblem(await w.api.get('/auth/me', { token: t }), 401, 'UNAUTHENTICATED');
  });

  test('AT-F1.2-02 [AK1] Chráněná data bez přihlášení → 401', async ({ w }) => {
    const ev = await w.createEvent();
    const paths: [string, string][] = [
      ['GET', '/auth/me'],
      ['GET', `/events/${ev.id}/registrations/me`],
      ['GET', `/events/${ev.id}/registrations`],
      ['GET', `/events/${ev.id}/groups`],
    ];
    for (const [m, p] of paths) {
      const r = await w.api.call(m, p);
      expect(r.status, `${m} ${p} bez tokenu → ${r.status}`).toBe(401);
    }
    const reg = await w.api.post(`/events/${ev.id}/registrations`, { body: regBody(ev) });
    expect(reg.status).toBe(401);
  });

  test('AT-F1.2-03 [AK1] Neplatný token → 401', async ({ w }) => {
    expectProblem(await w.api.get('/auth/me', { token: 'neplatny.token.123' }), 401, 'UNAUTHENTICATED');
  });

  test('AT-F1.2-04 [AK3] Bez přihlášení je dostupná jen akce, programy a přihlašovací simulace', async ({ w }) => {
    const ev = await w.createEvent();
    expectStatus(await w.api.get(`/events/${ev.id}`), 200);
    expectStatus(await w.api.get(`/events/${ev.id}/programs`), 200);
    expectStatus(await w.api.get('/auth/skautis-mock/persons'), 200);
  });
});
