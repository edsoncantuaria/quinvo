import { and, desc, eq, inArray, like, notExists, or, sql } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { declines, orders } from '../db/schema';
import type { Order, OrderState, User } from '../db/schema';
import type { OrderGroup } from '../domain/order-state';

const STATES_BY_GROUP: Record<OrderGroup, OrderState[]> = {
  abertos: ['open'],
  curso: ['awaiting_payment', 'confirmed'],
  encerrados: ['completed', 'expired', 'cancelled'],
};

export type Side = 'pede' | 'faz' | 'livre';

export interface OrderListItem {
  id: number;
  title: string;
  amountCents: number;
  state: OrderState;
  neighborhood: string;
  photo: string | null;
  scheduledAt: number;
  expiresAt: number | null;
  side: Side;
}

export const sideOf = (order: Order, user: User): Side => {
  if (order.clientId === user.id) return 'pede';
  return order.providerId === user.id ? 'faz' : 'livre';
};

/** Cliente: os seus pedidos. Prestador: os que aceitou mais os abertos que não recusou. */
function scope(db: AppDb, user: User) {
  if (user.role === 'cliente') return eq(orders.clientId, user.id);
  const declinedByMe = db
    .select({ one: sql`1` })
    .from(declines)
    .where(and(eq(declines.orderId, orders.id), eq(declines.providerId, user.id)));
  return or(eq(orders.providerId, user.id), and(eq(orders.state, 'open'), notExists(declinedByMe)));
}

export async function listOrders(
  db: AppDb,
  user: User,
  query: string,
  filter: OrderGroup | 'todos',
): Promise<OrderListItem[]> {
  const term = `%${query.replace(/[%_]/g, '')}%`;
  const rows = await db
    .select()
    .from(orders)
    .where(
      and(
        scope(db, user),
        filter === 'todos' ? undefined : inArray(orders.state, STATES_BY_GROUP[filter]),
        query
          ? or(
              like(orders.title, term),
              like(orders.neighborhood, term),
              like(sql`cast(${orders.id} as text)`, term),
            )
          : undefined,
      ),
    )
    .orderBy(desc(orders.id))
    .limit(100);
  return rows.map((order) => ({
    id: order.id,
    title: order.title,
    amountCents: order.amountCents,
    state: order.state,
    neighborhood: order.neighborhood,
    photo: order.photo,
    scheduledAt: order.scheduledAt,
    expiresAt: order.expiresAt,
    side: sideOf(order, user),
  }));
}
