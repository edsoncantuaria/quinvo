/** Valores de configuração do produto. Mudam aqui, em um só lugar. */
export const PLATFORM_FEE_RATE = 0.1;
export const PIX_TTL_MS = 30 * 60 * 1000;
export const RELEASE_WINDOW_MS = 48 * 60 * 60 * 1000;
export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const RESET_TTL_MS = 30 * 60 * 1000;

export const MIN_AMOUNT_CENTS = 2_000;
export const MAX_AMOUNT_CENTS = 1_000_000;
export const MIN_INSTALLMENTS = 2;
export const MAX_INSTALLMENTS = 12;

export const MIN_PASSWORD_LENGTH = 10;
export const SESSION_COOKIE = 'quinvo_sid';

/** Limites por janela, só nas rotas sensíveis. */
export const RATE_LIMITS = {
  login: { max: 8, windowMs: 10 * 60 * 1000 },
  register: { max: 5, windowMs: 60 * 60 * 1000 },
  forgot: { max: 4, windowMs: 60 * 60 * 1000 },
  reset: { max: 8, windowMs: 60 * 60 * 1000 },
  charge: { max: 20, windowMs: 10 * 60 * 1000 },
} as const;
