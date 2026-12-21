// Sobe o próprio servidor (banco novo, demonstração semeada) e grava capturas/<tela>-<largura>.png nas quatro larguras.
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = Number(process.env.COMBRI_SHOTS_PORT ?? 18797);
const BASE = `http://127.0.0.1:${PORT}`;
const PERSIST = '.wrangler/shots';
const LARGURAS = (process.env.COMBRI_SHOTS_WIDTHS ?? '390,768,1366,1440').split(',').map(Number);
const SAIDA = process.env.COMBRI_SHOTS_DIR ?? 'capturas';
const SENHA = 'Demo-Combri-2026';
const QUEBRADO = /undefined|NaN|\[object Object\]|lorem ipsum/i;

const PUBLICAS = [
  ['landing', '/'],
  ['entrar', '/entrar.html'],
  ['cadastro', '/cadastro.html'],
  ['senha', '/senha.html'],
  ['nao-encontrada', '/nao-existe'],
];
const CLIENTE = [
  ['lista', '#/pedidos'],
  ['pagamento', '#/pedido/1039'],
  ['confirmado', '#/pedido/1031'],
  ['recibo', '#/recibo/1018'],
  ['expirado', '#/pedido/1011'],
  ['novo-pedido', '#/novo'],
  ['conta', '#/conta'],
  ['eventos', '#/eventos'],
];
const PRESTADOR = [
  ['prestador-aberto', '#/pedido/1042'],
  ['prestador-carteira', '#/carteira'],
];

function prepararBanco() {
  rmSync(PERSIST, { recursive: true, force: true });
  execSync(`npx wrangler d1 migrations apply combri-db --local --persist-to ${PERSIST}`, {
    stdio: 'ignore',
  });
  execSync('npx tsx scripts/seed-demo.ts', {
    stdio: 'ignore',
    env: { ...process.env, COMBRI_PERSIST_TO: `${process.cwd()}/${PERSIST}/v3` },
  });
}

async function esperarServidor() {
  for (let i = 0; i < 90; i += 1) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return;
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('O servidor não subiu a tempo.');
}

async function entrar(page, email) {
  await page.goto(`${BASE}/entrar.html`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/app/);
}

async function capturar(page, url, arquivo) {
  await page.goto(url);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(700);
  const texto = await page.evaluate(() => document.body.innerText);
  if (QUEBRADO.test(texto))
    throw new Error(`Texto quebrado em ${url}: ${QUEBRADO.exec(texto)?.[0]}`);
  await page.screenshot({ path: `${SAIDA}/${arquivo}.png` });
}

prepararBanco();
mkdirSync(SAIDA, { recursive: true });
const servidor = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '--local',
    '--port',
    String(PORT),
    '--persist-to',
    PERSIST,
    '--var',
    `APP_URL:${BASE}`,
    '--var',
    'RATE_LIMIT_MULTIPLIER:50',
    '--var',
    'PAYMENT_PROVIDER:stub',
    '--var',
    'ALLOW_TEST_DOUBLES:1',
    '--var',
    'DEMO_MODE:1',
  ],
  { stdio: 'ignore', detached: true },
);
const encerrar = () => {
  try {
    process.kill(-servidor.pid);
  } catch {
    /* já encerrou */
  }
};
process.on('exit', encerrar);

try {
  await esperarServidor();
  const navegador = await chromium.launch();
  for (const largura of LARGURAS) {
    const opcoes = {
      viewport: { width: largura, height: largura < 800 ? 844 : 900 },
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      deviceScaleFactor: 1,
    };
    const visitante = await navegador.newContext(opcoes);
    const pagina = await visitante.newPage();
    for (const [nome, caminho] of PUBLICAS)
      await capturar(pagina, `${BASE}${caminho}`, `${nome}-${largura}`);
    await visitante.close();
    for (const [email, telas] of [
      ['marina@exemplo.com', CLIENTE],
      ['rafael@exemplo.com', PRESTADOR],
    ]) {
      const contexto = await navegador.newContext(opcoes);
      const logada = await contexto.newPage();
      await entrar(logada, email);
      for (const [nome, hash] of telas)
        await capturar(logada, `${BASE}/app.html${hash}`, `${nome}-${largura}`);
      await contexto.close();
    }
  }
  await navegador.close();
  process.stdout.write(`Capturas gravadas em ${SAIDA}/ (${LARGURAS.join(', ')}).\n`);
} finally {
  encerrar();
}
