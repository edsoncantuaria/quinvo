import { expect, test } from '@playwright/test';

async function entrarComo(page: import('@playwright/test').Page, email: string) {
  await page.goto('/entrar.html');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('Demo-Kordo-2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/app/);
}

test('clean UX: sem faixa fixa de webhook, menu do avatar, combobox com chip, gaveta Novo pedido e barra de escrow', async ({
  page,
}) => {
  await entrarComo(page, 'marina@exemplo.com');

  // Faixa de webhook não ocupa o topo; status discreto abre a gaveta sob demanda.
  await expect(page.locator('.ambiente')).toHaveCount(0);
  await page.locator('.ambiente-discreto').click();
  await expect(page.getByRole('dialog', { name: 'Detalhes técnicos' })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar' }).click();

  // Menu do avatar expõe Conta, Eventos e webhooks e Sair da conta.
  await page.locator('.eu-gatilho').click();
  await expect(page.locator('.eu-lista').getByRole('link', { name: 'Conta' })).toBeVisible();
  await expect(
    page.locator('.eu-lista').getByRole('button', { name: 'Eventos e webhooks' }),
  ).toBeVisible();
  await expect(
    page.locator('.eu-lista').getByRole('button', { name: 'Sair da conta' }),
  ).toBeVisible();
  await page.locator('.eu-gatilho').click();

  // Filtro próprio (combobox) + chip removível.
  await page.locator('[data-filtro-selecao]').click();
  await page.locator('.filtro-selecao [role=option][data-valor="encerrados"]').click();
  await expect(page.locator('.chip-ativo')).toContainText('Encerrados');
  await page.locator('.chip-ativo').click();
  await expect(page.locator('.filtros-ativos')).toBeHidden();

  // CTA "Novo pedido" abre a gaveta de criação e fecha voltando ao contexto.
  await page.locator('#novo-pedido').click();
  await expect(page.getByRole('dialog', { name: 'Novo pedido' })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.locator('dialog.gaveta--form')).toHaveCount(0);

  // Inspetor único com barra metade/metade do escrow (retido × liberado).
  await page.goto('/app.html#/pedido/1031');
  await expect(page.locator('.inspetor')).toBeVisible();
  await expect(page.locator('.escrow-lado--retido')).toHaveAttribute('data-ativo', 'true');
  await expect(page.locator('.escrow-lado--liberado')).toHaveAttribute('data-ativo', 'false');

  await page.goto('/app.html#/pedido/1018');
  await expect(page.locator('.escrow-lado--retido')).toHaveAttribute('data-ativo', 'false');
  await expect(page.locator('.escrow-lado--liberado')).toHaveAttribute('data-ativo', 'true');
});
