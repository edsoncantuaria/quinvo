import { and, eq } from 'drizzle-orm';
import { PIX_TTL_MS } from '../config';
import type { ChargeSpec } from '../domain/payment-plan';
import { charges, users } from '../db/schema';
import type { Charge, Order, User } from '../db/schema';
import { AppError, conflict } from '../lib/http';
import { now } from '../lib/time';
import { PaymentProviderError } from '../payments/provider';
import type { Payer } from '../payments/provider';
import type { Deps } from './context';
import { logEvent } from './events';

const payerOf = (user: User): Payer => ({
  name: user.name,
  email: user.email,
  cpf: user.cpf,
  phone: user.phone,
});

/** Cria no provedor, uma vez, o cadastro de pagador e a subconta de quem recebe. */
async function ensureAccounts(
  deps: Deps,
  client: User,
  provider: User,
): Promise<{ customerId: string; walletId: string }> {
  const { db, payments } = deps;
  let customerId = client.asaasCustomerId;
  if (!customerId) {
    customerId = await payments.createCustomer(payerOf(client));
    await db.update(users).set({ asaasCustomerId: customerId }).where(eq(users.id, client.id));
  }
  let walletId = provider.walletId;
  if (!walletId) {
    walletId = await payments.createSubaccount(payerOf(provider));
    await db.update(users).set({ walletId }).where(eq(users.id, provider.id));
  }
  return { customerId, walletId };
}

export const pendingCharge = async (deps: Deps, orderId: number): Promise<Charge | undefined> =>
  (
    await deps.db
      .select()
      .from(charges)
      .where(and(eq(charges.orderId, orderId), eq(charges.status, 'pending')))
  )[0];

async function loadParties(deps: Deps, order: Order): Promise<{ client: User; provider: User }> {
  const [client] = await deps.db.select().from(users).where(eq(users.id, order.clientId));
  const [provider] = await deps.db
    .select()
    .from(users)
    .where(eq(users.id, order.providerId ?? ''));
  if (!client || !provider) throw new AppError(409, 'O pedido ainda não tem um prestador.');
  return { client, provider };
}

/** Cria a cobrança no provedor e grava. Se a gravação falhar, a cobrança remota é desfeita. */
export async function openCharge(
  deps: Deps,
  order: Order,
  spec: ChargeSpec,
  dueAt = now() + PIX_TTL_MS,
): Promise<Charge> {
  const { client, provider } = await loadParties(deps, order);
  const { customerId, walletId } = await ensureAccounts(deps, client, provider);
  const id = crypto.randomUUID();
  const created = await deps.payments.createCharge({
    chargeId: id,
    orderId: order.id,
    description: `Quinvo · pedido ${order.id}: ${order.title}`.slice(0, 500),
    customerId,
    walletId,
    spec,
    dueAt,
  });
  const row: Charge = {
    id,
    orderId: order.id,
    kind: spec.kind,
    amountCents: spec.amountCents,
    providerCents: spec.providerCents,
    feeCents: spec.feeCents,
    installments: spec.installments,
    status: 'pending',
    externalId: created.externalId,
    pixPayload: created.pixPayload,
    qrImage: created.qrImage,
    invoiceUrl: created.invoiceUrl,
    dueAt,
    createdAt: now(),
    paidAt: null,
  };
  try {
    await deps.db.insert(charges).values(row);
  } catch {
    await deps.payments.cancelCharge(created.externalId).catch(() => undefined);
    throw conflict('Já existe uma cobrança aberta para este pedido.');
  }
  await logEvent(deps.db, {
    kind: 'charge_created',
    orderId: order.id,
    title: `Cobrança ${spec.kind === 'card' ? 'no cartão' : 'Pix'} criada · pedido ${order.id}`,
    note: 'Gerada no aceite; aguardando pagamento',
    code: '200',
  });
  return row;
}

/** Marca a cobrança no banco. Quem ganha esta corrida decide o destino do pedido. */
export async function claimCharge(
  deps: Deps,
  charge: Charge,
  status: 'cancelled' | 'expired',
): Promise<boolean> {
  const claimed = await deps.db
    .update(charges)
    .set({ status })
    .where(and(eq(charges.id, charge.id), eq(charges.status, 'pending')))
    .returning({ id: charges.id });
  return claimed.length > 0;
}

/** Desfaz o claim quando a troca de cobrança não pôde terminar. */
export const unclaimCharge = (deps: Deps, chargeId: string) =>
  deps.db.update(charges).set({ status: 'pending' }).where(eq(charges.id, chargeId));

/** Remove no provedor. Se ele falhar, o pedido segue e o problema fica registrado nos eventos. */
export async function removeAtProvider(deps: Deps, charge: Charge): Promise<void> {
  try {
    await deps.payments.cancelCharge(charge.externalId);
  } catch (error) {
    await logEvent(deps.db, {
      kind: 'cancel_failed',
      orderId: charge.orderId,
      title: `Cobrança não removida no provedor · pedido ${charge.orderId}`,
      note: error instanceof Error ? error.message : 'Falha desconhecida',
      code: '502',
    });
  }
}

/** Tira a cobrança de circulação: primeiro no banco, depois no provedor. */
export async function retireCharge(
  deps: Deps,
  charge: Charge,
  status: 'cancelled' | 'expired',
): Promise<boolean> {
  if (!(await claimCharge(deps, charge, status))) return false;
  await removeAtProvider(deps, charge);
  return true;
}

/** Erro do provedor vira 502 com a mensagem segura; qualquer outro erro continua sendo erro. */
export function asGatewayError(error: unknown): unknown {
  return error instanceof PaymentProviderError ? new AppError(502, error.message) : error;
}
