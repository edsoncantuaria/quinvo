import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../src/env';
import { AsaasPaymentProvider } from '../../src/payments/asaas';
import { getPaymentProvider } from '../../src/payments';
import { PaymentProviderError } from '../../src/payments/provider';
import { StubPaymentProvider } from '../../src/payments/stub';
import { buildMessage, sendViaSmtp } from '../../src/mail/smtp';
import type { SmtpConnection } from '../../src/mail/smtp';

afterEach(() => vi.unstubAllGlobals());

const spec = {
  kind: 'full',
  amountCents: 18000,
  providerCents: 16200,
  feeCents: 1800,
  installments: 1,
} as const;
const request = {
  chargeId: 'c1',
  orderId: 7,
  description: 'Quinvo · pedido 7',
  customerId: 'cus_1',
  walletId: 'wal_1',
  spec,
  dueAt: Date.UTC(2026, 11, 10, 12),
};

function stubFetch(responses: { status?: number; body: unknown }[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift() ?? { body: {} };
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200 });
  });
  return calls;
}

describe('Asaas', () => {
  it('cria a cobrança Pix com split fixo para a subconta e busca o QR', async () => {
    const calls = stubFetch([
      { body: { id: 'pay_1' } },
      { body: { encodedImage: 'AAA', payload: '000201...' } },
    ]);
    const charge = await new AsaasPaymentProvider(
      'https://api-sandbox.asaas.com/v3',
      'chave',
    ).createCharge(request);
    expect(charge).toEqual({
      externalId: 'pay_1',
      pixPayload: '000201...',
      qrImage: 'data:image/png;base64,AAA',
      invoiceUrl: null,
    });
    const sent = JSON.parse(String(calls[0]?.init.body));
    expect(sent).toMatchObject({
      customer: 'cus_1',
      billingType: 'PIX',
      value: 180,
      dueDate: '2026-12-10',
      externalReference: 'c1',
      split: [{ walletId: 'wal_1', fixedValue: 162 }],
    });
    expect((calls[0]?.init.headers as Record<string, string>).access_token).toBe('chave');
  });

  it('cartão parcelado vai com installmentCount e split sobre o total', async () => {
    const calls = stubFetch([
      { body: { id: 'pay_9', installment: 'ins_9', invoiceUrl: 'https://asaas.exemplo/i/9' } },
    ]);
    const charge = await new AsaasPaymentProvider('https://x', 'k').createCharge({
      ...request,
      spec: { ...spec, kind: 'card', installments: 12 },
    });
    expect(charge).toMatchObject({ externalId: 'ins_9', invoiceUrl: 'https://asaas.exemplo/i/9' });
    expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({
      billingType: 'UNDEFINED',
      installmentCount: 12,
      totalValue: 180,
      split: [{ totalFixedValue: 162 }],
    });
  });

  it('traduz recusa do Asaas em erro seguro, sem vazar a chave', async () => {
    stubFetch([{ status: 400, body: { errors: [{ description: 'CPF inválido' }] } }]);
    const failure = new AsaasPaymentProvider('https://x', 'segredo').createCharge(request);
    await expect(failure).rejects.toThrow(PaymentProviderError);
    await expect(failure).rejects.toThrow('CPF inválido');
    await expect(failure).rejects.not.toThrow('segredo');
  });

  it('falha de rede também vira erro do provedor', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed');
    });
    await expect(new AsaasPaymentProvider('https://x', 'k').cancelCharge('pay_1')).rejects.toThrow(
      PaymentProviderError,
    );
  });

  it('remove parcelamento pelo endpoint de installments', async () => {
    const calls = stubFetch([{ body: {} }, { body: {} }]);
    const provider = new AsaasPaymentProvider('https://x', 'k');
    await provider.cancelCharge('ins_1');
    await provider.cancelCharge('pay_1');
    expect(calls.map((c) => c.url)).toEqual([
      'https://x/installments/ins_1',
      'https://x/payments/pay_1',
    ]);
  });
});

describe('provedor simulado', () => {
  it('devolve um copia-e-cola que não é pagável', async () => {
    const charge = await new StubPaymentProvider('http://app').createCharge(request);
    expect(charge.pixPayload).toBe('QUINVO-DEMONSTRACAO-7-FULL-NAO-PAGAVEL');
    expect(charge.externalId).toMatch(/^pay_demo_/);
  });
});

