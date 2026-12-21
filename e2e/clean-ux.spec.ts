import { expect, test } from '@playwright/test';

async function entrarComo(page: import('@playwright/test').Page, email: string) {
  await page.goto('/entrar.html');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('Demo-Quinvo-2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/app/);
}

test('clean UX: sem rodapé fixo de webhook, status no menu do avatar, Conta na navegação, combobox com chip, gaveta Novo pedido e barra de escrow', async ({
  page,
}) => {
  await entrarComo(page, 'marina@exemplo.com');

  // Sem faixa nem rodapé permanente de webhook; status discreto fica no menu do avatar.
  await expect(page.locator('.ambiente')).toHaveCount(0);
  await expect(page.locator('.lateral-rodape')).toHaveCount(0);
  await expect(page.locator('.ambiente-discreto')).toHaveCount(0);

  // Menu do avatar expõe status dos webhooks, Conta, Eventos e webhooks e Sair da conta.
  await page.locator('.eu-gatilho').click();
  await expect(page.locator('.eu-status')).toBeVisible();
  await expect(page.locator('.eu-status')).toContainText('Webhooks ativos');
  await expect(page.locator('.eu-lista').getByRole('link', { name: 'Conta' })).toBeVisible();
  await expect(
    page.locator('.eu-lista').getByRole('button', { name: 'Eventos e webhooks' }),
  ).toBeVisible();
  await expect(
    page.locator('.eu-lista').getByRole('button', { name: 'Sair da conta' }),
  ).toBeVisible();

  // "Eventos e webhooks" no menu do avatar abre a gaveta sob demanda.
  await page.locator('.eu-lista').getByRole('button', { name: 'Eventos e webhooks' }).click();
  await expect(page.getByRole('dialog', { name: 'Detalhes técnicos' })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar' }).click();

  // Navegação padronizada com Conta também no desktop; aria-current sincronizado em conta e eventos.
  const desktop = (page.viewportSize()?.width ?? 1440) >= 768;
  const navAtiva = desktop ? page.locator('.topo-app nav.eixo-nav') : page.locator('nav.barra');
  await expect(navAtiva.locator('a[data-secao="conta"]')).toBeVisible();

  // Eixo do acordo na navegação: destinos ícone lucide + rótulo, sem numeração nem contador,
  // e o nó do destino atual aceso na linha do eixo.
  await expect(navAtiva.locator('a[data-secao]')).toHaveCount(3);
  await expect(navAtiva.locator('a[data-secao] .ico svg')).toHaveCount(3);
  expect(await navAtiva.innerText()).not.toMatch(/\d/);
  await expect(navAtiva.locator('a[data-secao="pedidos"]')).toHaveAttribute('aria-current', 'page');
  await expect(navAtiva.locator('a[data-secao="pedidos"] .eixo-no')).toHaveCSS(
    'background-color',
    'rgb(30, 58, 76)',
  );
  await expect(navAtiva.locator('a[data-secao="carteira"] .eixo-no')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  );

  await navAtiva.locator('a[data-secao="conta"]').click();
  await expect(page.locator('.topo-app nav.eixo-nav a[data-secao="conta"]')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('.topo-app nav.eixo-nav a[data-secao="pedidos"]')).not.toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('nav.barra a[data-secao="conta"]')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('nav.barra a[data-secao="pedidos"]')).not.toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.goto('/app.html#/eventos');
  await expect(page.locator('.topo-app nav.eixo-nav a[data-secao="conta"]')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('nav.barra a[data-secao="conta"]')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.goto('/app.html#/pedidos');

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

test('clean UX: carteira com badges clicáveis de Liberado/Reservado integrados à busca e InfoPopover', async ({
  page,
}) => {
  await entrarComo(page, 'rafael@exemplo.com');
  await page.goto('/app.html#/carteira');

  await expect(page.locator('.lateral .faixa')).toHaveCount(0);
  const badgeLiberado = page.locator('[data-acao="filtrar-carteira"][data-filtro="liberado"]');
  const badgeReservado = page.locator('[data-acao="filtrar-carteira"][data-filtro="reservado"]');
  await expect(badgeLiberado).toBeVisible();
  await expect(badgeReservado).toBeVisible();
  await expect(page.locator('.carteira-item .dica .dica-botao')).toBeVisible();

  const totalInicial = await page.locator('.tabela li:not(.vazio)').count();
  expect(totalInicial).toBeGreaterThan(0);

  // Filtra por Reservado.
  await badgeReservado.click();
  await expect(badgeReservado).toHaveAttribute('aria-pressed', 'true');
  await expect(badgeLiberado).toHaveAttribute('aria-pressed', 'false');
  const qtdReservado = await page.locator('.tabela li:not(.vazio)').count();
  expect(qtdReservado).toBeGreaterThan(0);
  await expect(page.locator('.tabela li b.estado--pago')).toHaveCount(0);

  // Filtra por Liberado e valida que a busca preserva o filtro ativo.
  await badgeLiberado.click();
  await expect(badgeLiberado).toHaveAttribute('aria-pressed', 'true');
  await expect(badgeReservado).toHaveAttribute('aria-pressed', 'false');
  const qtdLiberado = await page.locator('.tabela li:not(.vazio)').count();
  expect(qtdLiberado).toBeGreaterThan(0);
  await expect(page.locator('.tabela li b.estado--espera')).toHaveCount(0);

  const busca = page.locator('[data-busca="carteira"]');
  await busca.fill('10');
  await page.waitForTimeout(350);
  await expect(page.locator('.tabela li b.estado--espera')).toHaveCount(0);

  // Limpa busca e desmarca o filtro para restaurar todos os lançamentos.
  await busca.fill('');
  await page.waitForTimeout(350);
  await badgeLiberado.click();
  await expect(badgeLiberado).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.tabela li:not(.vazio)')).toHaveCount(totalInicial);
});
