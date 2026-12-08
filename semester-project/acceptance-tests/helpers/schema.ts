import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';
import { expect } from '@playwright/test';

const doc = parse(readFileSync(join(process.cwd(), 'spec', 'openAPI.yaml'), 'utf-8'));
const ajv = new (Ajv2020 as any)({ strict: false, allErrors: true });
(addFormats as any)(ajv);
ajv.addSchema(doc, 'openapi');

const esc = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');

/** Schéma komponenty, např. `Registration`. */
export const component = (name: string) => ({ $ref: `openapi#/components/schemas/${name}` });

/** Schéma odpovědi operace z openAPI.yaml (cesta bez /api/v1). */
export function responseSchema(path: string, method: string, status: number, type = 'application/json') {
  const op = doc.paths?.[path]?.[method.toLowerCase()];
  if (!op) throw new Error(`V openAPI.yaml chybí ${method} ${path}`);
  let resp = op.responses?.[String(status)];
  if (resp?.$ref) {
    const name = resp.$ref.split('/').pop();
    return { $ref: `openapi#/components/responses/${name}/content/${esc('application/problem+json')}/schema` };
  }
  if (!resp?.content?.[type]) throw new Error(`V openAPI.yaml chybí ${method} ${path} ${status} ${type}`);
  return { $ref: `openapi#/paths/${esc(path)}/${method.toLowerCase()}/responses/${status}/content/${esc(type)}/schema` };
}

export function expectSchema(body: unknown, schema: object, label: string) {
  const validate = ajv.compile(schema);
  const ok = validate(body);
  const errs = (validate.errors ?? []).slice(0, 8).map((e: any) => `${e.instancePath || '/'} ${e.message}`).join('; ');
  expect(ok, `${label} neodpovídá openAPI.yaml: ${errs}`).toBe(true);
}
