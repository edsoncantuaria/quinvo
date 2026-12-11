import { and, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import { RELEASE_WINDOW_MS } from '../config';
import { charges, orders } from '../db/schema';
import { now } from '../lib/time';
import { pendingCharge, retireCharge } from './charges';
import type { Deps } from './context';
import { logEvent } from './events';
import { completeOrder } from './settlement';

/** Pedidos sem pagamento no prazo: a cobrança sai do ar e o pedido expira, sem estorno a fazer. */
export async function expireDue(deps: Deps): Promise<number> {
  const due = await deps.db
    .select()
    .from(orders)
    .where(and(eq(orders.state, 'awaiting_payment'), lte(orders.expiresAt, now())));
  let expired = 0;
  for (const order of due) {
    const charge = await pendingCharge(deps, order.id);
    if (charge && !(await retireCharge(deps, charge, 'expired'))) continue;
    const moved = await deps.db
      .update(orders)
      .set({ state: 'expired' })
      .where(and(eq(orders.id, order.id), eq(orders.state, 'awaiting_payment')))
      .returning({ id: orders.id });
    if (!moved.length) continue;
    expired += 1;
    await logEvent(deps.db, {
      kind: 'order_expired',
      orderId: order.id,
      title: `Prazo vencido · pedido ${order.id}`,
      note: 'Cobrança removida pelo job de expiração',
      code: 'job',
    });
  }
  return expired;
}

/** A segunda metade que ninguém pagou no prazo sai do ar; o pedido continua confirmado. */
export async function expireStaleSecondHalves(deps: Deps): Promise<void> {
  const stale = await deps.db
    .select()
    .from(charges)
    .where(
      and(
        eq(charges.status, 'pending'),
        eq(charges.kind, 'second_half'),
        lte(charges.dueAt, now()),
      ),
    );
  for (const charge of stale) await retireCharge(deps, charge, 'expired');
}

/** Serviço marcado como feito há 48 h e sem disputa: o repasse é liberado sozinho. */
export async function releaseDue(deps: Deps): Promise<number> {
  const due = await deps.db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.state, 'confirmed'),
        isNotNull(orders.markedDoneAt),
        isNull(orders.disputedAt),
        lte(orders.markedDoneAt, now() - RELEASE_WINDOW_MS),
      ),
    );
  let released = 0;
  for (const order of due) if (await completeOrder(deps, order)) released += 1;
  return released;
}

export async function sweep(deps: Deps): Promise<{ expired: number; released: number }> {
  await expireStaleSecondHalves(deps);
  return { expired: await expireDue(deps), released: await releaseDue(deps) };
}
