export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_URL: string;
  /** "asaas" (padrão). "stub" só vale com ALLOW_TEST_DOUBLES=1, que existe apenas nos testes. */
  PAYMENT_PROVIDER?: string;
  /** "1" libera o provedor simulado. Só os testes e o `dev:demo` definem. */
  ALLOW_TEST_DOUBLES?: string;
  /** URL da API do Asaas. Padrão: produção (https://api.asaas.com/v3). */
  ASAAS_API_BASE?: string;
  ASAAS_API_KEY?: string;
  ASAAS_WEBHOOK_TOKEN?: string;
  /** "1" liga os botões de simulação. Desligado por padrão; nunca em produção. */
  DEMO_MODE?: string;
  /** Multiplica os limites de tentativas. Só para testes de ponta a ponta. */
  RATE_LIMIT_MULTIPLIER?: string;
  MAIL_FROM?: string;
  /** E-mail de atendimento. Vazio: a interface não mostra o link de suporte. */
  SUPPORT_EMAIL?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  /** "starttls", "tls" (porta 465) ou "none" (só para testes locais). */
  SMTP_SECURITY?: string;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
}
