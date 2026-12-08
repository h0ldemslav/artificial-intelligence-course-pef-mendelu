import { test, expect, expectStatus } from '../helpers/world';

const CODE_RE = /^[A-HJKMNP-Z2-9]{8}$/;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const toNum = (c: string) => [...c].reduce((acc, ch) => acc * 31n + BigInt(ALPHABET.indexOf(ch)), 0n);

test.describe('F3 – Unikátní identifikační kód', () => {
  test('AT-F3.1-01 [AK1,4] Kód se přidělí při registraci: 8 znaků, bez 0/O/1/I/L', async ({ w }) => {
    const ev = await w.createEvent();
    const { reg } = await w.registered(ev);
    expect(reg.code).toMatch(CODE_RE);
  });

  test('AT-F3.1-02 [AK2,3] 30 kódů ve dvou akcích: unikátní, neodvozené od pořadí, nesousední', async ({ w }) => {
    const evA = await w.createEvent();
    const evB = await w.createEvent();
    const users = await w.newUsers(30);
    const codes: string[] = [];
    for (const [i, u] of users.entries()) {
      const r = await w.register(i < 15 ? evA : evB, u);
      expectStatus(r, 201);
      expect(r.json.code).toMatch(CODE_RE);
      codes.push(r.json.code);
    }
    expect(new Set(codes).size, 'kódy musí být unikátní napříč akcemi').toBe(codes.length);
    const nums = codes.map(toNum);
    const increasing = nums.every((n, i) => i === 0 || n > nums[i - 1]);
    expect(increasing, 'kódy nesmí růst s pořadím registrace').toBe(false);
    for (let i = 1; i < nums.length; i++) {
      const diff = nums[i] > nums[i - 1] ? nums[i] - nums[i - 1] : nums[i - 1] - nums[i];
      expect(diff > 1n, `kódy ${codes[i - 1]} a ${codes[i]} jsou sousední`).toBe(true);
    }
  });

  test('AT-F3.1-03 [AK5] Kód se nemění po úpravě údajů, připojení do skupiny ani změně role', async ({ w }) => {
    const ev = await w.createEvent();
    const { group } = await w.groupWithLeader(ev);
    const { user, reg } = await w.registered(ev);
    await w.api.patch(`/events/${ev.id}/registrations/me`, { token: user.token, body: { data: { contact: { phone: '+420 700 000 001' } } } });
    await w.api.post(`/events/${ev.id}/groups/join`, { token: user.token, body: { code: group.joinCode } });
    await w.api.put(`/events/${ev.id}/registrations/${reg.id}/roles`, { token: ev.organizer.token, body: { roles: ['participant', 'medic'] } });
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expect(me.json.code).toBe(reg.code);
  });

  test('AT-F3.2-01 [AK1] Kód je vidět ve vlastní registraci', async ({ w }) => {
    const ev = await w.createEvent();
    const { user, reg } = await w.registered(ev);
    const me = await w.api.get(`/events/${ev.id}/registrations/me`, { token: user.token });
    expectStatus(me, 200);
    expect(me.json.code).toBe(reg.code);
  });

  test('AT-F3.2-02 [AK2] Kód vidí pořadatel a zdravotník v přehledu i detailu', async ({ w }) => {
    const ev = await w.createEvent();
    const medic = await w.teamMember(ev, 'medic');
    const { reg } = await w.registered(ev);
    for (const token of [ev.organizer.token, medic.user.token]) {
      const list = await w.api.get(`/events/${ev.id}/registrations`, { token, query: { pageSize: 200 } });
      expectStatus(list, 200);
      expect(list.json.items.find((i: any) => i.id === reg.id)?.code).toBe(reg.code);
      const det = await w.api.get(`/events/${ev.id}/registrations/${reg.id}`, { token });
      expectStatus(det, 200);
      expect(det.json.code).toBe(reg.code);
    }
  });

  test('AT-F3.2-03 [AK3] Podle kódu lze účastníka vyhledat ve správě akce', async ({ w }) => {
    const ev = await w.createEvent();
    await w.registered(ev);
    const { reg } = await w.registered(ev);
    await w.registered(ev);
    for (const q of [reg.code, reg.code.toLowerCase()]) {
      const r = await w.api.get(`/events/${ev.id}/registrations`, { token: ev.organizer.token, query: { q } });
      expectStatus(r, 200);
      expect(r.json.items.map((i: any) => i.id), `hledání „${q}“`).toEqual([reg.id]);
    }
  });
});
