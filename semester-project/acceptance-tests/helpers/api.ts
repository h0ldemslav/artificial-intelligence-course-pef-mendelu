import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { API_URL } from './env';

export interface Res<T = any> {
  status: number;
  json: T;
  text: string;
  headers: Record<string, string>;
  ms: number;
}

type Query = Record<string, string | number | boolean | null | undefined | (string | number)[]>;

export interface CallOpts {
  token?: string | null;
  body?: unknown;
  query?: Query;
}

function qs(query?: Query): string {
  if (!query) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) v.forEach((x) => p.append(k, String(x)));
    else p.append(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Tenký klient nad REST API. Cesty se zadávají bez /api/v1, např. `/events/{id}`. */
export class Api {
  private ctx: APIRequestContext;
  private constructor(ctx: APIRequestContext) {
    this.ctx = ctx;
  }

  static async create(): Promise<Api> {
    const ctx = await pwRequest.newContext({ ignoreHTTPSErrors: true });
    return new Api(ctx);
  }

  async dispose() {
    await this.ctx.dispose();
  }

  async call<T = any>(method: string, path: string, opts: CallOpts = {}): Promise<Res<T>> {
    const headers: Record<string, string> = { Accept: 'application/json, application/problem+json, text/csv' };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    const started = Date.now();
    const r = await this.ctx.fetch(`${API_URL}${path}${qs(opts.query)}`, {
      method,
      headers,
      data: opts.body === undefined ? undefined : opts.body,
      failOnStatusCode: false,
      timeout: 60_000,
    });
    const ms = Date.now() - started;
    const buf = await r.body();
    const text = buf.toString('utf-8');
    let json: any = undefined;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }
    return { status: r.status(), json, text, headers: r.headers(), ms };
  }

  get<T = any>(path: string, opts?: CallOpts) {
    return this.call<T>('GET', path, opts);
  }
  post<T = any>(path: string, opts?: CallOpts) {
    return this.call<T>('POST', path, opts);
  }
  patch<T = any>(path: string, opts?: CallOpts) {
    return this.call<T>('PATCH', path, opts);
  }
  put<T = any>(path: string, opts?: CallOpts) {
    return this.call<T>('PUT', path, opts);
  }
  delete<T = any>(path: string, opts?: CallOpts) {
    return this.call<T>('DELETE', path, opts);
  }

  /** Vrátí surové tělo odpovědi jako Buffer (pro kontrolu BOM u CSV). */
  async raw(method: string, path: string, opts: CallOpts = {}) {
    const headers: Record<string, string> = {};
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    const r = await this.ctx.fetch(`${API_URL}${path}${qs(opts.query)}`, {
      method,
      headers,
      data: opts.body,
      failOnStatusCode: false,
    });
    return { status: r.status(), headers: r.headers(), body: await r.body() };
  }
}
