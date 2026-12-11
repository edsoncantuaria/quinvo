import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { RELEASE_WINDOW_MS } from '../config';
import { requireUser } from '../auth/middleware';
import type { AppBindings } from '../auth/middleware';
import { charges, orders } from '../db/schema';
import { AppError, conflict } from '../lib/http';
import { now } from '../lib/time';
import { loadVisibleOrder } from '../services/access';
import { orderView } from '../services/order-view';
import { pendingCharge } from '../services/charges';
import { sweep } from '../services/sweep';
import { handleWebhook } from '../services/webhook';
import { depsOf, orderIdParam } from './parse';

/** Simulações do modo demonstração: fazem o que o Asaas e o relógio fariam sozinhos. */
export const demoRoutes = new Hono<AppBindings>();
demoRoutes.use('*', requireUser);
demoRoutes.use('*', async (c, next) => {
  if (c.env.DEMO_MODE !== '1') throw new AppError(404, 'Não encontrado.');
  await next();
});

const simulations = {
  /** Entrega ao webhook o mesmo aviso que o Asaas mandaria, pelo mesmo caminho do aviso real. */
  async pay(deps: ReturnType<typeof depsOf>, orderId: number) {
    const charge = await pendingCharge(deps, orderId);
    if (!charge) throw conflict('Não há cobrança aberta neste pedido.');
    await handleWebhook(deps, {
      id: `evt_demo_${crypto.randomUUID().slice(0, 12)}`,
      event: 'PAYMENT_RECEIVED',
      payment: { id: charge.externalId },
    });
  },
  async expire(deps: ReturnType<typeof depsOf>, orderId: number) {
    const charge = await pendingCharge(deps, orderId);
    if (!charge) throw conflict('Não há prazo correndo neste pedido.');
    await deps.db
      .update(charges)
      .set({ dueAt: now() - 1 })
      .where(eq(charges.id, charge.id));
    await deps.db
      .update(orders)
      .set({ expiresAt: now() - 1 })
      .where(eq(orders.id, orderId));
    await sweep(deps);
  },
  async window(deps: ReturnType<typeof depsOf>, orderId: number) {
    await deps.db
      .update(orders)
      .set({ markedDoneAt: now() - RELEASE_WINDOW_MS - 1_000 })
      .where(eq(orders.id, orderId));
    await sweep(deps);
  },
};

for (const [name, run] of Object.entries(simulations)) {
  demoRoutes.post(`/orders/:id/${name}`, async (c) => {
    const deps = depsOf(c);
    const id = orderIdParam(c);
    const user = c.get('user');
    const order = await loadVisibleOrder(deps.db, user, id);
    if (order.clientId !== user.id && order.providerId !== user.id)
      throw new AppError(403, 'Só quem está no pedido pode simular.');
    await run(deps, id);
    return c.json({
      order: await orderView(deps.db, await loadVisibleOrder(deps.db, user, id), user),
    });
  });
}
