import { and, eq } from 'drizzle-orm';
import { charges } from '../db/schema';
import type { Charge, Order } from '../db/schema';
import { now } from '../lib/time';
import { unclaimCharge } from './charges';
import type { Deps } from './context';
import { logEvent } from './events';

/** A reserva só entra se o pedido ainda está no estado em que o pagamento faz sentido. */
const reserveStatement = (
  db: D1Database,
  order: Order,
  charge: Charge,
  note: string,
  expectedState: string,
) =>
  db
    .prepare(
      `INSERT INTO ledger (user_id, order_id, kind, amount_cents, note, created_at)
       SELECT ?1, ?2, 'reserve', ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM orders WHERE id = ?2 AND state = ?6)`,
    )
    .bind(order.providerId, order.id, charge.providerCents, note, now(), expectedState);

/** Libera tudo que ficou reservado no pedido e o encerra. Os dois passos são uma transação só. */
const completeStatements = (db: D1Database, order: Order, note: string): D1PreparedStatement[] => [
  db
    .prepare(
      `INSERT INTO ledger (user_id, order_id, kind, amount_cents, note, created_at)
       SELECT ?1, ?2, 'release',
         (SELECT COALESCE(SUM(CASE WHEN kind = 'reserve' THEN amount_cents ELSE -amount_cents END), 0) FROM ledger WHERE order_id = ?2),
         ?3, ?4
       WHERE EXISTS (SELECT 1 FROM orders WHERE id = ?2 AND state = 'confirmed')`,
    )
    .bind(order.providerId, order.id, note, now()),
  db
    .prepare(
      "UPDATE orders SET state = 'completed', completed_at = ?1 WHERE id = ?2 AND state = 'confirmed'",
    )
    .bind(now(), order.id),
];

const releaseNote = (order: Order): string =>
  order.payMode === 'half' ? 'Segunda metade paga; serviço concluído' : 'Serviço concluído';

async function logRelease(deps: Deps, orderId: number): Promise<void> {
  await logEvent(deps.db, {
    kind: 'order_released',
    orderId,
    title: `Repasse liberado · pedido ${orderId}`,
    note: 'Serviço concluído',
    code: 'job',
  });
}

/** Cliente confirmou, ou passaram 48 h sem disputa. Devolve false se outro caminho chegou antes. */
export async function completeOrder(deps: Deps, order: Order): Promise<boolean> {
  if (order.state !== 'confirmed' || !order.providerId) return false;
  const [release, close] = await deps.env.DB.batch(
    completeStatements(deps.env.DB, order, releaseNote(order)),
  );
  if (!close?.meta.changes || !release?.meta.changes) return false;
  await logRelease(deps, order.id);
  return true;
}

export type SettleResult = 'settled' | 'late' | 'duplicate';

const reserveNote = (charge: Charge): string =>
  ({
    second_half: 'Segunda metade paga por Pix',
    first_half: 'Primeira metade paga por Pix',
    full: 'Pagamento confirmado',
    card: 'Pagamento no cartão confirmado',
  })[charge.kind];

/**
 * Pagamento confirmado pelo provedor. A cobrança é o árbitro: só quem a tira de "pending" segue,
 * então avisos repetidos não mudam nada. Pagamento fora do prazo fica registrado e o pedido não muda.
 * O resto (pedido e livro-caixa) vai numa transação; se falhar, a cobrança volta a pending e o provedor tenta de novo.
 */
export async function settleCharge(
  deps: Deps,
  charge: Charge,
  order: Order,
): Promise<SettleResult> {
  const claimed = await deps.db
    .update(charges)
    .set({ status: 'paid', paidAt: now() })
    .where(and(eq(charges.id, charge.id), eq(charges.status, 'pending')))
    .returning({ id: charges.id });
  if (!claimed.length) {
    const [current] = await deps.db
      .select({ status: charges.status })
      .from(charges)
      .where(eq(charges.id, charge.id));
    return current?.status === 'paid' ? 'duplicate' : 'late';
  }
  const db = deps.env.DB;
  const second = charge.kind === 'second_half';
  const reserve = reserveStatement(
    db,
    order,
    charge,
    reserveNote(charge),
    second ? 'confirmed' : 'awaiting_payment',
  );
  const closing = second
    ? completeStatements(db, order, releaseNote(order))
    : [
        db
          .prepare(
            "UPDATE orders SET state = 'confirmed', paid_at = ?1, expires_at = NULL WHERE id = ?2 AND state = 'awaiting_payment'",
          )
          .bind(now(), order.id),
      ];
  let results: D1Result[];
  try {
    results = await db.batch([reserve, ...closing]);
  } catch (error) {
    await unclaimCharge(deps, charge.id);
    throw error;
  }
  if (!results[0]?.meta.changes) return 'late';
  if (second) await logRelease(deps, order.id);
  return 'settled';
}
