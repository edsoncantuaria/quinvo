import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app';
import type { TestApp } from '../helpers/app';
import { acceptedOrder, newOrderBody, publishOrder, signUp } from '../helpers/fixtures';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

describe('autorização por dono', () => {
  it('outro cliente não enxerga nem mexe no pedido (404, nunca 403)', async () => {
    const { id } = await acceptedOrder(t);
    const stranger = await signUp(t, 'cliente');
    expect((await stranger.call('GET', `/api/orders/${id}`)).status).toBe(404);
    expect((await stranger.call('POST', `/api/orders/${id}/cancel`)).status).toBe(404);
    expect(
      (await stranger.call('POST', `/api/orders/${id}/pay-mode`, { payMode: 'half' })).status,
    ).toBe(404);
    expect((await stranger.call('POST', `/api/demo/orders/${id}/pay`)).status).toBe(404);
    expect((await stranger.call('GET', '/api/orders')).json.orders).toEqual([]);
  });

  it('prestador de fora não vê pedido já aceito por outro', async () => {
    const { id } = await acceptedOrder(t);
    const other = await signUp(t, 'prestador');
    expect((await other.call('GET', `/api/orders/${id}`)).status).toBe(404);
    expect((await other.call('POST', `/api/orders/${id}/accept`)).status).toBe(404);
  });

  it('cada lado só faz o que é seu', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    expect((await provider.call('POST', `/api/orders/${id}/cancel`)).status).toBe(403);
    expect((await client.call('POST', `/api/orders/${id}/accept`)).status).toBe(403);
    expect((await client.call('POST', `/api/orders/${id}/mark-done`)).status).toBe(403);
    expect((await client.call('POST', '/api/orders', newOrderBody())).status).toBe(201);
    expect((await provider.call('POST', '/api/orders', newOrderBody())).status).toBe(403);
  });

  it('prestador não vê endereço antes do pagamento; cliente sempre vê', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    expect((await provider.call('GET', `/api/orders/${id}`)).json.order.address).toBeNull();
    expect((await client.call('GET', `/api/orders/${id}`)).json.order.address).toContain(
      'Haddock Lobo',
    );
  });

  it('carteira é só de prestador e exige sessão', async () => {
    const client = await signUp(t, 'cliente');
    expect((await client.call('GET', '/api/wallet')).status).toBe(403);
    expect((await t.person().call('GET', '/api/wallet')).status).toBe(401);
    expect((await t.person().call('GET', '/api/orders')).status).toBe(401);
  });

  it('prestador que recusou não vê mais o pedido e a lista respeita a busca', async () => {
    const client = await signUp(t, 'cliente');
    const provider = await signUp(t, 'prestador');
    const first = await publishOrder(client, { title: 'Pintar o portão' });
    const second = await publishOrder(client, { title: 'Instalar prateleira' });
    expect(
      (await provider.call('GET', '/api/orders?q=portão')).json.orders.map(
        (o: { id: number }) => o.id,
      ),
    ).toEqual([first]);
    expect((await provider.call('POST', `/api/orders/${first}/decline`)).status).toBe(200);
    expect((await provider.call('GET', `/api/orders/${first}`)).status).toBe(404);
    const open: number[] = (
      await provider.call('GET', '/api/orders?filter=abertos')
    ).json.orders.map((o: { id: number }) => o.id);
    expect(open).toContain(second);
    expect(open).not.toContain(first);
  });

  it('valida entrada: valor e data inválidos não criam pedido', async () => {
    const client = await signUp(t, 'cliente');
    expect(
      (await client.call('POST', '/api/orders', newOrderBody({ amountCents: 100 }))).json.error
        .field,
    ).toBe('amountCents');
    expect(
      (await client.call('POST', '/api/orders', newOrderBody({ scheduledAt: 1000 }))).status,
    ).toBe(422);
    expect((await client.call('POST', '/api/orders', newOrderBody({ title: '' }))).status).toBe(
      422,
    );
    expect((await client.call('GET', '/api/orders')).json.orders).toEqual([]);
  });
});

describe('dúvidas do pedido', () => {
  it('o prestador pergunta, o cliente responde, e outro prestador não vê a conversa', async () => {
    const client = await signUp(t, 'cliente');
    const asker = await signUp(t, 'prestador');
    const other = await signUp(t, 'prestador');
    const id = await publishOrder(client);
    expect((await asker.call('POST', `/api/orders/${id}/questions`, { text: 'ok' })).status).toBe(
      422,
    );
    const asked = await asker.call('POST', `/api/orders/${id}/questions`, {
      text: 'Tem elevador?',
    });
    const question = asked.json.order.questions[0];
    expect(question).toMatchObject({ mine: true, canAnswer: false });
    expect(
      (await asker.call('POST', `/api/questions/${question.id}/answer`, { text: 'eu mesmo' }))
        .status,
    ).toBe(403);
    expect(
      (await other.call('POST', `/api/questions/${question.id}/answer`, { text: 'intruso' }))
        .status,
    ).toBe(403);
    expect((await other.call('GET', `/api/orders/${id}`)).json.order.questions).toEqual([]);
    expect(
      (await client.call('POST', `/api/questions/${question.id}/answer`, { text: 'Sim, tem.' }))
        .status,
    ).toBe(200);
    expect(
      (await client.call('POST', `/api/questions/${question.id}/answer`, { text: 'de novo' }))
        .status,
    ).toBe(409);
    expect((await asker.call('GET', `/api/orders/${id}`)).json.order.questions[0].answer).toBe(
      'Sim, tem.',
    );
  });
});

describe('modo demonstração', () => {
  it('as simulações não existem fora do modo demonstração', async () => {
    const closed = await createTestApp({ DEMO_MODE: '' });
    try {
      const { client, id } = await acceptedOrder(closed);
      expect((await client.call('POST', `/api/demo/orders/${id}/pay`)).status).toBe(404);
    } finally {
      await closed.close();
    }
  });
});

describe('configuração entregue ao front', () => {
  it.each([
    [undefined, null],
    ['  ', null],
    ['atendimento@exemplo.com', 'atendimento@exemplo.com'],
  ])('SUPPORT_EMAIL %j vira %j', async (value, expected) => {
    const app = await createTestApp({ SUPPORT_EMAIL: value });
    try {
      const { client } = await acceptedOrder(app);
      expect((await client.call('GET', '/api/auth/me')).json.config.supportEmail).toBe(expected);
    } finally {
      await app.close();
    }
  });
});
