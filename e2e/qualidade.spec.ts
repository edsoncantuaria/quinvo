import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { amanha, novaPessoa } from './helpers';

const PUBLICAS = [
  '/',
  '/entrar.html',
  '/cadastro.html',
  '/senha.html',
  '/redefinir.html?token=x',
  '/pagina-que-nao-existe',
];
const DO_CLIENTE = [
  'pedidos',
  'pedido/1039',
  'pedido/1031',
  'recibo/1018',
  'pedido/1011',
  'pedido/1007',
  'novo',
  'carteira',
  'conta',
  'eventos',
];
const DO_PRESTADOR = [
  'pedidos',
  'pedido/1042',
  'pedido/1027',
  'pedido/1031',
  'carteira',
  'eventos',
];

/** O que não pode acontecer em tela nenhuma, em nenhuma largura. */
async function auditar(page: Page, rotulo: string, erros: string[], externas: string[]) {
  await page.waitForLoadState('networkidle');
  const medidas = await page.evaluate(() => ({
    rolagemHorizontal: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    texto: document.body.innerText,
    pequenos: [
      ...document.querySelectorAll(
        'a[href], button, select, input:not([type=radio]):not([type=hidden])',
      ),
    ]
      .filter(
        (el) =>
          !el.closest('.oculto') &&
          !el.classList.contains('oculto') &&
          getComputedStyle(el).visibility !== 'hidden',
      )
      .map((el) => ({ el, caixa: el.getBoundingClientRect() }))
      .filter(
        ({ caixa }) =>
          caixa.width > 0 && caixa.height > 0 && (caixa.height < 44 || caixa.width < 44),
      )
      .filter(
        ({ el }) =>
          !(
            el.tagName === 'A' &&
            el.closest('p, small, li:not(.lista li)') &&
            el.classList.contains('link') === false &&
            el.closest('nav') === null &&
            el.closest('.botao') === null &&
            el.className === ''
          ),
      )
      .map(
        ({ el, caixa }) =>
          `${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(caixa.width)}x${Math.round(caixa.height)}`,
      ),
  }));
  expect(medidas.rolagemHorizontal, `${rotulo}: rolagem horizontal`).toBeLessThanOrEqual(0);
  expect(medidas.texto, `${rotulo}: texto quebrado`).not.toMatch(
    /undefined|NaN|\[object Object\]|lorem ipsum/i,
  );
  expect(medidas.pequenos, `${rotulo}: alvos de toque menores que 44 px`).toEqual([]);
  const violacoes = (await new AxeBuilder({ page }).analyze()).violations.map(
    (v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`,
  );
  expect(violacoes, `${rotulo}: acessibilidade`).toEqual([]);
  expect(erros, `${rotulo}: erros de console`).toEqual([]);
  expect(externas, `${rotulo}: requisições externas`).toEqual([]);
}

function vigiar(page: Page) {
  const erros: string[] = [];
  const externas: string[] = [];
  const origem = new URL(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:18796').origin;
  page.on(
    'console',
    (m) => m.type() === 'error' && !m.text().includes('404') && erros.push(m.text()),
  );
  page.on('pageerror', (e) => erros.push(String(e)));
  page.on(
    'request',
    (r) => !r.url().startsWith(origem) && !r.url().startsWith('data:') && externas.push(r.url()),
  );
  return { erros, externas };
}

for (const rota of PUBLICAS) {
  test(`página pública ${rota}`, async ({ page }) => {
    const { erros, externas } = vigiar(page);
    await page.goto(rota);
    await auditar(page, rota, erros, externas);
  });
}

async function entrarComo(page: Page, email: string) {
  await page.goto('/entrar.html');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('Demo-Quinvo-2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/app/);
}

for (const [email, rotas] of [
  ['marina@exemplo.com', DO_CLIENTE],
  ['rafael@exemplo.com', DO_PRESTADOR],
] as const) {
  test(`telas do app de ${email.split('@')[0]}`, async ({ page }) => {
    test.setTimeout(180_000);
    const { erros, externas } = vigiar(page);
    await entrarComo(page, email);
    for (const rota of rotas) {
      await page.goto(`/app.html#/${rota}`);
      await page.waitForSelector('.palco-in:not([aria-busy="true"])', { state: 'attached' });
      await page.waitForTimeout(250);
      await auditar(page, `${email} ${rota}`, erros, externas);
    }
  });
}

test('nomes longos não quebram a lista nem o detalhe', async ({ browser, page }) => {
  const cliente = await novaPessoa(
    browser,
    page,
    'cliente',
    'Maria Aparecida de Nazaré Albuquerque Cavalcanti Sobrinho',
  );
  const longo =
    'Fixar armário aéreo de cozinha com nicho para micro-ondas, prateleira de vidro e suporte para panelas pesadas';
  const resposta = await cliente.context.request.post('/api/orders', {
    data: {
      title: longo.slice(0, 90),
      detail: 'x'.repeat(290),
      neighborhood: 'Engenho de Dentro e adjacências',
      address: 'Rua Doutor Padilha, 1234, bloco 7, apto 1203',
      scheduledAt: new Date(amanha()).getTime(),
      amountCents: 999900,
    },
  });
  expect(resposta.status()).toBe(201);
  const { id } = await resposta.json();
  const { erros, externas } = vigiar(cliente.page);
  await cliente.page.goto(`/app.html#/pedido/${id}`);
  await cliente.page.waitForSelector('.palco h1');
  await auditar(cliente.page, 'nome longo', erros, externas);
  await cliente.context.close();
});

