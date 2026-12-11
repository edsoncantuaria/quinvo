import { and, eq } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { declines, orders } from '../db/schema';
import type { Order, User } from '../db/schema';
import { notFound } from '../lib/http';

/** Cliente vê os próprios pedidos; prestador vê os que aceitou e os abertos que não recusou. */
export async function loadVisibleOrder(db: AppDb, user: User, orderId: number): Promise<Order> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) throw notFound();
  if (user.id === order.clientId || user.id === order.providerId) return order;
  if (user.role === 'prestador' && order.state === 'open') {
    const [declined] = await db
      .select()
      .from(declines)
      .where(and(eq(declines.orderId, orderId), eq(declines.providerId, user.id)));
    if (!declined) return order;
  }
  throw notFound();
}

export const isClientOf = (order: Order, user: User): boolean => order.clientId === user.id;
export const isProviderOf = (order: Order, user: User): boolean => order.providerId === user.id;
