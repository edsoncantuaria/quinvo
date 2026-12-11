import { defineConfig, devices } from '@playwright/test';

const PORT = 18796;
const VARS = [
  `APP_URL:http://127.0.0.1:${PORT}`,
  'PAYMENT_PROVIDER:stub',
  'ALLOW_TEST_DOUBLES:1',
  'DEMO_MODE:1',
  'MAIL_FROM:teste@tandem.invalid',
  'ASAAS_WEBHOOK_TOKEN:e2e-webhook-token',
  'RATE_LIMIT_MULTIPLIER:50',
  'SMTP_HOST:127.0.0.1',
  'SMTP_PORT:28796',
  'SMTP_SECURITY:none',
]
  .map((v) => `--var ${v}`)
  .join(' ');

/** As quatro larguras do produto: celular, tablet, notebook e desktop. */
export const WIDTHS = [390, 768, 1366, 1440];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: WIDTHS.map((width) => ({
    name: `${width}`,
    use: { ...devices['Desktop Chrome'], viewport: { width, height: width < 800 ? 844 : 900 } },
  })),
  webServer: [
    {
      command: 'node e2e/smtp-stub.mjs',
      url: 'http://127.0.0.1:28797/_health',
      reuseExistingServer: false,
    },
    {
      command: `npm run e2e:prepare && npx wrangler dev --local --port ${PORT} --persist-to .wrangler/e2e ${VARS}`,
      url: `http://127.0.0.1:${PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
