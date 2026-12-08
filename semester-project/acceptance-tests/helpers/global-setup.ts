import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Api } from './api';
import { API_URL, DEFAULT_EVENT_ID, STATE_FILE, type SetupState } from './env';

/**
 * 1. Počká na /health.
 * 2. Zavolá /test/reset (čistý stav).
 * 3. Najde administrátora: ADMIN_EMAIL (přes /test/login-as) / ADMIN_PERSON_ID (simulace skautISu)
 *    / jinak projde všechny osoby simulace skautISu a vybere tu s user.isAdmin = true.
 * Pokud cokoli z toho selže, celá sada je blokovaná – to je samo o sobě nález (NFR-8, test-support).
 */
export default async function globalSetup() {
  const api = await Api.create();
  try {
    const deadline = Date.now() + Number(process.env.HEALTH_TIMEOUT_MS ?? 120_000);
    let healthy = false;
    while (Date.now() < deadline) {
      try {
        const h = await api.get('/health');
        if (h.status === 200) {
          healthy = true;
          break;
        }
      } catch {
        /* server ještě neběží */
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (!healthy) throw new Error(`BLOKOVÁNO: ${API_URL}/health neodpovídá 200.`);

    const reset = await api.post('/test/reset');
    if (reset.status !== 200) {
      throw new Error(`BLOKOVÁNO: POST /test/reset vrátil ${reset.status} (je APP_ENV=test?). ${reset.text.slice(0, 300)}`);
    }

    let adminToken: string | undefined;
    let adminUserId: string | undefined;
    let adminSource = '';

    if (process.env.ADMIN_EMAIL) {
      const r = await api.post('/test/login-as', { body: { email: process.env.ADMIN_EMAIL } });
      if (r.status === 200 && r.json?.user?.isAdmin) {
        adminToken = r.json.token;
        adminUserId = r.json.user.id;
        adminSource = `ADMIN_EMAIL=${process.env.ADMIN_EMAIL}`;
      }
    } else if (process.env.ADMIN_PERSON_ID) {
      const r = await api.post('/auth/skautis-mock/login', { body: { personId: process.env.ADMIN_PERSON_ID } });
      if (r.status === 200 && r.json?.user?.isAdmin) {
        adminToken = r.json.token;
        adminUserId = r.json.user.id;
        adminSource = `ADMIN_PERSON_ID=${process.env.ADMIN_PERSON_ID}`;
      }
    } else {
      const persons = await api.get('/auth/skautis-mock/persons');
      for (const p of persons.json?.items ?? []) {
        const r = await api.post('/auth/skautis-mock/login', { body: { personId: p.personId } });
        if (r.status === 200 && r.json?.user?.isAdmin) {
          adminToken = r.json.token;
          adminUserId = r.json.user.id;
          adminSource = `skautis-mock personId=${p.personId}`;
          break;
        }
      }
    }
    if (!adminToken || !adminUserId) {
      throw new Error(
        'BLOKOVÁNO: v simulaci skautISu není osoba s isAdmin=true. ' +
          'Lze nastavit ADMIN_EMAIL nebo ADMIN_PERSON_ID (a zapsat jako odchylku do hodnocení).',
      );
    }

    const state: SetupState = { adminToken, adminUserId, adminSource, defaultEventId: DEFAULT_EVENT_ID };
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    console.log(`[setup] API ${API_URL} OK, admin: ${adminSource}`);
  } finally {
    await api.dispose();
  }
}
