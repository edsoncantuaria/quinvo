export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_URL: string;
  /** "stub" (simulado, padrão) ou "asaas". */
  PAYMENT_PROVIDER?: string;
  ASAAS_API_BASE?: string;
  ASAAS_API_KEY?: string;
  ASAAS_WEBHOOK_TOKEN?: string;
  /** "1" liga os botões de simulação. Nunca em produção. */
  DEMO_MODE?: string;
  /** Multiplica os limites de tentativas. Só para testes de ponta a ponta. */
  RATE_LIMIT_MULTIPLIER?: string;
  MAIL_FROM: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  /** "starttls", "tls" (porta 465) ou "none" (só para testes locais). */
  SMTP_SECURITY?: string;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
}
