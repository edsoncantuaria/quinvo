import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app';
import type { TestApp } from '../helpers/app';
import {
  acceptedOrder,
  newOrderBody,
  publishOrder,
  signUp,
  webhookBody,
  WEBHOOK_HEADERS,
} from '../helpers/fixtures';

const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

describe('remarcação de dia e hora', () => {
  it('com o pedido aberto, quem pediu muda a data direto, sem cobrança e sem proposta', async () => {
    const client = await signUp(t, 'cliente');
    const id = await publishOrder(client);
    const nova = newOrderBody().scheduledAt + 3 * 24 * 60 * 60 * 1000;
    const { json } = await client.call('POST', `/api/orders/${id}/reschedule`, {
      scheduledAt: nova,
    });
    expect(json.order.scheduledAt).toBe(nova);
    expect(json.order.scheduledProposedAt).toBeNull();
    expect(json.order.current).toBeNull();
  });

  it('depois do pagamento, a proposta precisa do aceite do prestador', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    const externalId = (await client.call('GET', `/api/orders/${id}`)).json.order.current
      .externalId as string;
    await t.request('/api/webhooks/asaas', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...WEBHOOK_HEADERS },
      body: JSON.stringify(webhookBody(externalId)),
    });
    const nova = newOrderBody().scheduledAt + 5 * 24 * 60 * 60 * 1000;
    const proposta = await client.call('POST', `/api/orders/${id}/reschedule`, {
      scheduledAt: nova,
    });
    expect(proposta.json.order.scheduledAt).not.toBe(nova);
    expect(proposta.json.order.scheduledProposedAt).toBe(nova);

    // Enquanto a proposta está pendente, não nasce outra.
    const segunda = await client.call('POST', `/api/orders/${id}/reschedule`, {
      scheduledAt: nova + 1000,
    });
    expect(segunda.status).toBe(409);

    const aceite = await provider.call('POST', `/api/orders/${id}/reschedule-accept`);
    expect(aceite.json.order.scheduledAt).toBe(nova);
    expect(aceite.json.order.scheduledProposedAt).toBeNull();
  });

  it('o prestador pode manter a data atual e a proposta sai do ar', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    const externalId = (await client.call('GET', `/api/orders/${id}`)).json.order.current
      .externalId as string;
    await t.request('/api/webhooks/asaas', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...WEBHOOK_HEADERS },
      body: JSON.stringify(webhookBody(externalId)),
    });
    const original = (await client.call('GET', `/api/orders/${id}`)).json.order
      .scheduledAt as number;
    await client.call('POST', `/api/orders/${id}/reschedule`, {
      scheduledAt: original + 60_000,
    });
    const mantida = await provider.call('POST', `/api/orders/${id}/reschedule-decline`);
    expect(mantida.json.order.scheduledAt).toBe(original);
    expect(mantida.json.order.scheduledProposedAt).toBeNull();
  });

  it('só quem pediu propõe, só o prestador responde, e dia passado é recusado', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    expect(
      (
        await provider.call('POST', `/api/orders/${id}/reschedule`, {
          scheduledAt: newOrderBody().scheduledAt,
        })
      ).status,
    ).toBe(403);
    const resposta = await client.call('POST', `/api/orders/${id}/reschedule-accept`);
    expect(resposta.status).toBe(403);
    const passada = await client.call('POST', `/api/orders/${id}/reschedule`, {
      scheduledAt: Date.now() - 1000,
    });
    expect(passada.status).toBe(422);
  });
});

describe('perfil público do prestador', () => {
  it('prestador salva ofício, apresentação e foto; aparecem para o cliente no pedido aceito', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    const salvo = await provider.call('POST', '/api/account/perfil', {
      oficio: 'Montador de móveis',
      bio: 'Com ferramenta própria.',
      foto: FOTO,
    });
    expect(salvo.json).toEqual({ ok: true });
    const eu = await provider.call('GET', '/api/auth/me');
    expect(eu.json.user).toMatchObject({ oficio: 'Montador de móveis', foto: FOTO });
    const visto = await client.call('GET', `/api/orders/${id}`);
    expect(visto.json.order.counterpart).toMatchObject({
      oficio: 'Montador de móveis',
      bio: 'Com ferramenta própria.',
      foto: FOTO,
    });
  });

  it('cliente não tem perfil público e foto inválida é recusada', async () => {
    const cliente = await signUp(t, 'cliente');
    expect(
      (await cliente.call('POST', '/api/account/perfil', { oficio: 'X', bio: '', foto: null }))
        .status,
    ).toBe(403);
    const prestador = await signUp(t, 'prestador');
    const invalido = await prestador.call('POST', '/api/account/perfil', {
      oficio: 'Pintor',
      bio: '',
      foto: 'data:image/gif;base64,R0lGODlhAQABAAAAADs=',
    });
    expect(invalido.status).toBe(422);
  });
});

describe('exportação dos próprios dados', () => {
  it('devolve JSON anexado com só os pedidos do próprio escopo', async () => {
    const { client, provider, id } = await acceptedOrder(t);
    const outro = await signUp(t, 'cliente');
    await publishOrder(outro);
    const resposta = await t.request('/api/account/export', {
      headers: { cookie: client.cookie },
    });
    expect(resposta.status).toBe(200);
    const texto = await resposta.text();
    const corpo = JSON.parse(texto);
    expect(corpo.conta).toMatchObject({ papel: 'cliente' });
    expect(corpo.pedidos.map((p: { id: number }) => p.id)).toContain(id);
    expect(corpo.pedidos.some((p: { id: number }) => p.id !== id)).toBe(false);
    expect(resposta.headers.get('content-disposition')).toContain('.json');

    const doPrestador = await t.request('/api/account/export', {
      headers: { cookie: provider.cookie },
    });
    const corpoPrestador = JSON.parse(await doPrestador.text());
    expect(corpoPrestador.conta.papel).toBe('prestador');
    expect(Array.isArray(corpoPrestador.lancamentos)).toBe(true);
  });
});
