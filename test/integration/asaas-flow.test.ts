import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../helpers/app';
import type { TestApp } from '../helpers/app';
import { acceptedOrder, WEBHOOK_HEADERS } from '../helpers/fixtures';

/** O cliente real do Asaas contra um Asaas de mentira (fetch), do aceite ao webhook. */
interface Call {
  method: string;
  url: string;
  body: Record<string, any>;
}
const calls: Call[] = [];
let sequence = 0;

function fakeAsaas() {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) : {};
    calls.push({ method: init.method ?? 'GET', url, body });
    sequence += 1;
    let reply: unknown = {};
    if (url.endsWith('/customers')) reply = { id: `cus_${sequence}` };
    else if (url.endsWith('/accounts')) reply = { walletId: `wal_${sequence}` };
    else if (url.endsWith('/pixQrCode'))
      reply = { encodedImage: 'AAA', payload: `000201${sequence}` };
    else if (url.endsWith('/payments') && body.installmentCount)
      reply = {
        id: `pay_${sequence}`,
        installment: `ins_${sequence}`,
        invoiceUrl: 'https://asaas.exemplo/i',
      };
    else if (url.endsWith('/payments')) reply = { id: `pay_${sequence}` };
    return new Response(JSON.stringify(reply), { status: 200 });
  });
}

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp({
    PAYMENT_PROVIDER: 'asaas',
    ALLOW_TEST_DOUBLES: '',
    DEMO_MODE: '',
    ASAAS_API_KEY: 'chave-de-teste',
  });
});
afterAll(() => t.close());
afterEach(() => {
  vi.unstubAllGlobals();
  calls.length = 0;
});

const hook = (payment: Record<string, unknown>, event = 'PAYMENT_RECEIVED') =>
  t.request('/api/webhooks/asaas', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...WEBHOOK_HEADERS },
    body: JSON.stringify({ id: `evt_${crypto.randomUUID()}`, event, payment }),
  });
const outcome = async (response: Response) =>
  ((await response.json()) as { outcome: string }).outcome;
const view = async (
  who: { call: (m: string, p: string) => Promise<{ json: Record<string, any> }> },
  id: number,
) => (await who.call('GET', `/api/orders/${id}`)).json.order;

describe('Asaas de ponta a ponta', () => {
  it('Pix integral: cobra na API de produção com split e o webhook confirma o pedido', async () => {
    fakeAsaas();
    const { client, id } = await acceptedOrder(t);
    const charge = calls.find((c) => c.url.endsWith('/payments'));
    expect(charge?.url).toBe('https://api.asaas.com/v3/payments');
    expect(charge?.body).toMatchObject({
      billingType: 'PIX',
      value: 180,
      split: [{ fixedValue: 162 }],
    });
    const current = (await view(client, id)).current;
    expect(current.pixPayload).toMatch(/^000201/);
    expect(await outcome(await hook({ id: current.externalId }))).toBe('processed');
    expect((await view(client, id)).state).toBe('confirmed');
  });

  it('metade agora: duas cobranças Pix, cada uma com o seu split, e a segunda conclui o pedido', async () => {
    fakeAsaas();
    const { client, id } = await acceptedOrder(t, { amountCents: 42001 });
    const half = (await client.call('POST', `/api/orders/${id}/pay-mode`, { payMode: 'half' })).json
      .order;
    await hook({ id: half.current.externalId });
    const second = (await client.call('POST', `/api/orders/${id}/second-payment`)).json.order;
    expect(second.current).toMatchObject({ kind: 'second_half', amountCents: 21001 });
    expect(await outcome(await hook({ id: second.current.externalId }))).toBe('processed');
    expect(await view(client, id)).toMatchObject({ state: 'completed', paidCents: 42001 });
    const values = calls.filter((c) => c.body.value).map((c) => c.body.value);
    expect(values.slice(-2)).toEqual([210, 210.01]);
  });

  it('cartão em 12x: um parcelamento, confirmado pelo webhook de qualquer parcela, uma vez só', async () => {
    fakeAsaas();
    const { client, id } = await acceptedOrder(t);
    const card = (
      await client.call('POST', `/api/orders/${id}/pay-mode`, { payMode: 'card', installments: 12 })
    ).json.order.current;
    const sent = calls.filter((c) => c.url.endsWith('/payments')).at(-1)?.body;
    expect(sent).toMatchObject({
      installmentCount: 12,
      totalValue: 180,
      split: [{ totalFixedValue: 162 }],
    });
    expect(card.externalId).toMatch(/^ins_/);
    const first = await hook(
      { id: 'pay_da_parcela_1', installment: card.externalId },
      'PAYMENT_CONFIRMED',
    );
    expect(await outcome(first)).toBe('processed');
    const next = await hook(
      { id: 'pay_da_parcela_2', installment: card.externalId },
      'PAYMENT_CONFIRMED',
    );
    expect(await outcome(next)).toBe('duplicate');
    expect((await view(client, id)).state).toBe('confirmed');
  });
});

describe('webhook sem token configurado', () => {
  it('fica fechado com 503, não aceita nem o cabeçalho vazio', async () => {
    const open = await createTestApp({ ASAAS_WEBHOOK_TOKEN: '' });
    try {
      for (const headers of [{}, { 'asaas-access-token': '' }, WEBHOOK_HEADERS]) {
        const response = await open.request('/api/webhooks/asaas', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...headers },
          body: JSON.stringify({ id: 'e', event: 'PAYMENT_RECEIVED', payment: { id: 'p' } }),
        });
        expect(response.status).toBe(503);
      }
    } finally {
      await open.close();
    }
  });
});
