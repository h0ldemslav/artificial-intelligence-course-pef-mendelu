import { test, expect, expectStatus } from '../helpers/world';
import { expectSchema, responseSchema as rs } from '../helpers/schema';

/**
 * Kontraktové testy – NEPOČÍTAJÍ se do M1.
 * Ověřují, že odpovědi přesně odpovídají schématům v openAPI.yaml (typy, povinná pole, formáty).
 */
test.describe('Kontrakt – shoda odpovědí s openAPI.yaml', () => {
  test('CT-01 Autentizace: osoby simulace, přihlášení, /auth/me', async ({ w }) => {
    const persons = await w.api.get('/auth/skautis-mock/persons');
    expectStatus(persons, 200);
    expectSchema(persons.json, rs('/auth/skautis-mock/persons', 'get', 200), 'GET /auth/skautis-mock/persons');
    const login = await w.api.post('/auth/skautis-mock/login', { body: { personId: persons.json.items[0].personId } });
    expectSchema(login.json, rs('/auth/skautis-mock/login', 'post', 200), 'POST /auth/skautis-mock/login');
    const me = await w.api.get('/auth/me', { token: login.json.token });
    expectSchema(me.json, rs('/auth/me', 'get', 200), 'GET /auth/me');
  });

  test('CT-02 Akce: založení, detail, seznam', async ({ w }) => {
    const ev = await w.createEvent();
    expectSchema(ev.json, rs('/events', 'post', 201), 'POST /events');
    const g = await w.api.get(`/events/${ev.id}`);
    expectSchema(g.json, rs('/events/{eventId}', 'get', 200), 'GET /events/{id}');
    const l = await w.api.get('/events');
    expectSchema(l.json, rs('/events', 'get', 200), 'GET /events');
  });

  test('CT-03 Registrace: vytvoření, vlastní, přehled, detail, role', async ({ w }) => {
    const ev = await w.createEvent();
    const user = await w.newUser();
    const r = await w.register(ev, user, { age: 14 });
    expectStatus(r, 201);
    expectSchema(r.json, rs('/events/{eventId}/registrations', 'post', 201), 'POST registrations');
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expectSchema(me.json, rs('/events/{eventId}/registrations/me', 'get', 200), 'GET registrations/me');
    const list = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token });
    expectSchema(list.json, rs('/events/{eventId}/registrations', 'get', 200), 'GET registrations');
    const det = await w.api.get(`/events/${ev.id}/registrations/${r.json.id}`, { token: ev.organizer.token });
    expectSchema(det.json, rs('/events/{eventId}/registrations/{registrationId}', 'get', 200), 'GET registration detail');
    const roles = await w.api.put(`/events/${ev.id}/registrations/${r.json.id}/roles`, { token: ev.organizer.token, body: { roles: ['participant', 'medic'] } });
    expectSchema(roles.json, rs('/events/{eventId}/registrations/{registrationId}/roles', 'put', 200), 'PUT roles');
  });

  test('CT-04 Skupiny: založení, seznam, detail, připojení', async ({ w }) => {
    const ev = await w.createEvent();
    const { leader, group } = await w.groupWithLeader(ev);
    expectSchema(group, rs('/events/{eventId}/groups', 'post', 201), 'POST groups');
    const l = await w.api.get(`/events/${ev.id}/groups`, { token: ev.organizer.token });
    expectSchema(l.json, rs('/events/{eventId}/groups', 'get', 200), 'GET groups');
    const u = await w.registered(ev);
    const j = await w.api.post(`/events/${ev.id}/groups/join`, { token: u.user.token, body: { code: group.joinCode } });
    expectSchema(j.json, rs('/events/{eventId}/groups/join', 'post', 200), 'POST groups/join');
    const d = await w.api.get(`/events/${ev.id}/groups/${group.id}`, { token: leader.user.token });
    expectSchema(d.json, rs('/events/{eventId}/groups/{groupId}', 'get', 200), 'GET group detail');
  });

  test('CT-05 Programy: vytvoření, seznam, detail, přihlášení, harmonogram, obsazenost, přihlášení', async ({ w }) => {
    const ev = await w.createEvent();
    const p = await w.createProgram(ev);
    expectSchema(p, rs('/events/{eventId}/programs', 'post', 201), 'POST programs');
    expectSchema((await w.api.get(`/events/${ev.id}/programs`)).json, rs('/events/{eventId}/programs', 'get', 200), 'GET programs');
    expectSchema((await w.api.get(`/events/${ev.id}/programs/${p.id}`)).json, rs('/events/{eventId}/programs/{programId}', 'get', 200), 'GET program');
    const u = await w.registered(ev);
    const s = await w.signup(ev, p.id, u.user.token);
    expectSchema(s.json, rs('/events/{eventId}/programs/{programId}/signups', 'post', 201), 'POST signups');
    const sch = await w.api.get(`/events/${ev.id}/registrations/me/schedule`, { token: u.user.token });
    expectSchema(sch.json, rs('/events/{eventId}/registrations/me/schedule', 'get', 200), 'GET schedule');
    const occ = await w.api.get(`/events/${ev.id}/programs/occupancy`, { token: ev.organizer.token });
    expectSchema(occ.json, rs('/events/{eventId}/programs/occupancy', 'get', 200), 'GET occupancy');
    const su = await w.api.get(`/events/${ev.id}/programs/${p.id}/signups`, { token: ev.organizer.token });
    expectSchema(su.json, rs('/events/{eventId}/programs/{programId}/signups', 'get', 200), 'GET signups');
  });

  test('CT-06 Export sloupců a historie', async ({ w }) => {
    const ev = await w.createEvent();
    await w.registered(ev);
    const cols = await w.api.get(`/events/${ev.id}/exports/columns`, { token: ev.organizer.token });
    expectSchema(cols.json, rs('/events/{eventId}/exports/columns', 'get', 200), 'GET export columns');
    const log = await w.auditLog(ev);
    expectSchema(log.json, rs('/events/{eventId}/audit-log', 'get', 200), 'GET audit-log');
  });

  test('CT-07 Chybové odpovědi mají formát Problem (409, 422, 403, 401, 404)', async ({ w }) => {
    const ev = await w.createEvent();
    const { user } = await w.registered(ev);
    const cases = [
      [await w.register(ev, user), 409, rs('/events/{eventId}/registrations', 'post', 409)],
      [await w.api.post(`/events/${ev.id}/exports`, { token: ev.organizer.token, body: { columns: [] } }), 422, rs('/events/{eventId}/exports', 'post', 422)],
      [await w.api.get(`/events/${ev.id}/audit-log`, { token: user.token }), 403, rs('/events/{eventId}/audit-log', 'get', 403)],
      [await w.api.get('/auth/me'), 401, rs('/auth/me', 'get', 401)],
      [await w.api.get('/events/00000000-0000-4000-8000-000000000000'), 404, rs('/events/{eventId}', 'get', 404)],
    ] as const;
    for (const [r, status, schema] of cases) {
      expect(r.status).toBe(status);
      expect(r.headers['content-type'] ?? '', `content-type u ${status}`).toMatch(/application\/(problem\+)?json/);
      expectSchema(r.json, schema, `chyba ${status}`);
    }
  });

  test('CT-08 Testovací endpointy: /health, /test/reset nevolán znovu, bulk-users', async ({ w }) => {
    const h = await w.api.get('/health');
    expectSchema(h.json, rs('/health', 'get', 200), 'GET /health');
    const b = await w.api.post('/test/bulk-users', { body: { count: 2, eventId: '11111111-1111-4111-8111-111111111111', registered: false } });
    expectSchema(b.json, rs('/test/bulk-users', 'post', 200), 'POST /test/bulk-users');
  });
});
