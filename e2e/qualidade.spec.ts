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
        'a[href], button, summary, select, input:not([type=radio]):not([type=hidden])',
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
  await page.getByLabel('Senha').fill('Demo-Combri-2026');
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

test('assinatura da landing: o scroll aproxima e encaixa as metades, e volta ao rolar para cima', async ({
  page,
}) => {
  await page.goto('/');
  const palco = page.locator('.palco-lp');
  await expect(palco).toHaveAttribute('data-passo', '0');
  await expect(palco.locator('.junta')).toHaveAttribute('data-junta', 'aberta');
  const trilho = await page.locator('.trilho').boundingBox();
  await page.evaluate((y) => scrollTo(0, y), (trilho?.y ?? 0) + (trilho?.height ?? 0) * 0.7);
  await expect(palco.locator('.junta')).toHaveAttribute('data-junta', 'fechada');
  await page.evaluate(() => scrollTo(0, 0));
  await expect(palco.locator('.junta')).toHaveAttribute('data-junta', 'aberta');
});
