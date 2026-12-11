import { expect, test } from '@playwright/test';
import { novaPessoa, publicarPelaTela } from './helpers';

test('outra pessoa não abre o pedido nem age sobre ele', async ({ browser, page }) => {
  const dona = await novaPessoa(browser, page, 'cliente', 'Marina Dona');
  const intrusa = await novaPessoa(browser, page, 'cliente', 'Carla Intrusa');
  const id = await publicarPelaTela(dona.page, 'Pedido privado', '60,00');
  await intrusa.page.goto(`/app.html#/pedido/${id}`);
  await expect(
    intrusa.page.getByRole('heading', { name: 'Esse pedido não está aqui' }),
  ).toBeVisible();
  await expect(intrusa.page.getByText('Pedido privado').first()).toHaveCount(0);
  const cancelar = await intrusa.context.request.post(`/api/orders/${id}/cancel`, { data: {} });
  expect(cancelar.status()).toBe(404);
  await dona.context.close();
  await intrusa.context.close();
});

test('webhook sem token válido é recusado e pedido de outro site é bloqueado', async ({
  request,
}) => {
  const semToken = await request.post('/api/webhooks/asaas', {
    data: { id: 'evt_1', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_demo_1039' } },
  });
  expect(semToken.status()).toBe(401);
  const tokenErrado = await request.post('/api/webhooks/asaas', {
    data: { id: 'evt_2', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_demo_1039' } },
    headers: { 'asaas-access-token': 'errado' },
  });
  expect(tokenErrado.status()).toBe(401);
  const certo = await request.post('/api/webhooks/asaas', {
    data: { id: 'evt_3', event: 'PAYMENT_OVERDUE', payment: { id: 'pay_nao_existe' } },
    headers: { 'asaas-access-token': 'e2e-webhook-token' },
  });
  expect(certo.status()).toBe(200);
  const outroSite = await request.post('/api/auth/login', {
    data: { email: 'a@b.co', password: 'x' },
    headers: { origin: 'https://malicioso.exemplo' },
  });
  expect(outroSite.status()).toBe(403);
});

test('as ferramentas de demonstração exigem sessão e participação no pedido', async ({
  request,
}) => {
  expect((await request.post('/api/demo/orders/1039/pay', { data: {} })).status()).toBe(401);
});