function scriptedConnection(replies: string[]): { connection: SmtpConnection; written: string[] } {
  const written: string[] = [];
  const queue = [...replies];
  const connection: SmtpConnection = {
    readLine: async () => queue.shift() ?? '421 sem resposta',
    write: async (text) => {
      written.push(text);
    },
    startTls: () => connection,
    close: async () => undefined,
  };
  return { connection, written };
}

describe('cliente SMTP', () => {
  const message = {
    from: 'Quinvo <nao-responda@quinvo.exemplo>',
    to: 'marina@exemplo.com',
    subject: 'Redefinir a senha',
    text: 'Olá, Marina.\nLink: https://x',
  };

  it('conversa na ordem certa com STARTTLS e AUTH LOGIN', async () => {
    const { connection, written } = scriptedConnection([
      '220 pronto',
      '250-smtp',
      '250 STARTTLS',
      '220 vai',
      '250 smtp',
      '334 VXNlcg==',
      '334 UGFzcw==',
      '235 ok',
      '250 ok',
      '250 ok',
      '354 manda',
      '250 aceito',
      '221 tchau',
    ]);
    await sendViaSmtp(connection, message, {
      host: 'smtp.exemplo.com',
      startTls: true,
      auth: { user: 'u', password: 'p' },
    });
    const commands = written.map((line) => line.split('\r\n')[0]);
    expect(commands).toEqual([
      'EHLO smtp.exemplo.com',
      'STARTTLS',
      'EHLO smtp.exemplo.com',
      'AUTH LOGIN',
      btoa('u'),
      btoa('p'),
      'MAIL FROM:<nao-responda@quinvo.exemplo>',
      'RCPT TO:<marina@exemplo.com>',
      'DATA',
      expect.stringContaining('From: Quinvo'),
      'QUIT',
    ]);
  });

  it('para no primeiro erro do servidor', async () => {
    const { connection } = scriptedConnection(['220 pronto', '250 ok', '550 sem relay']);
    await expect(
      sendViaSmtp(connection, message, { host: 'h', startTls: false, auth: null }),
    ).rejects.toThrow('SMTP esperava 250 e recebeu: 550 sem relay');
  });

  it('monta a mensagem em UTF-8 com assunto codificado e corpo em base64', () => {
    const raw = buildMessage(message, 'quinvo.exemplo');
    expect(raw).toContain(`Subject: =?UTF-8?B?${btoa('Redefinir a senha')}?=`);
    expect(raw).toContain('Content-Transfer-Encoding: base64');
    expect(raw).not.toContain('Olá');
  });
});

describe('escolha do provedor por ambiente', () => {
  const base = { APP_URL: 'https://quinvo.exemplo' } as Env;

  it('o padrão é o Asaas de produção; sem chave, erro claro', () => {
    expect(() => getPaymentProvider(base)).toThrow('ASAAS_API_KEY');
  });

  it('chama a API de produção do Asaas, e só vai ao sandbox por URL explícita', async () => {
    const calls = stubFetch([{ body: { id: 'cus_1' } }, { body: { id: 'cus_2' } }]);
    const payer = { name: 'A', email: 'a@x.com', cpf: '52998224725', phone: '21988887777' };
    await getPaymentProvider({ ...base, ASAAS_API_KEY: 'k' }).createCustomer(payer);
    await getPaymentProvider({
      ...base,
      ASAAS_API_KEY: 'k',
      ASAAS_API_BASE: 'https://api-sandbox.asaas.com/v3',
    }).createCustomer(payer);
    expect(calls.map((c) => c.url)).toEqual([
      'https://api.asaas.com/v3/customers',
      'https://api-sandbox.asaas.com/v3/customers',
    ]);
  });

  it('o provedor simulado só existe com ALLOW_TEST_DOUBLES=1', () => {
    const stub = { ...base, PAYMENT_PROVIDER: 'stub' };
    expect(() => getPaymentProvider(stub)).toThrow('só é aceito em testes');
    expect(getPaymentProvider({ ...stub, ALLOW_TEST_DOUBLES: '1' }).name).toBe('stub');
  });

  it('nome de provedor desconhecido não cai em silêncio no padrão', () => {
    expect(() =>
      getPaymentProvider({ ...base, PAYMENT_PROVIDER: 'x', ASAAS_API_KEY: 'k' }),
    ).toThrow('não existe');
  });
});
