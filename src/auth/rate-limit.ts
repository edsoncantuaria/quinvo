import { eq, sql } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import type { Env } from '../env';
import { rateLimits } from '../db/schema';
import { AppError } from '../lib/http';
import { now } from '../lib/time';

export interface Limit {
  max: number;
  windowMs: number;
}

/** RATE_LIMIT_MULTIPLIER afrouxa os limites em testes de ponta a ponta; em produção fica vazio. */
const maxFor = (limit: Limit, env: Env): number =>
  limit.max * (Number(env.RATE_LIMIT_MULTIPLIER) || 1);

/** Janela fixa por chave, guardada no D1. Estoura com 429 e diz em quantos minutos tentar de novo. */
export async function hit(
  { db, env }: { db: AppDb; env: Env },
  key: string,
  limit: Limit,
): Promise<void> {
  const at = now();
  const [row] = await db.select().from(rateLimits).where(eq(rateLimits.key, key));
  if (!row || at - row.windowStart >= limit.windowMs) {
    await db
      .insert(rateLimits)
      .values({ key, windowStart: at, count: 1 })
      .onConflictDoUpdate({ target: rateLimits.key, set: { windowStart: at, count: 1 } });
    return;
  }
  if (row.count >= maxFor(limit, env)) {
    const minutes = Math.max(1, Math.ceil((row.windowStart + limit.windowMs - at) / 60_000));
    throw new AppError(429, `Muitas tentativas. Tente de novo em ${minutes} min.`);
  }
  await db
    .update(rateLimits)
    .set({ count: sql`${rateLimits.count} + 1` })
    .where(eq(rateLimits.key, key));
}
