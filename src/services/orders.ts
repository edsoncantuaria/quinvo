import { and, eq } from 'drizzle-orm';
import { PIX_TTL_MS, RATE_LIMITS } from '../config';
import { hit } from '../auth/rate-limit';
import { declines, orders } from '../db/schema';
import type { Order, User } from '../db/schema';
import { canTransition } from '../domain/order-state';
import { firstCharge, isValidInstallments } from '../domain/payment-plan';
import { AppError, conflict } from '../lib/http';
import { now } from '../lib/time';
import { isClientOf, loadVisibleOrder } from './access';
import {
  asGatewayError,
  claimCharge,
  openCharge,
  pendingCharge,
  removeAtProvider,
  retireCharge,
  unclaimCharge,
} from './charges';
import type { Deps } from './context';
import { logEvent } from './events';
import type { z } from 'zod';
import type { newOrderSchema, payModeSchema } from '../lib/validation';

const requireRole = (user: User, role: User['role'], message: string): void => {
  if (user.role !== role) throw new AppError(403, message);
};

export async function createOrder(
  deps: Deps,
  user: User,
  input: z.infer<typeof newOrderSchema>,
): Promise<Order> {
  requireRole(user, 'cliente', 'Só quem pede serviços publica pedidos.');
  const [order] = await deps.db
    .insert(orders)
    .values({ ...input, clientId: user.id, state: 'open', createdAt: now() })
    .returning();
  if (!order) throw new Error('O pedido não foi gravado.');
  return order;
}

/** O primeiro prestador a aceitar ganha o encaixe; só então a cobrança nasce. */
export async function acceptOrder(deps: Deps, user: User, orderId: number): Promise<void> {
  requireRole(user, 'prestador', 'Só prestadores aceitam pedidos.');
  await hit(deps, `charge:${user.id}`, RATE_LIMITS.charge);
  await loadVisibleOrder(deps.db, user, orderId);
  const at = now();
  const [claimed] = await deps.db
    .update(orders)
    .set({
      providerId: user.id,
      state: 'awaiting_payment',
      acceptedAt: at,
      expiresAt: at + PIX_TTL_MS,
      payMode: 'full',
    })
    .where(and(eq(orders.id, orderId), eq(orders.state, 'open')))
    .returning();
  if (!claimed) throw conflict('Outro prestador acabou de aceitar, ou o pedido saiu do ar.');
  try {
    await openCharge(
      deps,
      claimed,
      firstCharge(claimed.amountCents, 'full', 2),
      claimed.expiresAt ?? at + PIX_TTL_MS,
    );
  } catch (error) {
    await deps.db
      .update(orders)
      .set({ providerId: null, state: 'open', acceptedAt: null, expiresAt: null })
      .where(and(eq(orders.id, orderId), eq(orders.state, 'awaiting_payment')));
    throw asGatewayError(error);
  }
}

export async function declineOrder(deps: Deps, user: User, orderId: number): Promise<void> {
  requireRole(user, 'prestador', 'Só prestadores recusam pedidos.');
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (order.state !== 'open')
    throw conflict('Esse pedido já tem prestador; não dá mais para recusar.');
  await deps.db.insert(declines).values({ orderId, providerId: user.id }).onConflictDoNothing();
}

/** Cancela antes do pagamento: a cobrança sai do ar primeiro, depois o pedido. */
export async function cancelOrder(deps: Deps, user: User, orderId: number): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isClientOf(order, user)) throw new AppError(403, 'Só quem pediu pode cancelar.');
  if (!canTransition(order.state, 'cancel'))
    throw conflict('Esse pedido não pode mais ser cancelado.');
  const charge = await pendingCharge(deps, orderId);
  if (charge && !(await retireCharge(deps, charge, 'cancelled'))) {
    throw conflict(
      'O pagamento acabou de chegar; o pedido está confirmado e não pode ser cancelado.',
    );
  }
  await deps.db
    .update(orders)
    .set({ state: 'cancelled', cancelledAt: now(), expiresAt: null })
    .where(eq(orders.id, orderId));
  if (charge) {
    await logEvent(deps.db, {
      kind: 'charge_cancelled',
      orderId,
      title: `Cobrança removida · pedido ${orderId}`,
      note: 'Pedido cancelado antes do pagamento',
      code: '200',
    });
  }
}

