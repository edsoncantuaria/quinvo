import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { amanhaBr, novaPessoa, publicarPelaTela, SENHA, URL_WEBHOOK } from './helpers';

const TOKEN_WEBHOOK = 'e2e-webhook-token';
const FOTO_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

async function dadosDoPedido(page: Page, id: number) {
  return page.evaluate(async (pedidoId) => {
    const resposta = await fetch(`/api/orders/${pedidoId}`, { credentials: 'include' });
    return (await resposta.json()) as {
      order: {
        state: string;
        paidCents: number;
        current: { externalId: string } | null;
        can: Record<string, boolean>;
      };
    };
  }, id);
}

async function abrirPelaLista(page: Page, id: number, termo: string) {
  await page.goto('/app.html#/pedidos');
  await page.locator('#busca').fill(termo);
  await page.locator(`a[href="#/pedido/${id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`#/pedido/${id}`));
}

test('jornada dado criado: perfil com foto → busca → pedido → aceite → Pix só depois → metade → remarca → recibo → carteira → exportação → relogin', async ({
  browser,
  page,
}) => {
  test.setTimeout(150_000);
  const cliente = await novaPessoa(browser, page, 'cliente', 'Tania Jornada');
  const prestador = await novaPessoa(browser, page, 'prestador', 'Rogerio Eletricista');
  const c = cliente.page;
  const p = prestador.page;

  // Prestador monta o perfil público: a foto entra pelo seletor de arquivo do botão próprio.
  await p.goto('/app.html#/conta');
  await p.locator('[data-foto] input[type=file]').setInputFiles({
    name: 'rogerio.png',
    mimeType: 'image/png',
    buffer: FOTO_PNG,
  });
  await expect(p.locator('[data-foto-previa] img')).toBeVisible();
  await p.getByLabel('Ofício').fill('Eletricista residencial');
  await p.getByLabel('Apresentação').fill('Quadros, tomadas e iluminação, com laudo simples.');
  await p.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(p.getByText('Perfil salvo.')).toBeVisible();

  // Cliente cria o pedido; antes do aceite a cobrança não existe.
  const id = await publicarPelaTela(c, 'Trocar quadro de luz da jornada', '400,00');
  await expect(c.getByRole('heading', { name: 'Ninguém aceitou ainda' })).toBeVisible();
  expect((await dadosDoPedido(c, id)).order.current).toBeNull();

  // O pedido é achado pela busca nas duas listas.
  await abrirPelaLista(c, id, 'quadro de luz');
  await abrirPelaLista(p, id, 'quadro de luz');
  await expect(p.getByRole('heading', { name: 'Aceitar este pedido?' })).toBeVisible();

  // Aceite: só agora nasce o Pix.
  await p.getByRole('button', { name: 'Aceitar pedido' }).click();
  await expect(p.getByRole('heading', { name: 'Aceito. Aguardando o pagamento' })).toBeVisible();
  await expect(c.getByRole('heading', { name: 'Pagamento pendente' })).toBeVisible({
    timeout: 10_000,
  });
  expect((await dadosDoPedido(c, id)).order.current).not.toBeNull();

  // O cliente vê quem faz, com foto e ofício do perfil.
  await expect(c.locator('.perfil-linha')).toContainText('Eletricista residencial');
  await expect(c.locator('.perfil-foto')).toBeVisible();

  // Metade agora: primeira metade paga, com Pix de R$ 200,00.
  await c.getByLabel('Metade agora').check();
  await expect(c.locator('.valor').first()).toHaveText('R$ 200,00');
  await c.getByRole('button', { name: 'Simular pagamento recebido' }).click();
  await expect(
    c.getByText('Pago: R$ 200,00. O restante é pago após a confirmação do serviço.'),
  ).toBeVisible();

  // Remarcação depois do aceite: cliente propõe, prestador aceita.
  await c.locator('.menu > button', { hasText: 'Opções' }).click();
  await c.getByRole('button', { name: 'Remarcar dia e hora' }).click();
  const gaveta = c.locator('.gaveta--form');
  await gaveta.getByLabel('Nova data e hora').fill(amanhaBr());
  await gaveta.getByRole('button', { name: 'Enviar proposta de nova data' }).click();
  await expect(c.locator('.remarca')).toContainText('aguardando');
  await p.reload();
  await p.getByRole('button', { name: 'Aceitar nova data' }).click();
  await expect(p.locator('.remarca')).toHaveCount(0);

  // Com valor pago, o pedido não pode mais ser cancelado: o pago fica preservado.
  expect((await dadosDoPedido(c, id)).order.can.cancel).toBe(false);

  // Segunda metade e conclusão: recibo com as duas metades e total de R$ 400,00.
  await c.reload();
  await c.getByRole('button', { name: 'Pagar R$ 200,00 e confirmar' }).click();
  await c.getByRole('button', { name: 'Simular pagamento recebido' }).click();
  await expect(c.getByRole('link', { name: 'Ver recibo' })).toBeVisible();
  await c.getByRole('link', { name: 'Ver recibo' }).click();
  await expect(c).toHaveURL(new RegExp(`#/recibo/${id}`));
  await expect(c.getByText('Pix em duas metades')).toBeVisible();
  await expect(c.locator('.palco').getByText('R$ 400,00').first()).toBeVisible();

  // Carteira do prestador: o lançamento do pedido aparece e a busca o encontra.
  await p.goto('/app.html#/carteira');
  await p.locator('[data-busca="carteira"]').fill(`${id}`);
  await expect(p.locator('.tabela li:not(.vazio)').first()).toBeVisible();

  // Isolamento: outro cliente não abre o pedido nem o recibo.
  const intruso = await novaPessoa(browser, page, 'cliente', 'Intruso da Jornada');
  expect((await intruso.context.request.get(`/api/orders/${id}`)).status()).toBe(404);
  await intruso.page.goto(`/app.html#/recibo/${id}`);
  await expect(intruso.page.getByText('R$ 400,00')).toHaveCount(0);
  await intruso.context.close();

  // Exportação do próprio escopo.
  await p.goto('/app.html#/conta');
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('link', { name: 'Exportar dados' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/quinvo-dados-.*\.json/);

  // Sair e entrar de novo: perfil e pedido persistem.
  await p.getByRole('button', { name: 'Sair da conta' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Sair' }).click();
  await p.waitForURL(/\/entrar(\.html)?$/);
  await p.getByLabel('E-mail').fill(prestador.email);
  await p.getByLabel('Senha').fill(SENHA);
  await p.getByRole('button', { name: /Entrar/ }).click();
  await p.waitForURL(/\/app(\.html)?(#|$)/);
  await p.goto('/app.html#/conta');
  await expect(p.getByLabel('Ofício')).toHaveValue('Eletricista residencial');
  await p.goto(`/app.html#/pedido/${id}`);
  await expect(p.getByRole('heading', { name: 'Feito' })).toBeVisible();

  await cliente.context.close();
  await prestador.context.close();
});

test('jornada de pagamento integral: webhook idempotente, feito, confirmado, cancelamento de outro pedido sem tocar o pago e relogin', async ({
  browser,
  page,
}) => {
  test.setTimeout(150_000);
  const cliente = await novaPessoa(browser, page, 'cliente', 'Bruna Integral');
  const prestador = await novaPessoa(browser, page, 'prestador', 'Caio Integral');
  const c = cliente.page;
  const p = prestador.page;

  const pago = await publicarPelaTela(c, 'Instalar prateleiras da sala', '150,00');
  const aCancelar = await publicarPelaTela(c, 'Pedido que será cancelado', '90,00');

  await p.goto(`/app.html#/pedido/${pago}`);
  await p.getByRole('button', { name: 'Aceitar pedido' }).click();
  await expect(p.getByRole('heading', { name: 'Aceito. Aguardando o pagamento' })).toBeVisible();
  await c.goto(`/app.html#/pedido/${pago}`);
  await expect(c.getByRole('heading', { name: 'Pagamento pendente' })).toBeVisible();
  const externalId = (await dadosDoPedido(c, pago)).order.current?.externalId ?? '';
  expect(externalId).not.toBe('');

  // Webhook assinado: o mesmo evento duas vezes paga uma vez só.
  const evento = { id: `evt_${pago}`, event: 'PAYMENT_RECEIVED', payment: { id: externalId } };
  const headers = { 'asaas-access-token': TOKEN_WEBHOOK };
  expect((await c.request.post(URL_WEBHOOK, { data: evento, headers })).status()).toBe(200);
  expect((await c.request.post(URL_WEBHOOK, { data: evento, headers })).status()).toBe(200);
  const aposWebhook = await dadosDoPedido(c, pago);
  expect(aposWebhook.order.state).toBe('confirmed');
  expect(aposWebhook.order.paidCents).toBe(15000);

  // Cancelar outro pedido ainda aberto não toca o pedido pago.
  await c.goto(`/app.html#/pedido/${aCancelar}`);
  await c.locator('.menu > button', { hasText: 'Opções' }).click();
  await c.getByRole('button', { name: 'Cancelar pedido' }).click();
  await c.getByRole('alertdialog').getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(c.getByRole('heading', { name: 'Pedido cancelado' })).toBeVisible();
  const intacto = await dadosDoPedido(c, pago);
  expect(intacto.order.state).toBe('confirmed');
  expect(intacto.order.paidCents).toBe(15000);

  // Prestador conclui, cliente confirma e o recibo abre.
  await p.reload();
  await p.getByRole('button', { name: 'Marcar como feito' }).click();
  await c.goto(`/app.html#/pedido/${pago}`);
  await c.getByRole('button', { name: 'Confirmar serviço' }).click();
  await expect(c.getByRole('link', { name: 'Ver recibo' })).toBeVisible();

  // Evento tardio depois da conclusão é aceito sem mexer no pedido.
  const tardio = {
    id: `evt_tardio_${pago}`,
    event: 'PAYMENT_OVERDUE',
    payment: { id: externalId },
  };
  expect((await c.request.post(URL_WEBHOOK, { data: tardio, headers })).status()).toBe(200);
  expect((await dadosDoPedido(c, pago)).order.state).toBe('completed');

  // Sessão nova com as mesmas credenciais enxerga o mesmo estado.
  const nova = await browser.newContext({ locale: 'pt-BR' });
  const login = await nova.request.post('/api/auth/login', {
    data: { email: cliente.email, password: SENHA },
    headers: { origin: new URL(c.url()).origin },
  });
  expect(login.status()).toBe(200);
  const corpo = (await (await nova.request.get('/api/orders')).json()) as {
    orders: Array<{ id: number; state: string }>;
  };
  expect(corpo.orders.find((o) => o.id === pago)?.state).toBe('completed');
  expect(corpo.orders.find((o) => o.id === aCancelar)?.state).toBe('cancelled');
  await nova.close();

  await cliente.context.close();
  await prestador.context.close();
});
