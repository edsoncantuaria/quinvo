import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const ORDER_STATES = [
  'open',
  'awaiting_payment',
  'confirmed',
  'completed',
  'expired',
  'cancelled',
] as const;
export type OrderState = (typeof ORDER_STATES)[number];
export type PayMode = 'full' | 'half' | 'card';
export type Role = 'cliente' | 'prestador';
export type ChargeKind = 'full' | 'first_half' | 'second_half' | 'card';
export type ChargeStatus = 'pending' | 'paid' | 'expired' | 'cancelled';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<Role>().notNull(),
  cpf: text('cpf').notNull(),
  phone: text('phone').notNull(),
  oficio: text('oficio'),
  bio: text('bio'),
  foto: text('foto'),
  asaasCustomerId: text('asaas_customer_id'),
  walletId: text('wallet_id'),
  createdAt: integer('created_at').notNull(),
});

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: text('user_id').notNull(),
  expiresAt: integer('expires_at').notNull(),
});

export const passwordResets = sqliteTable('password_resets', {
  tokenHash: text('token_hash').primaryKey(),
  userId: text('user_id').notNull(),
  expiresAt: integer('expires_at').notNull(),
  usedAt: integer('used_at'),
});

export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: integer('window_start').notNull(),
  count: integer('count').notNull(),
});

export const orders = sqliteTable('orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  clientId: text('client_id').notNull(),
  providerId: text('provider_id'),
  title: text('title').notNull(),
  detail: text('detail').notNull(),
  neighborhood: text('neighborhood').notNull(),
  address: text('address').notNull(),
  photo: text('photo'),
  scheduledAt: integer('scheduled_at').notNull(),
  scheduledProposedAt: integer('scheduled_proposed_at'),
  scheduledProposedBy: text('scheduled_proposed_by'),
  amountCents: integer('amount_cents').notNull(),
  state: text('state').$type<OrderState>().notNull(),
  payMode: text('pay_mode').$type<PayMode>().notNull().default('full'),
  installments: integer('installments').notNull().default(2),
  createdAt: integer('created_at').notNull(),
  acceptedAt: integer('accepted_at'),
  expiresAt: integer('expires_at'),
  paidAt: integer('paid_at'),
  markedDoneAt: integer('marked_done_at'),
  disputedAt: integer('disputed_at'),
  completedAt: integer('completed_at'),
  cancelledAt: integer('cancelled_at'),
  ratingStars: integer('rating_stars'),
  ratingText: text('rating_text'),
});

export const declines = sqliteTable('declines', {
  orderId: integer('order_id').notNull(),
  providerId: text('provider_id').notNull(),
});

export const questions = sqliteTable('questions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orderId: integer('order_id').notNull(),
  authorId: text('author_id').notNull(),
  text: text('text').notNull(),
  answer: text('answer'),
  createdAt: integer('created_at').notNull(),
  answeredAt: integer('answered_at'),
});

export const charges = sqliteTable('charges', {
  id: text('id').primaryKey(),
  orderId: integer('order_id').notNull(),
  kind: text('kind').$type<ChargeKind>().notNull(),
  amountCents: integer('amount_cents').notNull(),
  providerCents: integer('provider_cents').notNull(),
  feeCents: integer('fee_cents').notNull(),
  installments: integer('installments').notNull().default(1),
  status: text('status').$type<ChargeStatus>().notNull(),
  externalId: text('external_id').notNull(),
  pixPayload: text('pix_payload'),
  qrImage: text('qr_image'),
  invoiceUrl: text('invoice_url'),
  dueAt: integer('due_at').notNull(),
  createdAt: integer('created_at').notNull(),
  paidAt: integer('paid_at'),
});

export const events = sqliteTable('events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  at: integer('at').notNull(),
  kind: text('kind').notNull(),
  orderId: integer('order_id'),
  title: text('title').notNull(),
  note: text('note').notNull(),
  code: text('code').notNull(),
});

export const ledger = sqliteTable('ledger', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull(),
  orderId: integer('order_id').notNull(),
  kind: text('kind').$type<'reserve' | 'release'>().notNull(),
  amountCents: integer('amount_cents').notNull(),
  note: text('note').notNull(),
  createdAt: integer('created_at').notNull(),
});

export type User = typeof users.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Charge = typeof charges.$inferSelect;
