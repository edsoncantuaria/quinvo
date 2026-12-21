import { and, asc, count, desc, eq, isNotNull, or, sql } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { charges, events, orders, questions, users } from '../db/schema';
import type { Charge, Order, User } from '../db/schema';
import { platformFee, providerShare } from '../domain/payment-plan';
import { sideOf } from './order-list';
import type { Side } from './order-list';

export interface Counterpart {
  name: string;
  role: User['role'];
  since: number;
  oficio: string | null;
  bio: string | null;
  foto: string | null;
  completed: number;
  disputes: number;
  ratings: number;
  averageStars: number | null;
}

export interface QuestionView {
  id: number;
  text: string;
  answer: string | null;
  mine: boolean;
  authorName: string;
  canAnswer: boolean;
}

export interface ChargeView {
  id: string;
  kind: Charge['kind'];
  status: Charge['status'];
  amountCents: number;
  installments: number;
  pixPayload: string | null;
  qrImage: string | null;
  invoiceUrl: string | null;
  dueAt: number;
  paidAt: number | null;
  /** Identificador no provedor: só aparece nos detalhes técnicos. */
  externalId: string;
}

export interface OrderView {
  id: number;
  title: string;
  detail: string;
  photo: string | null;
  neighborhood: string;
  address: string | null;
  scheduledAt: number;
  scheduledProposedAt: number | null;
  amountCents: number;
  state: Order['state'];
  payMode: Order['payMode'];
  installments: number;
  side: Side;
  clientName: string;
  counterpart: Counterpart | null;
  dates: Pick<
    Order,
    | 'createdAt'
    | 'acceptedAt'
    | 'expiresAt'
    | 'paidAt'
    | 'markedDoneAt'
    | 'disputedAt'
    | 'completedAt'
    | 'cancelledAt'
  >;
  rating: { stars: number; text: string } | null;
  split: { providerCents: number; feeCents: number };
  paidCents: number;
  current: ChargeView | null;
  trail: ChargeView[];
  questions: QuestionView[];
  events: { at: number; title: string; note: string; code: string }[];
  can: Record<string, boolean>;
}

const chargeView = (charge: Charge): ChargeView => ({
  id: charge.id,
  kind: charge.kind,
  status: charge.status,
  amountCents: charge.amountCents,
  installments: charge.installments,
  pixPayload: charge.pixPayload,
  qrImage: charge.qrImage,
  invoiceUrl: charge.invoiceUrl,
  dueAt: charge.dueAt,
  paidAt: charge.paidAt,
  externalId: charge.externalId,
});

async function counterpartOf(db: AppDb, order: Order, user: User): Promise<Counterpart | null> {
  const otherId = user.id === order.clientId ? order.providerId : order.clientId;
  if (!otherId) return null;
  const [other] = await db.select().from(users).where(eq(users.id, otherId));
  if (!other) return null;
  const mine = other.role === 'prestador' ? orders.providerId : orders.clientId;
  const [stats] = await db
    .select({
      completed: count(sql`case when ${orders.state} = 'completed' then 1 end`),
      disputes: count(orders.disputedAt),
      ratings: count(orders.ratingStars),
      average: sql<number | null>`avg(${orders.ratingStars})`,
    })
    .from(orders)
    .where(eq(mine, other.id));
  return {
    name: other.name,
    role: other.role,
    since: other.createdAt,
    oficio: other.oficio,
    bio: other.bio,
    foto: other.foto,
    completed: stats?.completed ?? 0,
    disputes: stats?.disputes ?? 0,
    ratings: stats?.ratings ?? 0,
    averageStars: stats?.average ?? null,
  };
}

async function questionsOf(db: AppDb, order: Order, user: User): Promise<QuestionView[]> {
  const sees = user.id === order.clientId || user.id === order.providerId;
  const rows = await db
    .select({ q: questions, author: users.name })
    .from(questions)
    .innerJoin(users, eq(users.id, questions.authorId))
    .where(and(eq(questions.orderId, order.id), sees ? undefined : eq(questions.authorId, user.id)))
    .orderBy(asc(questions.id));
  return rows.map(({ q, author }) => ({
    id: q.id,
    text: q.text,
    answer: q.answer,
    mine: q.authorId === user.id,
    authorName: author,
    canAnswer: sees && q.authorId !== user.id && !q.answer,
  }));
}

