import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { passwordResets } from '../../src/db/schema';
import { sha256Hex } from '../../src/lib/crypto';
import { createTestApp } from '../helpers/app';
import type { TestApp } from '../helpers/app';

vi.mock('../../src/mail/socket', async () => {
  const { openDoubleSocket } = await import('../helpers/smtp-double');
  return { openSocket: openDoubleSocket };
});

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp({ SMTP_HOST: 'smtp.teste', SMTP_SECURITY: 'none' });
});
afterAll(() => t.close());

const body = (email: string, extra: Record<string, unknown> = {}) => ({
  name: 'Marina Duarte',
  email,
  password: 'senha-forte-123',
  role: 'cliente',
  cpf: '52998224725',
  phone: '21988887777',
  ...extra,
});

describe('cadastro e entrada', () => {
  it('cria a conta, abre a sessão e /me devolve a pessoa sem dados sensíveis', async () => {
    const person = t.person();
    expect((await person.call('POST', '/api/auth/register', body('a@exemplo.com'))).status).toBe(
      201,
    );
    const me = await person.call('GET', '/api/auth/me');
    expect(me.json.user).toMatchObject({
      name: 'Marina Duarte',
      email: 'a@exemplo.com',
      role: 'cliente',
    });
    expect(JSON.stringify(me.json)).not.toMatch(/password|cpf|hash/i);
  });

  it('recusa e-mail repetido, CPF inválido e senha fraca com mensagem no campo certo', async () => {
    const person = t.person();
    await person.call('POST', '/api/auth/register', body('b@exemplo.com'));
    expect(
      (await t.person().call('POST', '/api/auth/register', body('b@exemplo.com'))).status,
    ).toBe(409);
    const cpf = await t
      .person()
      .call('POST', '/api/auth/register', body('c@exemplo.com', { cpf: '12345678900' }));
    expect(cpf.json.error).toMatchObject({ field: 'cpf', message: 'Esse CPF não é válido.' });
    const weak = await t
      .person()
      .call('POST', '/api/auth/register', body('d@exemplo.com', { password: 'curta' }));
    expect(weak.status).toBe(422);
  });

  it('login errado dá a mesma resposta para e-mail inexistente e senha errada', async () => {
    await t.person().call('POST', '/api/auth/register', body('e@exemplo.com'));
    const wrongPassword = await t
      .person()
      .call('POST', '/api/auth/login', { email: 'e@exemplo.com', password: 'outra-senha-1' });
    const unknown = await t.person().call('POST', '/api/auth/login', {
      email: 'nao-existe@exemplo.com',
      password: 'outra-senha-1',
    });
    expect([wrongPassword.status, unknown.status]).toEqual([401, 401]);
    expect(wrongPassword.json).toEqual(unknown.json);
  });

  it('sair encerra a sessão', async () => {
    const person = t.person();
    await person.call('POST', '/api/auth/register', body('f@exemplo.com'));
    const cookie = person.cookie;
    await person.call('POST', '/api/auth/logout');
    const again = await t.request('/api/auth/me', { headers: { cookie } });
    expect(again.status).toBe(401);
  });

  it('limita tentativas de login por IP e e-mail', async () => {
    const person = t.person();
    const statuses: number[] = [];
    for (let i = 0; i < 10; i += 1)
      statuses.push(
        (
          await person.call('POST', '/api/auth/login', {
            email: 'g@exemplo.com',
            password: 'qualquer-senha-1',
          })
        ).status,
      );
    expect(statuses.slice(0, 8).every((s) => s === 401)).toBe(true);
    expect(statuses.slice(8)).toEqual([429, 429]);
  });

  it('recusa POST vindo de outro site', async () => {
    const response = await t.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://malicioso.exemplo' },
      body: '{}',
    });
    expect(response.status).toBe(403);
  });
});

describe('recuperação de senha', () => {
  async function plantToken(email: string, token: string, expiresAt = Date.now() + 60_000) {
    const { users } = await import('../../src/db/schema');
    const { eq } = await import('drizzle-orm');
    const [user] = await t.db.select().from(users).where(eq(users.email, email));
    await t.db
      .insert(passwordResets)
      .values({ tokenHash: await sha256Hex(token), userId: user?.id ?? '', expiresAt });
  }

  it('responde igual para e-mail que existe e que não existe', async () => {
    await t.person().call('POST', '/api/auth/register', body('h@exemplo.com'));
    const known = await t.person().call('POST', '/api/auth/forgot', { email: 'h@exemplo.com' });
    const unknown = await t
      .person()
      .call('POST', '/api/auth/forgot', { email: 'ninguem@exemplo.com' });
    expect([known.status, unknown.status]).toEqual([200, 200]);
    expect(known.json).toEqual(unknown.json);
  });

  it('o link troca a senha uma única vez e derruba as sessões abertas', async () => {
    const person = t.person();
    await person.call('POST', '/api/auth/register', body('i@exemplo.com'));
    await plantToken('i@exemplo.com', 'token-de-teste-com-mais-de-vinte-caracteres');
    const reset = {
      token: 'token-de-teste-com-mais-de-vinte-caracteres',
      password: 'nova-senha-456',
    };
    expect((await t.person().call('POST', '/api/auth/reset', reset)).status).toBe(200);
    expect((await t.person().call('POST', '/api/auth/reset', reset)).status).toBe(400);
    expect((await person.call('GET', '/api/auth/me')).status).toBe(401);
    expect(
      (
        await t
          .person()
          .call('POST', '/api/auth/login', { email: 'i@exemplo.com', password: 'nova-senha-456' })
      ).status,
    ).toBe(200);
  });

  it('link vencido não funciona e senha fraca é recusada', async () => {
    await t.person().call('POST', '/api/auth/register', body('j@exemplo.com'));
    await plantToken('j@exemplo.com', 'token-vencido-com-mais-de-vinte-caracteres', Date.now() - 1);
    expect(
      (
        await t.person().call('POST', '/api/auth/reset', {
          token: 'token-vencido-com-mais-de-vinte-caracteres',
          password: 'nova-senha-456',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await t.person().call('POST', '/api/auth/reset', {
          token: 'token-vencido-com-mais-de-vinte-caracteres',
          password: 'curta',
        })
      ).status,
    ).toBe(422);
  });
});
