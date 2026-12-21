import { expect, test } from '@playwright/test';
import { novaPessoa, publicarPelaTela } from './helpers';

test('pedido de ponta a ponta: publicar, aceitar, pagar, concluir, receber e avaliar', async ({
  browser,
  page,
}) => {
  test.setTimeout(120_000);
  const cliente = await novaPessoa(browser, page, 'cliente', 'Marina Teste');
  const prestador = await novaPessoa(browser, page, 'prestador', 'Rafael Teste');
  const c = cliente.page;
  const p = prestador.page;

  // Publicar não cria cobrança: as metades ficam separadas.
  const id = await publicarPelaTela(c, 'Trocar resistência do chuveiro');
  await expect(c.getByRole('heading', { name: 'Ninguém aceitou ainda' })).toBeVisible();
  await expect(c.locator('.junta').first()).toHaveAttribute('data-junta', 'aberta');
  await expect(c.getByLabel('Rastro do pagamento')).toHaveCount(0);

  // O prestador vê o pedido sem o endereço e aceita.
  await p.goto(`/app.html#/pedido/${id}`);
  await expect(p.getByRole('heading', { name: 'Aceitar este pedido?' })).toBeVisible();
  await expect(p.getByText('Rua Haddock Lobo')).toHaveCount(0);
  await p.getByRole('button', { name: 'Aceitar pedido' }).click();
  await expect(p.getByRole('heading', { name: 'Aceitei. Aguardando o pagamento' })).toBeVisible();

  // Sem recarregar, o cliente vê as metades se encaixarem e o Pix nascer.
  await expect(c.getByRole('heading', { name: 'Pagamento pendente' })).toBeVisible({
    timeout: 10_000,
  });
  await expect(c.locator('.junta').first()).toHaveAttribute('data-junta', 'fechada');
  await expect(c.locator('.pix .valor').first()).toHaveText('R$ 90,00');
  await expect(c.locator('.pix code')).toContainText('NAO-PAGAVEL');

  // As três formas de pagamento mostram o valor certo; o cartão vai de 2 a 12x.
  await c.getByLabel('Metade agora').check();
  await expect(c.locator('.partes')).toContainText('R$ 45,00');
  await c.getByLabel('Cartão 2–12x').check();
  await c.locator('[data-parcelas]').click();
  await expect(c.locator('[data-selecao-lista] [role=option]')).toHaveCount(11);
  await c.locator('[data-selecao-lista] [role=option][data-valor="12"]').click();
  await expect(c.getByText('Total de R$ 90,00 em 12x de R$ 7,50')).toBeVisible();
  await c.getByLabel('Pix integral').check();
  await expect(c.locator('.valor').first()).toHaveText('R$ 90,00');

  // O aviso de pagamento confirma o pedido nos dois lados.
  await c.getByRole('button', { name: 'Simular pagamento recebido' }).click();
  await expect(c.locator('.estado--pago', { hasText: 'Confirmado' })).toBeVisible();
  await expect(p.locator('.estado--pago', { hasText: 'Confirmado' })).toBeVisible({
    timeout: 10_000,
  });
  await expect(p.getByText('Rua Haddock Lobo, 100, apto 21')).toBeVisible();

  // Serviço feito, confirmado, repasse liberado.
  await p.getByRole('button', { name: 'Marcar como feito' }).click();
  await expect(c.getByRole('button', { name: 'Confirmar serviço' })).toBeVisible({
    timeout: 10_000,
  });
  await c.getByRole('button', { name: 'Confirmar serviço' }).click();
  await expect(c.getByRole('link', { name: 'Ver recibo' })).toBeVisible();

  await p.goto('/app.html#/carteira');
  await expect(p.getByText('R$ 81,00').first()).toBeVisible();
  await expect(p.getByText(`Liberação · pedido ${id}`)).toBeVisible();

  // Recibo com endereço e avaliação.
  await c.getByRole('link', { name: 'Ver recibo' }).click();
  await expect(c.getByText('Rua Haddock Lobo, 100, apto 21')).toBeVisible();
  await expect(c.getByText('Ainda não avaliado')).toBeVisible();
  await c.getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(c.getByText('Escolha de 1 a 5 estrelas.')).toBeVisible();
  await c.locator('.estrelas label').nth(4).click();
  await c.getByLabel('Comentário (opcional)').fill('Pontual e caprichoso.');
  await c.getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(c.getByText('5 de 5 · “Pontual e caprichoso.”')).toBeVisible();
  const download = c.waitForEvent('download');
  await c.getByRole('button', { name: 'Baixar PDF' }).click();
  expect((await download).suggestedFilename()).toBe(`recibo-quinvo-${id}.pdf`);
  await cliente.context.close();
  await prestador.context.close();
});
