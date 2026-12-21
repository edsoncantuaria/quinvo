import { expect, test } from '@playwright/test';
import { novaPessoa, publicarPelaTela } from './helpers';

test('metade agora: a segunda metade só é cobrada quando o cliente confirma', async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000);
  const cliente = await novaPessoa(browser, page, 'cliente', 'Marina Metade');
  const prestador = await novaPessoa(browser, page, 'prestador', 'Rafael Metade');
  const c = cliente.page;
  const p = prestador.page;
  const id = await publicarPelaTela(c, 'Pintar um quarto de 12 m²', '420,00');
  await p.goto(`/app.html#/pedido/${id}`);
  await p.getByRole('button', { name: 'Aceitar pedido' }).click();
  await expect(c.getByRole('heading', { name: 'Pagamento pendente' })).toBeVisible({
    timeout: 10_000,
  });

  await c.getByLabel('Metade agora').check();
  await expect(c.locator('.valor').first()).toHaveText('R$ 210,00');
  await expect(
    c.getByText('Pagamento parcial: o restante é cobrado após a confirmação do serviço.'),
  ).toBeVisible();
  await c.getByRole('button', { name: 'Simular pagamento recebido' }).click();
  await expect(
    c.getByText('Pago: R$ 210,00. O restante é pago após a confirmação do serviço.'),
  ).toBeVisible();
  await expect(p.getByText('A confirmação é liberada quando o restante for pago.')).toBeVisible({
    timeout: 10_000,
  });

  await c.getByRole('button', { name: 'Pagar R$ 210,00 e confirmar' }).click();
  await expect(c.locator('.pix .valor')).toHaveText('R$ 210,00');
  await c.getByRole('button', { name: 'Simular pagamento recebido' }).click();
  await expect(c.getByRole('link', { name: 'Ver recibo' })).toBeVisible();
  await c.goto(`/app.html#/recibo/${id}`);
  await expect(c.getByText('Pix em duas metades')).toBeVisible();
  await expect(c.locator('.palco').getByText('R$ 420,00').first()).toBeVisible();
  await cliente.context.close();
  await prestador.context.close();
});

test('prazo vencido solta as metades, remove a cobrança e permite publicar de novo', async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000);
  const cliente = await novaPessoa(browser, page, 'cliente', 'Marina Prazo');
  const prestador = await novaPessoa(browser, page, 'prestador', 'Rafael Prazo');
  const c = cliente.page;
  const id = await publicarPelaTela(c, 'Desentupir pia da cozinha', '120,00');
  await prestador.page.goto(`/app.html#/pedido/${id}`);
  await prestador.page.getByRole('button', { name: 'Aceitar pedido' }).click();
  await expect(c.getByRole('button', { name: 'Simular prazo vencido' })).toBeVisible({
    timeout: 10_000,
  });
  await c.getByRole('button', { name: 'Simular prazo vencido' }).click();
  await expect(c.getByRole('heading', { name: 'As metades se soltaram' })).toBeVisible();
  await expect(c.locator('.junta').first()).toHaveAttribute('data-junta', 'rompida');
  await expect(c.getByText('Removida no prazo vencido')).toBeVisible();
  await c.getByRole('button', { name: 'Publicar de novo' }).click();
  await expect(c.getByRole('heading', { name: 'Ninguém aceitou ainda' })).toBeVisible();
  await cliente.context.close();
  await prestador.context.close();
});

test('cancelar e recusar pedem confirmação no modal do sistema e ficam dentro de Opções', async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000);
  const cliente = await novaPessoa(browser, page, 'cliente', 'Marina Opções');
  const prestador = await novaPessoa(browser, page, 'prestador', 'Rafael Opções');
  const c = cliente.page;
  const p = prestador.page;
  let dialogoNativo = 0;
  for (const pagina of [c, p])
    pagina.on('dialog', async (d) => {
      dialogoNativo += 1;
      await d.dismiss();
    });

  const id = await publicarPelaTela(c, 'Regular portas do armário', '80,00');
  await p.goto(`/app.html#/pedido/${id}`);
  await p.locator('.menu > button', { hasText: 'Opções' }).click();
  await p.getByRole('button', { name: 'Recusar pedido' }).click();
  await expect(p.getByRole('alertdialog')).toBeVisible();
  await p.getByRole('button', { name: 'Voltar' }).click();
  await expect(p.getByRole('heading', { name: 'Aceitar este pedido?' })).toBeVisible();
  await p.locator('.menu > button', { hasText: 'Opções' }).click();
  await p.getByRole('button', { name: 'Recusar pedido' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Recusar pedido' }).click();
  await expect(p.getByText('Pedido recusado. Saiu da lista de pedidos.')).toBeVisible();

  await c.locator('.menu > button', { hasText: 'Opções' }).click();
  await c.getByRole('button', { name: 'Cancelar pedido' }).click();
  await c.getByRole('alertdialog').getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(c.getByRole('heading', { name: 'Pedido cancelado' })).toBeVisible();
  expect(dialogoNativo).toBe(0);
  await cliente.context.close();
  await prestador.context.close();
});

test('dúvidas: o prestador pergunta, o cliente responde e a resposta aparece para os dois', async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000);
  const cliente = await novaPessoa(browser, page, 'cliente', 'Marina Dúvida');
  const prestador = await novaPessoa(browser, page, 'prestador', 'Rafael Dúvida');
  const c = cliente.page;
  const p = prestador.page;
  const id = await publicarPelaTela(c, 'Montar guarda-roupa de seis portas', '180,00');
  await p.goto(`/app.html#/pedido/${id}`);
  await p.getByRole('button', { name: 'Enviar pergunta' }).click();
  await expect(p.getByText('Preencha com pelo menos 3 letras.')).toBeVisible();
  await p.getByLabel(/Perguntar a/).fill('Tem elevador no prédio?');
  await p.getByRole('button', { name: 'Enviar pergunta' }).click();
  await expect(p.getByText('Aguardando resposta.')).toBeVisible();
  await c.goto(`/app.html#/pedido/${id}`);
  await c.getByLabel(/Responder a/).fill('Tem sim, no fundo do corredor.');
  await c.getByRole('button', { name: 'Enviar resposta' }).click();
  await expect(c.getByText('Tem sim, no fundo do corredor.')).toBeVisible();
  await p.goto(`/app.html#/pedido/${id}`);
  await expect(p.getByText('Tem sim, no fundo do corredor.')).toBeVisible();
  await cliente.context.close();
  await prestador.context.close();
});
