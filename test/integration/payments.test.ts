import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { charges, ledger, orders } from '../../src/db/schema';
import { createTestApp } from '../helpers/app';
import type { Person, TestApp } from '../helpers/app';
import { acceptedOrder, webhookBody, WEBHOOK_HEADERS } from '../helpers/fixtures';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const hook = (payload: unknown, headers: Record<string, string> = WEBHOOK_HEADERS) =>
  t.request('/api/webhooks/asaas', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
const detail = async (who: Person, id: number) =>
  (await who.call('GET', `/api/orders/${id}`)).json.order;

describe('webhook do Asaas', () => {
  it('sem token válido recusa e não altera nada', async () => {
    const { client, id } = await acceptedOrder(t);
    const externalId = (await detail(client, id)).current.externalId as string;
    expect((await hook(webhookBody(externalId), {})).status).toBe(401);
    expect((await hook(webhookBody(externalId), { 'asaas-access-token': 'errado' })).status).toBe(
      401,
    );
    expect((await detail(client, id)).state).toBe('awaiting_payment');
  });

  it('aviso repetido (mesmo id ou outro) vira um único pagamento e uma única reserva', async () => {
    const { client, id } = await acceptedOrder(t);
    const externalId = (await detail(client, id)).current.externalId as string;
    const first = webhookBody(externalId, 'evt_igual');
    expect(await (await hook(first)).json()).toEqual({ outcome: 'processed' });
    expect(await (await hook(first)).json()).toEqual({ outcome: 'duplicate' });
    expect(
      await (await hook(webhookBody(externalId, 'evt_outro', 'PAYMENT_CONFIRMED'))).json(),
    ).toEqual({ outcome: 'duplicate' });
    expect(await t.db.select().from(ledger).where(eq(ledger.orderId, id))).toHaveLength(1);
  });

  it('ignora eventos que não são pagamento e cobranças desconhecidas, sem erro', async () => {
    const { client, id } = await acceptedOrder(t);
    const externalId = (await detail(client, id)).current.externalId as string;
    expect(
      await (await hook(webhookBody(externalId, undefined, 'PAYMENT_OVERDUE'))).json(),
    ).toEqual({ outcome: 'ignored' });
    expect(await (await hook(webhookBody('pay_que_nao_existe'))).json()).toEqual({
      outcome: 'ignored',
    });
    expect((await detail(client, id)).state).toBe('awaiting_payment');
  });

  it('corpo inválido é 400', async () => {
    expect((await hook({ foo: 'bar' })).status).toBe(400);
  });

  it('pagamento depois do prazo é registrado e o pedido continua expirado', async () => {
    const { client, id } = await acceptedOrder(t);
    const externalId = (await detail(client, id)).current.externalId as string;
    await client.call('POST', `/api/demo/orders/${id}/expire`);
    expect((await detail(client, id)).state).toBe('expired');
    expect(await (await hook(webhookBody(externalId))).json()).toEqual({ outcome: 'late' });
    expect((await detail(client, id)).state).toBe('expired');
    expect(await t.db.select().from(ledger).where(eq(ledger.orderId, id))).toHaveLength(0);
  });
});

describe('expiração', () => {
  it('sem pagamento no prazo a cobrança sai e o pedido expira; dá para publicar de novo', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    const view = (await client.call('POST', `/api/demo/orders/${id}/expire`)).json.order;
    expect(view.state).toBe('expired');
    expect(view.trail.map((c: { status: string }) => c.status)).toEqual(['expired']);
    expect((await client.call('POST', `/api/orders/${id}/reopen`)).json.order.state).toBe('open');
    expect((await provider.call('POST', `/api/orders/${id}/accept`)).status).toBe(200);
  });

  it('pedido sem aceite nunca gera cobrança', async () => {
    const { client, id } = await acceptedOrder(t);
    await client.call('POST', `/api/orders/${id}/cancel`);
    expect(
      await t.db
        .select()
        .from(charges)
        .where(and(eq(charges.orderId, id), eq(charges.status, 'pending'))),
    ).toHaveLength(0);
  });
});

