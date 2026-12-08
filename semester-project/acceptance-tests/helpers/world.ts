import { test as base, expect } from '@playwright/test';
import { Api, type Res } from './api';
import { loadState, DEFAULT_EVENT_ID } from './env';

// ---------- pomocné funkce pro data ----------

export const uid = () => Math.random().toString(36).slice(2, 8);

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + days);
  return x;
}
export function isoAt(days: number, hours = 0): string {
  return new Date(Date.now() + days * 86_400_000 + hours * 3_600_000).toISOString();
}
/** Datum narození tak, aby osoba měla k `startDate` právě `age` let (+ `extraDays` dní navíc). */
export function birthDateForAge(startDate: string, age: number, extraDays = 10): string {
  const d = new Date(`${startDate}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - age);
  return isoDate(addDays(d, -extraDays));
}

export interface User {
  userId: string;
  email: string;
  token: string;
}

export interface Ev {
  id: string;
  startDate: string;
  organizer: User;
  organizerRegistrationId: string | null;
  json: any;
}

export interface RegOpts {
  role?: 'participant' | 'group_leader';
  age?: number;
  birthDate?: string;
  groupCode?: string | null;
  data?: any;
}

export function regBody(ev: Ev, o: RegOpts = {}) {
  const birthDate = o.birthDate ?? birthDateForAge(ev.startDate, o.age ?? 30);
  const n = uid();
  const body: any = {
    role: o.role ?? 'participant',
    data: {
      basic: { firstName: `Jan${n}`, lastName: `Testovací${n}`, birthDate },
      contact: { email: `at-${n}@example.cz`, phone: '+420 777 123 456' },
      health: { conditions: null, allergies: null, medications: null },
      diet: { restrictions: [], note: null },
      ...(o.data ?? {}),
    },
  };
  if (o.groupCode !== undefined) body.groupCode = o.groupCode;
  return body;
}

// ---------- svět testu (fixtures) ----------

export class World {
  api: Api;
  adminToken: string;
  adminUserId: string;
  constructor(api: Api, adminToken: string, adminUserId: string) {
    this.api = api;
    this.adminToken = adminToken;
    this.adminUserId = adminUserId;
  }

  /** N nových (neregistrovaných) testových účtů přes /test/bulk-users. */
  async newUsers(n: number): Promise<User[]> {
    const r = await this.api.post('/test/bulk-users', {
      body: { count: n, eventId: DEFAULT_EVENT_ID, registered: false },
    });
    expect(r.status, `PŘEDPOKLAD: /test/bulk-users vrátil ${r.status} ${r.text.slice(0, 200)}`).toBe(200);
    expect(r.json.items).toHaveLength(n);
    return r.json.items.map((i: any) => ({ userId: i.userId, email: i.email, token: i.token }));
  }

  /**
   * N registrovaných dospělých účastníků akce (pro zátěžové testy).
   * Primárně /test/bulk-users s registered=true; koho endpoint nezaregistruje,
   * toho zaregistruje test sám přes POST /registrations (aby zátěžový test
   * nezávisel na detailu testovacího endpointu).
   */
  async registeredBulk(ev: Ev, n: number): Promise<{ user: User; registrationId: string }[]> {
    const r = await this.api.post('/test/bulk-users', { body: { count: n, eventId: ev.id, registered: true } });
    expect(r.status, `PŘEDPOKLAD: /test/bulk-users vrátil ${r.status} ${r.text.slice(0, 200)}`).toBe(200);
    const items: any[] = r.json.items;
    const out: { user: User; registrationId: string }[] = [];
    const missing: User[] = [];
    for (const i of items) {
      const user = { userId: i.userId, email: i.email, token: i.token };
      if (i.registrationId) out.push({ user, registrationId: i.registrationId });
      else missing.push(user);
    }
    for (let k = 0; k < missing.length; k += 25) {
      const batch = missing.slice(k, k + 25);
      const rs = await Promise.all(batch.map((u) => this.register(ev, u, { age: 25 })));
      rs.forEach((res, j) => {
        expect(res.status, `PŘEDPOKLAD: záložní registrace vrátila ${res.status} ${res.text.slice(0, 200)}`).toBe(201);
        out.push({ user: batch[j], registrationId: res.json.id });
      });
    }
    return out;
  }

  async newUser(): Promise<User> {
    return (await this.newUsers(1))[0];
  }

  /**
   * Založí izolovanou akci (admin), s novým pořadatelem v organizerUserIds.
   * Pořadatel se zároveň zaregistruje jako účastník a admin mu přidá roli `organizer`,
   * aby byl pořadatelem v obou možných výkladech kontraktu.
   */
  async createEvent(overrides: Record<string, unknown> = {}): Promise<Ev> {
    const organizer = await this.newUser();
    const start = isoDate(addDays(new Date(), 60));
    const body = {
      name: `AT akce ${uid()}`,
      startDate: start,
      endDate: isoDate(addDays(new Date(), 64)),
      registrationOpensAt: isoAt(-1),
      registrationClosesAt: isoAt(30),
      programSelectionOpensAt: isoAt(-1),
      programSelectionClosesAt: isoAt(30),
      capacity: null,
      maxGroupSize: null,
      openRoles: ['participant', 'group_leader'],
      organizerUserIds: [organizer.userId],
      ...overrides,
    };
    const r = await this.api.post('/events', { token: this.adminToken, body });
    expect(r.status, `PŘEDPOKLAD: POST /events vrátil ${r.status} ${r.text.slice(0, 300)}`).toBe(201);
    const ev: Ev = { id: r.json.id, startDate: r.json.startDate ?? start, organizer, organizerRegistrationId: null, json: r.json };

    // pořadatel jako registrovaná osoba s rolí organizer (měkký krok – pokud selže, test pokračuje)
    if (overrides.capacity === undefined || overrides.capacity === null) {
      const reg = await this.api.post(`/events/${ev.id}/registrations`, { token: organizer.token, body: regBody(ev, { age: 35 }) });
      if (reg.status === 201) {
        ev.organizerRegistrationId = reg.json.id;
        await this.api.put(`/events/${ev.id}/registrations/${reg.json.id}/roles`, {
          token: this.adminToken,
          body: { roles: ['participant', 'organizer'] },
        });
      }
    }
    return ev;
  }

  register(ev: Ev, user: User, o: RegOpts = {}) {
    return this.api.post(`/events/${ev.id}/registrations`, { token: user.token, body: regBody(ev, o) });
  }

  /** Nový uživatel + registrace, očekává 201. */
  async registered(ev: Ev, o: RegOpts = {}): Promise<{ user: User; reg: any }> {
    const user = await this.newUser();
    const r = await this.register(ev, user, o);
    expect(r.status, `PŘEDPOKLAD: registrace vrátila ${r.status} ${r.text.slice(0, 300)}`).toBe(201);
    return { user, reg: r.json };
  }

  /** Registrovaná osoba s týmovou rolí (medic / program_team / organizer) přidělenou pořadatelem. */
  async teamMember(ev: Ev, role: 'medic' | 'program_team' | 'organizer') {
    const m = await this.registered(ev, { age: 28 });
    const r = await this.api.put(`/events/${ev.id}/registrations/${m.reg.id}/roles`, {
      token: ev.organizer.token,
      body: { roles: ['participant', role] },
    });
    expect(r.status, `PŘEDPOKLAD: přidělení role ${role} vrátilo ${r.status} ${r.text.slice(0, 200)}`).toBe(200);
    return m;
  }

  /** Plnoletý vedoucí + jeho skupina. */
  async groupWithLeader(ev: Ev, name = `Skupina ${uid()}`) {
    const leader = await this.registered(ev, { role: 'group_leader', age: 30 });
    const g = await this.api.post(`/events/${ev.id}/groups`, { token: leader.user.token, body: { name } });
    expect(g.status, `PŘEDPOKLAD: založení skupiny vrátilo ${g.status} ${g.text.slice(0, 200)}`).toBe(201);
    return { leader, group: g.json };
  }

  /** Program akce; čas `day` = den od začátku akce (1 = startDate), hodiny v UTC. */
  async createProgram(ev: Ev, o: { token?: string; day?: number; from?: number; to?: number; capacity?: number; [k: string]: unknown } = {}) {
    const { token, day = 2, from = 9, to = 11, capacity = 10, ...rest } = o;
    const d = isoDate(addDays(new Date(`${ev.startDate}T00:00:00Z`), day - 1));
    const body = {
      name: `Program ${uid()}`,
      description: 'Akceptační test',
      startsAt: `${d}T${String(from).padStart(2, '0')}:00:00Z`,
      endsAt: `${d}T${String(to).padStart(2, '0')}:00:00Z`,
      location: 'Louka',
      capacity,
      availableForRoles: [],
      ...rest,
    };
    const r = await this.api.post(`/events/${ev.id}/programs`, { token: token ?? ev.organizer.token, body });
    expect(r.status, `PŘEDPOKLAD: vytvoření programu vrátilo ${r.status} ${r.text.slice(0, 200)}`).toBe(201);
    return r.json;
  }

  signup(ev: Ev, programId: string, token: string) {
    return this.api.post(`/events/${ev.id}/programs/${programId}/signups`, { token });
  }

  auditLog(ev: Ev, query: Record<string, any> = {}, token?: string) {
    return this.api.get(`/events/${ev.id}/audit-log`, { token: token ?? ev.organizer.token, query: { pageSize: 200, ...query } });
  }
}

export const test = base.extend<{ w: World }>({
  w: async ({}, use) => {
    const s = loadState();
    const api = await Api.create();
    await use(new World(api, s.adminToken, s.adminUserId));
    await api.dispose();
  },
});

export { expect };

// ---------- očekávání ----------

/** Chybová odpověď: přesný HTTP status a (volitelně) jeden z povolených `code`. */
export function expectProblem(r: Res, status: number, code?: string | string[]) {
  expect(r.status, `čekán ${status}${code ? ` ${code}` : ''}, přišlo ${r.status}: ${r.text.slice(0, 300)}`).toBe(status);
  if (code) {
    const codes = Array.isArray(code) ? code : [code];
    expect(codes, `čekán code ${codes.join('|')}, přišlo ${JSON.stringify(r.json?.code)}`).toContain(r.json?.code);
  }
}

/** Přístup odepřen: 403 nebo 404 (kontrakt povoluje obojí, nesmí prozradit existenci). */
export function expectDenied(r: Res, ...secrets: string[]) {
  expect([403, 404], `čekáno 403/404, přišlo ${r.status}: ${r.text.slice(0, 200)}`).toContain(r.status);
  expectNoLeak(r, ...secrets);
}

export function expectNoLeak(r: Res, ...secrets: string[]) {
  for (const s of secrets) expect(r.text, `odpověď nesmí obsahovat „${s}“`).not.toContain(s);
}

export function expectStatus(r: Res, status: number) {
  expect(r.status, `čekán ${status}, přišlo ${r.status}: ${r.text.slice(0, 300)}`).toBe(status);
}