function capabilities(
  order: Order,
  user: User,
  pending: Charge | undefined,
): Record<string, boolean> {
  const client = user.id === order.clientId;
  const provider = user.id === order.providerId;
  const half = order.payMode === 'half';
  const open = order.state === 'open';
  const confirmed = order.state === 'confirmed';
  const markedDone = Boolean(order.markedDoneAt);
  return {
    accept: user.role === 'prestador' && open,
    decline: user.role === 'prestador' && open,
    cancel: client && (open || order.state === 'awaiting_payment'),
    reopen: client && order.state === 'expired',
    changePayMode: client && order.state === 'awaiting_payment',
    reschedule:
      client &&
      (open || (confirmed && !order.disputedAt)) &&
      !order.scheduledProposedAt,
    rescheduleAnswer: provider && confirmed && Boolean(order.scheduledProposedAt),
    paySecondHalf: client && confirmed && half && !pending,
    markDone: provider && confirmed && !half && !markedDone,
    confirm: client && confirmed && !half && markedDone && !order.disputedAt,
    dispute: client && confirmed && !half && markedDone && !order.disputedAt,
    rate: client && order.state === 'completed' && order.ratingStars === null,
    ask: !['completed', 'expired', 'cancelled'].includes(order.state),
    receipt: order.state === 'completed',
  };
}

export async function orderView(db: AppDb, order: Order, user: User): Promise<OrderView> {
  const [client] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, order.clientId));
  const rows = await db
    .select()
    .from(charges)
    .where(eq(charges.orderId, order.id))
    .orderBy(asc(charges.createdAt));
  const pending = rows.find((row) => row.status === 'pending');
  const log = await db
    .select()
    .from(events)
    .where(eq(events.orderId, order.id))
    .orderBy(desc(events.at), desc(events.id))
    .limit(30);
  const knowsAddress =
    user.id === order.clientId || ['confirmed', 'completed'].includes(order.state);
  return {
    id: order.id,
    title: order.title,
    detail: order.detail,
    photo: order.photo,
    neighborhood: order.neighborhood,
    address: knowsAddress ? order.address : null,
    scheduledAt: order.scheduledAt,
    scheduledProposedAt: order.scheduledProposedAt,
    amountCents: order.amountCents,
    state: order.state,
    payMode: order.payMode,
    installments: order.installments,
    side: sideOf(order, user),
    clientName: client?.name ?? '',
    counterpart: await counterpartOf(db, order, user),
    dates: {
      createdAt: order.createdAt,
      acceptedAt: order.acceptedAt,
      expiresAt: order.expiresAt,
      paidAt: order.paidAt,
      markedDoneAt: order.markedDoneAt,
      disputedAt: order.disputedAt,
      completedAt: order.completedAt,
      cancelledAt: order.cancelledAt,
    },
    rating:
      order.ratingStars === null
        ? null
        : { stars: order.ratingStars, text: order.ratingText ?? '' },
    split: {
      providerCents: providerShare(order.amountCents),
      feeCents: platformFee(order.amountCents),
    },
    paidCents: rows
      .filter((row) => row.status === 'paid')
      .reduce((total, row) => total + row.amountCents, 0),
    current: pending ? chargeView(pending) : null,
    trail: rows.map(chargeView),
    questions: await questionsOf(db, order, user),
    events: log.map(({ at, title, note, code }) => ({ at, title, note, code })),
    can: capabilities(order, user, pending),
  };
}

/** Eventos de todos os pedidos de quem está logado (tela "Eventos de pagamento"). */
export async function eventsOf(db: AppDb, user: User, query: string) {
  const mine =
    user.role === 'cliente' ? eq(orders.clientId, user.id) : eq(orders.providerId, user.id);
  const term = `%${query.replace(/[%_]/g, '')}%`;
  return db
    .select({ at: events.at, title: events.title, note: events.note, code: events.code })
    .from(events)
    .innerJoin(orders, eq(orders.id, events.orderId))
    .where(
      and(
        isNotNull(events.orderId),
        mine,
        query ? or(sql`${events.title} like ${term}`, sql`${events.note} like ${term}`) : undefined,
      ),
    )
    .orderBy(desc(events.at), desc(events.id))
    .limit(100);
}