describe('formas de pagamento', () => {
  it('trocar para cartão cria nova cobrança e cancela a anterior, com 2 a 12 parcelas', async () => {
    const { client, id } = await acceptedOrder(t);
    expect(
      (
        await client.call('POST', `/api/orders/${id}/pay-mode`, {
          payMode: 'card',
          installments: 13,
        })
      ).status,
    ).toBe(422);
    const { json } = await client.call('POST', `/api/orders/${id}/pay-mode`, {
      payMode: 'card',
      installments: 12,
    });
    expect(json.order.current).toMatchObject({
      kind: 'card',
      installments: 12,
      amountCents: 18000,
    });
    expect(json.order.current.invoiceUrl).toContain(`app.html#/pedido/${id}`);
    expect(json.order.trail.map((c: { status: string }) => c.status)).toEqual([
      'cancelled',
      'pending',
    ]);
  });

  it('metade agora: primeira metade confirma; a segunda só é cobrada quando o cliente pede e conclui o pedido', async () => {
    const { client, provider, id } = await acceptedOrder(t, { amountCents: 42001 });
    const half = (await client.call('POST', `/api/orders/${id}/pay-mode`, { payMode: 'half' })).json
      .order;
    expect(half.current).toMatchObject({ kind: 'first_half', amountCents: 21000 });
    await hook(webhookBody(half.current.externalId));
    expect((await detail(client, id)).state).toBe('confirmed');
    expect((await provider.call('POST', `/api/orders/${id}/mark-done`)).status).toBe(409);
    expect((await client.call('POST', `/api/orders/${id}/confirm`)).status).toBe(409);

    const second = (await client.call('POST', `/api/orders/${id}/second-payment`)).json.order;
    expect(second.current).toMatchObject({ kind: 'second_half', amountCents: 21001 });
    expect(
      (await client.call('POST', `/api/orders/${id}/second-payment`)).json.order.current.id,
    ).toBe(second.current.id);
    await hook(webhookBody(second.current.externalId));
    const done = await detail(client, id);
    expect(done).toMatchObject({ state: 'completed', paidCents: 42001 });
    const entries = await t.db.select().from(ledger).where(eq(ledger.orderId, id));
    expect(
      entries.filter((e) => e.kind === 'reserve').reduce((sum, e) => sum + e.amountCents, 0),
    ).toBe(37801);
    expect(entries.find((e) => e.kind === 'release')?.amountCents).toBe(37801);
  });

  it('a forma de pagamento só muda enquanto o pagamento está aberto', async () => {
    const { client, id } = await acceptedOrder(t);
    const externalId = (await detail(client, id)).current.externalId as string;
    await hook(webhookBody(externalId));
    expect(
      (await client.call('POST', `/api/orders/${id}/pay-mode`, { payMode: 'half' })).status,
    ).toBe(409);
  });
});

describe('janela de 48 h e disputa', () => {
  async function doneOrder() {
    const ctx = await acceptedOrder(t);
    const externalId = (await detail(ctx.client, ctx.id)).current.externalId as string;
    await hook(webhookBody(externalId));
    await ctx.provider.call('POST', `/api/orders/${ctx.id}/mark-done`);
    return ctx;
  }

  it('sem disputa, 48 h depois o repasse é liberado sozinho', async () => {
    const { client, id } = await doneOrder();
    expect((await client.call('POST', `/api/demo/orders/${id}/window`)).json.order.state).toBe(
      'completed',
    );
  });

  it('com disputa aberta o repasse fica retido mesmo depois das 48 h', async () => {
    const { client, id } = await doneOrder();
    expect((await client.call('POST', `/api/orders/${id}/dispute`)).status).toBe(200);
    expect((await client.call('POST', `/api/demo/orders/${id}/window`)).json.order.state).toBe(
      'confirmed',
    );
    expect((await client.call('POST', `/api/orders/${id}/confirm`)).status).toBe(409);
    const [row] = await t.db.select().from(orders).where(eq(orders.id, id));
    expect(row?.disputedAt).not.toBeNull();
  });

  it('só quem pediu avalia, uma vez, depois de concluído', async () => {
    const { client, provider, id } = await doneOrder();
    expect(
      (await client.call('POST', `/api/orders/${id}/rating`, { stars: 5, text: 'Ótimo' })).status,
    ).toBe(409);
    await client.call('POST', `/api/orders/${id}/confirm`);
    expect((await provider.call('POST', `/api/orders/${id}/rating`, { stars: 5 })).status).toBe(
      403,
    );
    expect((await client.call('POST', `/api/orders/${id}/rating`, { stars: 6 })).status).toBe(422);
    expect(
      (await client.call('POST', `/api/orders/${id}/rating`, { stars: 5, text: 'Ótimo' })).json
        .order.rating,
    ).toEqual({ stars: 5, text: 'Ótimo' });
    expect((await client.call('POST', `/api/orders/${id}/rating`, { stars: 4 })).status).toBe(409);
  });
});
