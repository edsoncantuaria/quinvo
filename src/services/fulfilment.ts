import { and, eq, isNull } from 'drizzle-orm';
import { RATE_LIMITS } from '../config';
import { hit } from '../auth/rate-limit';
import { orders } from '../db/schema';
import type { Order, User } from '../db/schema';
import { secondHalfCharge } from '../domain/payment-plan';
import { AppError, conflict } from '../lib/http';
import { now } from '../lib/time';
import { isClientOf, isProviderOf, loadVisibleOrder } from './access';
import { asGatewayError, openCharge, pendingCharge } from './charges';
import type { Deps } from './context';
import { completeOrder } from './settlement';
import type { z } from 'zod';
import type { ratingSchema } from '../lib/validation';

const confirmed = (order: Order): void => {
  if (order.state !== 'confirmed') throw conflict('Essa ação só vale para pedidos confirmados.');
};

/** Pagamento em duas metades: o serviço só é confirmado quando a segunda metade é paga. */
const halfPlan = (order: Order): boolean => order.payMode === 'half';

export async function markDone(deps: Deps, user: User, orderId: number): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isProviderOf(order, user))
    throw new AppError(403, 'Só quem faz o serviço marca como feito.');
  confirmed(order);
  if (halfPlan(order))
    throw conflict('Neste pedido o serviço é confirmado quando o cliente paga a segunda metade.');
  await deps.db
    .update(orders)
    .set({ markedDoneAt: now() })
    .where(and(eq(orders.id, orderId), eq(orders.state, 'confirmed'), isNull(orders.markedDoneAt)));
}

export async function confirmService(deps: Deps, user: User, orderId: number): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isClientOf(order, user)) throw new AppError(403, 'Só quem pediu confirma o serviço.');
  confirmed(order);
  if (halfPlan(order)) throw conflict('Para confirmar, pague a segunda metade.');
  if (!order.markedDoneAt) throw conflict('O prestador ainda não marcou o serviço como feito.');
  if (order.disputedAt) throw conflict('Há uma disputa aberta; o suporte decide.');
  await completeOrder(deps, order);
}

export async function openDispute(deps: Deps, user: User, orderId: number): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isClientOf(order, user)) throw new AppError(403, 'Só quem pediu abre disputa.');
  confirmed(order);
  if (!order.markedDoneAt)
    throw conflict('Só dá para abrir disputa depois que o prestador marcar como feito.');
  await deps.db
    .update(orders)
    .set({ disputedAt: now() })
    .where(and(eq(orders.id, orderId), eq(orders.state, 'confirmed'), isNull(orders.disputedAt)));
}

/** Gera o Pix da metade que falta. Se já existe um aberto, devolve o mesmo (nada duplica). */
export async function startSecondPayment(deps: Deps, user: User, orderId: number): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isClientOf(order, user)) throw new AppError(403, 'Só quem pediu paga.');
  confirmed(order);
  if (!halfPlan(order)) throw conflict('Este pedido já foi pago por inteiro.');
  if (await pendingCharge(deps, orderId)) return;
  await hit(deps, `charge:${user.id}`, RATE_LIMITS.charge);
  try {
    await openCharge(deps, order, secondHalfCharge(order.amountCents));
  } catch (error) {
    throw asGatewayError(error);
  }
}

export async function rateService(
  deps: Deps,
  user: User,
  orderId: number,
  input: z.infer<typeof ratingSchema>,
): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isClientOf(order, user)) throw new AppError(403, 'Só quem pediu avalia.');
  if (order.state !== 'completed') throw conflict('Dá para avaliar depois que o serviço termina.');
  const updated = await deps.db
    .update(orders)
    .set({ ratingStars: input.stars, ratingText: input.text })
    .where(and(eq(orders.id, orderId), isNull(orders.ratingStars)))
    .returning({ id: orders.id });
  if (!updated.length) throw conflict('Esse serviço já foi avaliado.');
}
