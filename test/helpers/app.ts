import { readdirSync, readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';
import { app } from '../../src/index';
import type { Env } from '../../src/env';
import { getDb } from '../../src/db/client';

const DIR = new URL('../../migrations/', import.meta.url);
const MIGRATION = readdirSync(DIR)
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .map((file) => readFileSync(new URL(file, DIR), 'utf8'))
  .join('\n');

export interface TestApp {
  env: Env;
  db: ReturnType<typeof getDb>;
  close: () => Promise<void>;
  /** Uma "pessoa" com a própria sessão (cookie). */
  person: () => Person;
  request: (path: string, init?: RequestInit) => Promise<Response>;
}

export interface Person {
  cookie: string;
  call: (
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
  ) => Promise<{ status: number; json: Record<string, any> }>;
}

/** O app real em cima de um D1 em memória (Miniflare) com as migrations reais aplicadas. */
export async function createTestApp(overrides: Partial<Env> = {}): Promise<TestApp> {
  const mf = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response("ok"); } }',
    d1Databases: { DB: crypto.randomUUID() },
  });
  const d1 = (await mf.getD1Database('DB')) as unknown as D1Database;
  for (const statement of MIGRATION.split(/;\s*\n/))
    if (statement.trim()) await d1.prepare(statement).run();
  const env = {
    DB: d1,
    ASSETS: { fetch: async () => new Response('asset') },
    APP_URL: 'http://localhost:18795',
    PAYMENT_PROVIDER: 'stub',
    ALLOW_TEST_DOUBLES: '1',
    DEMO_MODE: '1',
    ASAAS_WEBHOOK_TOKEN: 'token-do-teste',
    MAIL_FROM: 'Tandem <teste@tandem.exemplo>',
    ...overrides,
  } as Env;
  const request = (path: string, init?: RequestInit) =>
    Promise.resolve(app.fetch(new Request(`http://localhost:18795${path}`, init), env));
  let people = 0;
  const person = (): Person => {
    people += 1;
    const ip = `10.0.${Math.floor(people / 250)}.${people % 250}`;
    const self: Person = {
      cookie: '',
      async call(method, path, body, headers = {}) {
        const response = await request(path, {
          method,
          headers: {
            'content-type': 'application/json',
            origin: 'http://localhost:18795',
            'cf-connecting-ip': ip,
            cookie: self.cookie,
            ...headers,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const setCookie = response.headers.get('set-cookie');
        if (setCookie?.includes('tandem_sid=')) self.cookie = setCookie.split(';')[0] ?? '';
        return {
          status: response.status,
          json: (await response.json().catch(() => ({}))) as Record<string, any>,
        };
      },
    };
    return self;
  };
  return { env, db: getDb(d1), close: () => mf.dispose(), person, request };
}
