import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../helpers/app';
import type { TestApp } from '../helpers/app';
import { publishOrder, signUp } from '../helpers/fixtures';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp({
    PAYMENT_PROVIDER: 'asaas',
    ASAAS_API_KEY: 'chave-de-teste',
    ASAAS_API_BASE: 'https://asaas.invalido/v3',
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('provedor indisponível', () => {
  it('se o Pix não puder ser gerado, o pedido volta a ficar aberto e nada é cobrado', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(JSON.stringify({ errors: [{ description: 'indisponível' }] }), {
          status: 503,
        }),
    );
    const client = await signUp(t, 'cliente');
    const provider = await signUp(t, 'prestador');
    const id = await publishOrder(client);
    const accepted = await provider.call('POST', `/api/orders/${id}/accept`);
    expect(accepted.status).toBe(502);
    expect(accepted.json.error.message).toContain('Nada foi cobrado');
    const view = (await client.call('GET', `/api/orders/${id}`)).json.order;
    expect(view).toMatchObject({ state: 'open', current: null, trail: [] });
    expect(JSON.stringify(accepted.json)).not.toContain('chave-de-teste');
  });

  it('sem chave configurada responde 503 em vez de quebrar', async () => {
    const bare = await createTestApp({ PAYMENT_PROVIDER: 'asaas' });
    try {
      const client = await signUp(bare, 'cliente');
      expect((await client.call('GET', '/api/orders')).status).toBe(503);
    } finally {
      await bare.close();
    }
  });
});