test('o link de suporte só existe quando há e-mail configurado', async ({ page }) => {
  await entrarComo(page, 'marina@exemplo.com');
  const link = page.locator('a[href^="mailto:"]');
  for (const rota of ['pedido/1031', 'recibo/1018']) {
    await page.goto(`/app.html#/${rota}`);
    await page.getByText('Opções', { exact: true }).waitFor();
    await expect(link).toHaveCount(0);
  }
  await page.route('**/api/auth/me', async (route) => {
    const resposta = await route.fetch();
    const corpo = await resposta.json();
    corpo.config.supportEmail = 'atendimento@exemplo.com';
    await route.fulfill({ response: resposta, json: corpo });
  });
  await page.reload();
  await page.getByText('Opções', { exact: true }).click();
  await expect(link).toHaveAttribute(
    'href',
    'mailto:atendimento@exemplo.com?subject=Pedido%201018',
  );
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('as metades trocam de estado sem deslocamento animado', async ({ page }) => {
    await entrarComo(page, 'marina@exemplo.com');
    await page.goto('/app.html#/pedido/1031');
    await page.waitForSelector('.junta');
    const duracoes = await page.evaluate(() =>
      [...document.querySelectorAll('.metade')].map((m) => getComputedStyle(m).transitionDuration),
    );
    expect(duracoes.length).toBeGreaterThan(0);
    for (const duracao of duracoes) expect(parseFloat(duracao)).toBe(0);
  });
});

test('assinatura da landing: o eixo do acordo avança por clique e o fio preenche até o nó atual', async ({
  page,
}) => {
  await page.goto('/');
  const eixo = page.locator('.eixo');
  await expect(eixo).toHaveAttribute('data-etapa', '0');
  await expect(eixo.locator('.eixo-ponto').first()).toHaveClass(/atual/);
  const avancar = page.getByRole('button', { name: 'Avançar o exemplo' });
  await avancar.click();
  await avancar.click();
  await expect(eixo).toHaveAttribute('data-etapa', '2');
  await expect(eixo.locator('.eixo-ponto[data-eixo="1"]')).toHaveClass(/feito/);
  await expect(eixo.locator('.eixo-ponto[data-eixo="2"]')).toHaveClass(/atual/);
  const largura = await eixo.locator('[data-eixo-fio]').evaluate((el) => el.style.width);
  expect(parseFloat(largura)).toBeCloseTo(40, 0);
  for (let i = 0; i < 3; i++) await avancar.click();
  await expect(eixo).toHaveAttribute('data-etapa', '5');
  await expect(page.getByRole('button', { name: 'Começar de novo' })).toBeVisible();
  await expect(avancar).toBeHidden();
  await expect(eixo).toHaveAttribute('data-etapa', '5');
  await page.getByRole('button', { name: 'Começar de novo' }).click();
  await expect(eixo).toHaveAttribute('data-etapa', '0');
});

test('prova da regra real: aceite nasce Pix, confirmação divide e expiração não cobra', async ({
  page,
}) => {
  await page.goto('/#regra');
  const prova = page.locator('[data-prova-passo]');
  await expect(prova).toHaveAttribute('data-prova-passo', '0');
  await expect(prova.locator('[data-prova-saida]')).toContainText('Nenhuma cobrança existe');
  await prova.locator('[data-prova="aceitar"]').click();
  await expect(prova).toHaveAttribute('data-prova-passo', '1');
  await expect(prova.locator('[data-prova-saida]')).toContainText('30 minutos');
  await prova.locator('[data-prova="expirar"]').click();
  await expect(prova.locator('[data-prova-saida]')).toContainText('cobrança foi removida');
  await prova.locator('[data-prova="reiniciar"]').click();
  await prova.locator('[data-prova="aceitar"]').click();
  await prova.locator('[data-prova="pagar"]').click();
  await expect(prova).toHaveAttribute('data-prova-passo', '2');
  await prova.locator('[data-prova="confirmar"]').click();
  await expect(prova.locator('[data-prova-saida]')).toContainText('R$ 162,00');
  await prova.locator('[data-prova="recibo"]').click();
  await expect(page.locator('[data-recibo-modal]')).toBeVisible();
  await expect(page.locator('[data-recibo-modal]')).toContainText('Recibo de exemplo');
  await page.locator('[data-recibo-modal]').getByRole('button', { name: 'Fechar' }).click();
  await expect(page.locator('[data-recibo-modal]')).not.toBeVisible();
});

test('FAQ da landing abre e fecha pelo gatilho, um por vez', async ({ page }) => {
  await page.goto('/');
  const itens = page.locator('.faq-item');
  const primeiroGatilho = itens.first().locator('.faq-gatilho');
  await primeiroGatilho.click();
  await expect(primeiroGatilho).toHaveAttribute('aria-expanded', 'true');
  await expect(itens.first().locator('.faq-corpo')).toBeVisible();
  await itens.nth(1).locator('.faq-gatilho').click();
  await expect(primeiroGatilho).toHaveAttribute('aria-expanded', 'false');
  await expect(itens.nth(1).locator('.faq-corpo')).toBeVisible();
  await itens.nth(1).locator('.faq-gatilho').click();
  await expect(itens.nth(1).locator('.faq-corpo')).toBeHidden();
});
