import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../helpers/app';
import type { TestApp } from '../helpers/app';
import { smtpDouble } from '../helpers/smtp-double';

vi.mock('../../src/mail/socket', async () => {
  const { openDoubleSocket } = await import('../helpers/smtp-double');
  return { openSocket: openDoubleSocket };
});

const SMTP = {
  SMTP_HOST: 'smtp.teste',
  SMTP_SECURITY: 'none',
  MAIL_FROM: 'Quinvo <t@quinvo.invalid>',
};
const account = {
  name: 'Marina Duarte',
  email: 'marina@exemplo.com',
  password: 'senha-forte-123',
  role: 'cliente',
  cpf: '52998224725',
  phone: '21988887777',
};

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp(SMTP);
  await t.person().call('POST', '/api/auth/register', account);
});
afterAll(() => t.close());
beforeEach(() => {
  smtpDouble.delivered = [];
  smtpDouble.rcptCode = 250;
});

const forgot = (email = account.email) => t.person().call('POST', '/api/auth/forgot', { email });

describe('recuperação de senha por SMTP', () => {
  it('envia o link por e-mail e não devolve o token ao navegador', async () => {
    const response = await forgot();
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ ok: true });
    expect(smtpDouble.delivered).toHaveLength(1);
    const link = /redefinir\.html\?token=([0-9a-f]{64})/.exec(smtpDouble.delivered[0] ?? '');
    expect(link).not.toBeNull();
    expect(JSON.stringify(response.json)).not.toContain(link?.[1] ?? 'x');
  });

  it('e-mail sem conta responde igual e não envia nada', async () => {
    expect((await forgot('ninguem@exemplo.com')).json).toEqual({ ok: true });
    expect(smtpDouble.delivered).toHaveLength(0);
  });

  it('se o servidor SMTP recusar, a falha é visível (503), nunca "ok"', async () => {
    smtpDouble.rcptCode = 550;
    const response = await forgot();
    expect(response.status).toBe(503);
    expect(response.json.error.message).toContain('enviar o e-mail');
    expect(response.json.ok).toBeUndefined();
  });

  it('sem SMTP configurado a resposta é 503 para qualquer e-mail', async () => {
    const bare = await createTestApp();
    try {
      for (const email of [account.email, 'ninguem@exemplo.com'])
        expect((await bare.person().call('POST', '/api/auth/forgot', { email })).status).toBe(503);
    } finally {
      await bare.close();
    }
  });
});
