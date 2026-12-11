import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app';
import type { TestApp } from '../helpers/app';
import {
  acceptedOrder,
  publishOrder,
  signUp,
  webhookBody,
  WEBHOOK_HEADERS,
} from '../helpers/fixtures';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

describe('pedido de ponta a ponta (Pix integral)', () => {
  it('não existe cobrança antes do aceite', async () => {
    const client = await signUp(t, 'cliente');
    const id = await publishOrder(client);
    const { json } = await client.call('GET', `/api/orders/${id}`);
    expect(json.order.state).toBe('open');
    expect(json.order.current).toBeNull();
    expect(json.order.trail).toEqual([]);
  });

  it('o aceite gera o Pix e o pagamento confirma o pedido com split de 90/10', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    const afterAccept = await client.call('GET', `/api/orders/${id}`);
    expect(afterAccept.json.order.state).toBe('awaiting_payment');
    expect(afterAccept.json.order.current.pixPayload).toContain('NAO-PAGAVEL');
    expect(afterAccept.json.order.split).toEqual({ providerCents: 16200, feeCents: 1800 });

    const externalId = afterAccept.json.order.current.externalId as string;
    const paid = await t.request('/api/webhooks/asaas', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...WEBHOOK_HEADERS },
      body: JSON.stringify(webhookBody(externalId)),
    });
    expect(await paid.json()).toEqual({ outcome: 'processed' });

    const confirmed = await client.call('GET', `/api/orders/${id}`);
    expect(confirmed.json.order.state).toBe('confirmed');
    expect(confirmed.json.order.paidCents).toBe(18000);

    expect((await provider.call('POST', `/api/orders/${id}/mark-done`)).status).toBe(200);
    expect((await client.call('POST', `/api/orders/${id}/confirm`)).json.order.state).toBe(
      'completed',
    );

    const wallet = await provider.call('GET', '/api/wallet');
    expect(wallet.json.wallet).toMatchObject({ releasedCents: 16200, reservedCents: 0 });
  });

  it('só um prestador consegue aceitar o mesmo pedido', async () => {
    const client = await signUp(t, 'cliente');
    const first = await signUp(t, 'prestador');
    const second = await signUp(t, 'prestador');
    const id = await publishOrder(client);
    const results = await Promise.all([
      first.call('POST', `/api/orders/${id}/accept`),
      second.call('POST', `/api/orders/${id}/accept`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('cancelar antes do pagamento remove a cobrança e não deixa nada pendente', async () => {
    const { client, id } = await acceptedOrder(t);
    const { json } = await client.call('POST', `/api/orders/${id}/cancel`);
    expect(json.order.state).toBe('cancelled');
    expect(json.order.current).toBeNull();
    expect(json.order.trail.map((c: { status: string }) => c.status)).toEqual(['cancelled']);
  });

  it('cliente não confirma serviço que ninguém marcou como feito', async () => {
    const { client, id } = await acceptedOrder(t);
    const externalId = (await client.call('GET', `/api/orders/${id}`)).json.order.current
      .externalId as string;
    await t.request('/api/webhooks/asaas', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...WEBHOOK_HEADERS },
      body: JSON.stringify(webhookBody(externalId)),
    });
    expect((await client.call('POST', `/api/orders/${id}/confirm`)).status).toBe(409);
  });
});