/** Pedido que venceu sem pagamento volta para a lista dos prestadores, sem cobrança. */
export async function reopenOrder(deps: Deps, user: User, orderId: number): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isClientOf(order, user)) throw new AppError(403, 'Só quem pediu pode publicar de novo.');
  if (!canTransition(order.state, 'reopen'))
    throw conflict('Só pedidos vencidos podem ser publicados de novo.');
  await deps.db
    .update(orders)
    .set({
      state: 'open',
      providerId: null,
      acceptedAt: null,
      expiresAt: null,
      payMode: 'full',
      installments: 2,
    })
    .where(and(eq(orders.id, orderId), eq(orders.state, 'expired')));
}

/** Remarcação: antes do aceite, quem pediu muda a data direto; depois do pagamento, a proposta precisa do aceite de quem faz. */
export async function rescheduleOrder(
  deps: Deps,
  user: User,
  orderId: number,
  scheduledAt: number,
): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isClientOf(order, user)) throw new AppError(403, 'Só quem pediu pode remarcar.');
  if (!['open', 'confirmed'].includes(order.state))
    throw conflict(
      'Só dá para remarcar enquanto o pedido está aberto ou confirmado, antes da conclusão.',
    );
  if (order.scheduledProposedAt)
    throw conflict('Já existe uma data proposta, aguardando o prestador aceitar.');
  if (order.state === 'open') {
    await deps.db
      .update(orders)
      .set({ scheduledAt, scheduledProposedAt: null, scheduledProposedBy: null })
      .where(eq(orders.id, orderId));
    await logEvent(deps.db, {
      kind: 'order_rescheduled',
      orderId,
      title: `Data remarcada · pedido ${orderId}`,
      note: `De ${new Date(order.scheduledAt).toISOString()} para ${new Date(scheduledAt).toISOString()}, sem cobrança aberta`,
      code: '200',
    });
    return;
  }
  await deps.db
    .update(orders)
    .set({ scheduledProposedAt: scheduledAt, scheduledProposedBy: user.id })
    .where(eq(orders.id, orderId));
  await logEvent(deps.db, {
    kind: 'order_reschedule_proposed',
    orderId,
    title: `Remarcação proposta · pedido ${orderId}`,
    note: `Nova data proposta: ${new Date(scheduledAt).toISOString()}; aguarda aceite do prestador`,
    code: '200',
  });
}

/** Resposta do prestador à proposta de remarcação: aplica ou mantém a data atual. */
export async function answerReschedule(
  deps: Deps,
  user: User,
  orderId: number,
  accept: boolean,
): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (user.id !== order.providerId)
    throw new AppError(403, 'Só o prestador do pedido responde à remarcação.');
  if (order.state !== 'confirmed' || !order.scheduledProposedAt)
    throw conflict('Não há remarcação pendente neste pedido.');
  const nova = order.scheduledProposedAt;
  await deps.db
    .update(orders)
    .set({
      scheduledAt: accept ? nova : order.scheduledAt,
      scheduledProposedAt: null,
      scheduledProposedBy: null,
    })
    .where(eq(orders.id, orderId));
  await logEvent(deps.db, {
    kind: accept ? 'order_rescheduled' : 'order_reschedule_kept',
    orderId,
    title: accept ? `Data remarcada · pedido ${orderId}` : `Data mantida · pedido ${orderId}`,
    note: accept
      ? `Prestador aceitou a nova data (${new Date(nova).toISOString()})`
      : `Prestador manteve a data atual (${new Date(order.scheduledAt).toISOString()})`,
    code: '200',
  });
}

/** Troca a forma de pagamento: a cobrança nova entra no mesmo prazo e só então a antiga sai do provedor. */
export async function changePayMode(
  deps: Deps,
  user: User,
  orderId: number,
  input: z.infer<typeof payModeSchema>,
): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (!isClientOf(order, user)) throw new AppError(403, 'Só quem pediu escolhe como pagar.');
  if (order.state !== 'awaiting_payment')
    throw conflict('A forma de pagamento só muda enquanto o pagamento está aberto.');
  const installments = input.installments ?? order.installments;
  if (input.payMode === 'card' && !isValidInstallments(installments))
    throw new AppError(422, 'Escolha de 2 a 12 parcelas.', 'installments');
  await hit(deps, `charge:${user.id}`, RATE_LIMITS.charge);
  const old = await pendingCharge(deps, orderId);
  if (old && !(await claimCharge(deps, old, 'cancelled')))
    throw conflict('O pagamento acabou de chegar.');
  try {
    await openCharge(
      deps,
      order,
      firstCharge(order.amountCents, input.payMode, installments),
      order.expiresAt ?? undefined,
    );
  } catch (error) {
    if (old) await unclaimCharge(deps, old.id);
    throw asGatewayError(error);
  }
  if (old) await removeAtProvider(deps, old);
  await deps.db
    .update(orders)
    .set({ payMode: input.payMode, installments })
    .where(eq(orders.id, orderId));
}
