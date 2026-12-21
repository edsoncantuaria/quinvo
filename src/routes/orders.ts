import { Hono } from 'hono';
import { requireUser } from '../auth/middleware';
import type { AppBindings } from '../auth/middleware';
import type { User } from '../db/schema';
import type { Deps } from '../services/context';
import { loadVisibleOrder } from '../services/access';
import { answerQuestion, askQuestion } from '../services/questions';
import {
  confirmService,
  markDone,
  openDispute,
  rateService,
  startSecondPayment,
} from '../services/fulfilment';
import { listOrders } from '../services/order-list';
import { orderView } from '../services/order-view';
import {
  acceptOrder,
  answerReschedule,
  cancelOrder,
  changePayMode,
  createOrder,
  declineOrder,
  reopenOrder,
  rescheduleOrder,
} from '../services/orders';
import { sweep } from '../services/sweep';
import {
  answerSchema,
  newOrderSchema,
  payModeSchema,
  questionSchema,
  ratingSchema,
  rescheduleSchema,
  searchSchema,
} from '../lib/validation';
import { depsOf, orderIdParam, parseBody, parseQuery } from './parse';

export const orderRoutes = new Hono<AppBindings>();
orderRoutes.use('*', requireUser);

orderRoutes.get('/orders', async (c) => {
  const { q, filter } = parseQuery(c, searchSchema);
  await sweep(depsOf(c));
  return c.json({ orders: await listOrders(c.get('db'), c.get('user'), q, filter) });
});

orderRoutes.post('/orders', async (c) => {
  const order = await createOrder(depsOf(c), c.get('user'), await parseBody(c, newOrderSchema));
  return c.json({ id: order.id }, 201);
});

orderRoutes.get('/orders/:id', async (c) => {
  const deps = depsOf(c);
  await sweep(deps);
  const order = await loadVisibleOrder(deps.db, c.get('user'), orderIdParam(c));
  return c.json({ order: await orderView(deps.db, order, c.get('user')) });
});

type Action = (deps: Deps, user: User, orderId: number) => Promise<void>;

/** Ações simples do pedido: cada uma chama um caso de uso e devolve o pedido já atualizado. */
const actions: Record<string, Action> = {
  accept: acceptOrder,
  decline: declineOrder,
  cancel: cancelOrder,
  reopen: reopenOrder,
  'mark-done': markDone,
  confirm: confirmService,
  dispute: openDispute,
  'second-payment': startSecondPayment,
  'reschedule-accept': (deps, user, id) => answerReschedule(deps, user, id, true),
  'reschedule-decline': (deps, user, id) => answerReschedule(deps, user, id, false),
};

for (const [name, run] of Object.entries(actions)) {
  orderRoutes.post(`/orders/:id/${name}`, async (c) => {
    const deps = depsOf(c);
    const id = orderIdParam(c);
    await run(deps, c.get('user'), id);
    const order = await loadVisibleOrder(deps.db, c.get('user'), id).catch(() => null);
    return c.json({ order: order ? await orderView(deps.db, order, c.get('user')) : null });
  });
}

orderRoutes.post('/orders/:id/reschedule', async (c) => {
  const deps = depsOf(c);
  const id = orderIdParam(c);
  const { scheduledAt } = await parseBody(c, rescheduleSchema);
  await rescheduleOrder(deps, c.get('user'), id, scheduledAt);
  const order = await loadVisibleOrder(deps.db, c.get('user'), id).catch(() => null);
  return c.json({ order: order ? await orderView(deps.db, order, c.get('user')) : null });
});

orderRoutes.post('/orders/:id/pay-mode', async (c) => {
  const deps = depsOf(c);
  const id = orderIdParam(c);
  await changePayMode(deps, c.get('user'), id, await parseBody(c, payModeSchema));
  return c.json({
    order: await orderView(
      deps.db,
      await loadVisibleOrder(deps.db, c.get('user'), id),
      c.get('user'),
    ),
  });
});

orderRoutes.post('/orders/:id/rating', async (c) => {
  const deps = depsOf(c);
  const id = orderIdParam(c);
  await rateService(deps, c.get('user'), id, await parseBody(c, ratingSchema));
  return c.json({
    order: await orderView(
      deps.db,
      await loadVisibleOrder(deps.db, c.get('user'), id),
      c.get('user'),
    ),
  });
});

orderRoutes.post('/orders/:id/questions', async (c) => {
  const deps = depsOf(c);
  const id = orderIdParam(c);
  await askQuestion(deps, c.get('user'), id, (await parseBody(c, questionSchema)).text);
  return c.json(
    {
      order: await orderView(
        deps.db,
        await loadVisibleOrder(deps.db, c.get('user'), id),
        c.get('user'),
      ),
    },
    201,
  );
});

orderRoutes.post('/questions/:id/answer', async (c) => {
  const questionId = Number(c.req.param('id'));
  await answerQuestion(
    depsOf(c),
    c.get('user'),
    questionId,
    (await parseBody(c, answerSchema)).text,
  );
  return c.json({ ok: true });
});
