import { expect } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';

export const SENHA = 'Senha-Forte-2026';
const CPFS = ['52998224725', '11144477735', '39053344705', '16899535009'];
let contador = 0;

export const emailUnico = (rotulo: string): string =>
  `${rotulo}-${Date.now().toString(36)}-${(contador += 1)}-${Math.random().toString(36).slice(2, 6)}@exemplo.com`;

export interface Pessoa {
  context: BrowserContext;
  page: Page;
  email: string;
  nome: string;
}

/** Abre um contexto de navegador novo (uma sessão) com a mesma largura do projeto. */
export async function novaPessoa(
  browser: Browser,
  page: Page,
  papel: 'cliente' | 'prestador',
  nome: string,
): Promise<Pessoa> {
  const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
  const context = await browser.newContext({
    viewport,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  });
  const pessoa = await context.newPage();
  const email = emailUnico(papel);
  const resposta = await context.request.post('/api/auth/register', {
    data: {
      name: nome,
      email,
      password: SENHA,
      role: papel,
      cpf: CPFS[contador % CPFS.length],
      phone: '(21) 98888-7777',
    },
    headers: { origin: new URL(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:18796').origin },
  });
  expect(resposta.status()).toBe(201);
  return { context, page: pessoa, email, nome };
}

export const amanha = (): string => {
  const data = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}T10:00`;
};
export const amanhaBr = (): string => {
  const data = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(data.getDate())}/${p(data.getMonth() + 1)}/${data.getFullYear()} 10:00`;
};

/** Publica um pedido pela interface e devolve o número dele. */
export async function publicarPelaTela(
  page: Page,
  titulo: string,
  valor = '90,00',
): Promise<number> {
  await page.goto('/app.html#/novo');
  await page.getByLabel('O que preciso').fill(titulo);
  await page
    .getByLabel('Detalhes')
    .fill('Preciso de ajuda com isto, com material por minha conta.');
  await page.getByLabel('Bairro').fill('Tijuca');
  await page.getByLabel('Endereço do serviço').fill('Rua Haddock Lobo, 100, apto 21');
  await page.getByLabel('Dia e hora').fill(amanhaBr());
  await page.getByLabel('Quanto proponho (R$)').fill(valor);
  await page.getByRole('button', { name: 'Publicar pedido' }).click();
  await page.waitForURL(/#\/pedido\/\d+/);
  return Number(page.url().split('/').pop());
}

export const estadoDaJunta = (page: Page) => page.locator('.junta').first();
export const URL_WEBHOOK = '/api/webhooks/asaas';
