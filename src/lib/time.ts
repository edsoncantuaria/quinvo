export const now = (): number => Date.now();
const DAY_MS = 24 * 60 * 60 * 1000;
/** Data de vencimento da cobrança no formato que o Asaas pede (AAAA-MM-DD, UTC). */
export const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (ms: number, days: number): number => ms + days * DAY_MS;
