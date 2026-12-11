import { eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { charges, orders } from '../db/schema';
import { sha256Hex, timingSafeEqual } from '../lib/crypto';
import { AppError } from '../lib/http';
import type { Deps } from './context';
import { logEvent } from './events';
import { settleCharge } from './settlement';

const PAID_EVENTS = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED']);

const payloadSchema = z.object({
  id: z.string().min(1).max(100),
  event: z.string().min(1).max(60),
  payment: z
    .object({ id: z.string().min(1).max(100), installment: z.string().max(100).nullish() })
    .optional(),
});

export type WebhookOutcome = 'processed' | 'duplicate' | 'late' | 'ignored';

/**
 * O Asaas autentica o webhook com o token escolhido no painel, enviado em `asaas-access-token`.
 * Comparar os SHA-256 dos dois valores mantém o tempo de resposta igual mesmo com tamanhos diferentes.
 * Sem token configurado o webhook fica fechado: é erro de configuração (503), não de quem chama.
 */
export async function checkWebhookToken(
  expected: string | undefined,
  received: string | undefined,
): Promise<void> {
  if (!expected) throw new AppError(503, 'ASAAS_WEBHOOK_TOKEN não está configurado.');
  if (!received || !timingSafeEqual(await sha256Hex(expected), await sha256Hex(received)))
    throw new AppError(401, 'Token do webhook inválido.');
}

/** Recebe um aviso do Asaas. Idempotente pelo estado da cobrança: um aviso repetido não muda nada. */
export async function handleWebhook(deps: Deps, body: unknown): Promise<WebhookOutcome> {
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, 'Corpo do webhook inválido.');
  const { event, payment } = parsed.data;
  if (!PAID_EVENTS.has(event) || !payment) return 'ignored';

  const [charge] = await deps.db
    .select()
    .from(charges)
    .where(
      or(eq(charges.externalId, payment.id), eq(charges.externalId, payment.installment ?? '')),
    );
  if (!charge) return 'ignored';
  const [order] = await deps.db.select().from(orders).where(eq(orders.id, charge.orderId));
  if (!order) return 'ignored';

  const result = await settleCharge(deps, charge, order);
  return record(deps, order.id, result === 'settled' ? 'processed' : result);
}

const NOTES: Record<Exclude<WebhookOutcome, 'ignored'>, string> = {
  processed: 'Processado; pedido confirmado',
  duplicate: 'Repetido pelo provedor; ignorado',
  late: 'Pago depois do prazo; o pedido não mudou. Estorno manual no Asaas',
};

async function record(
  deps: Deps,
  orderId: number,
  outcome: Exclude<WebhookOutcome, 'ignored'>,
): Promise<WebhookOutcome> {
  await logEvent(deps.db, {
    kind: `payment_${outcome}`,
    orderId,
    title: `Pagamento recebido · pedido ${orderId}`,
    note: NOTES[outcome],
    code: outcome === 'late' ? '409' : '200',
  });
  return outcome;
}
