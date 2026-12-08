import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const API_URL = (process.env.API_URL ?? 'http://localhost:8080/api/v1').replace(/\/$/, '');
export const DEFAULT_EVENT_ID = '11111111-1111-4111-8111-111111111111';
export const STATE_FILE = join(process.cwd(), '.state', 'setup.json');

export interface SetupState {
  adminToken: string;
  adminUserId: string;
  adminSource: string;
  defaultEventId: string;
}

export function loadState(): SetupState {
  return JSON.parse(readFileSync(STATE_FILE, 'utf-8'));
}
