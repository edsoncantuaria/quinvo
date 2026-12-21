import type { AppDb } from '../db/client';
import { charges, events, ledger, orders, questions, users } from '../db/schema';
import type { Charge, Order } from '../db/schema';
import { firstCharge, halfSpecs, providerShare } from '../domain/payment-plan';
import { hashPassword } from '../lib/crypto';

export const DEMO_PASSWORD = 'Demo-Quinvo-2026';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** Meia-noite de hoje em Brasília, para os horários de serviço caírem em horas cheias. */
const startOfDay = (nowMs: number): number => Math.floor((nowMs - 3 * HOUR) / DAY) * DAY + 3 * HOUR;

const CLIENT = {
  id: 'demo-marina',
  name: 'Marina Duarte',
  email: 'marina@exemplo.com',
  cpf: '52998224725',
  phone: '21988887777',
};
const PROVIDER = {
  id: 'demo-rafael',
  name: 'Rafael Nogueira',
  email: 'rafael@exemplo.com',
  cpf: '11144477735',
  phone: '21977776666',
};

type OrderSeed = Pick<Order, 'id' | 'title' | 'detail' | 'neighborhood' | 'state' | 'amountCents'> &
  Partial<Order>;

function orderRow(base: number, seed: OrderSeed): Order {
  return {
    clientId: CLIENT.id,
    providerId: null,
    address: 'Rua das Laranjeiras, 120, apto 302',
    photo: null,
    scheduledAt: startOfDay(base) + 2 * DAY + 10 * HOUR,
    scheduledProposedAt: null,
    scheduledProposedBy: null,
    payMode: 'full',
    installments: 2,
    createdAt: base - HOUR,
    acceptedAt: null,
    expiresAt: null,
    paidAt: null,
    markedDoneAt: null,
    disputedAt: null,
    completedAt: null,
    cancelledAt: null,
    ratingStars: null,
    ratingText: null,
    ...seed,
  };
}

function chargeRow(
  order: Order,
  spec: ReturnType<typeof firstCharge>,
  status: Charge['status'],
  at: number,
): Charge {
  const external = `pay_demo_${order.id}${spec.kind === 'second_half' ? 'b' : ''}`;
  return {
    id: `demo-charge-${external}`,
    orderId: order.id,
    kind: spec.kind,
    amountCents: spec.amountCents,
    providerCents: spec.providerCents,
    feeCents: spec.feeCents,
    installments: spec.installments,
    status,
    externalId: external,
    pixPayload:
      status === 'pending'
        ? `QUINVO-DEMONSTRACAO-${order.id}-${spec.kind.toUpperCase()}-NAO-PAGAVEL`
        : null,
    qrImage: null,
    invoiceUrl: null,
    dueAt: order.expiresAt ?? at + 30 * MIN,
    createdAt: at,
    paidAt: status === 'paid' ? at + 8 * MIN : null,
  };
}

/** Pessoas, pedidos e valores fictícios, rotulados como demonstração. Retorna false se já houver contas. */
export async function seedDemo(db: AppDb, nowMs = Date.now()): Promise<boolean> {
  if ((await db.select({ id: users.id }).from(users).limit(1)).length) return false;
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await db.insert(users).values([
    {
      ...CLIENT,
      passwordHash,
      role: 'cliente',
      asaasCustomerId: 'cus_demo_marina',
      walletId: null,
      createdAt: nowMs - 30 * DAY,
    },
    {
      ...PROVIDER,
      passwordHash,
      role: 'prestador',
      oficio: 'Montador de móveis',
      bio: 'Guarda-roupas, cozinhas e estantes, com ferramenta própria.',
      foto: null,
      asaasCustomerId: null,
      walletId: 'demo-wallet-rafael',
      createdAt: nowMs - 200 * DAY,
    },
  ]);

  const awaiting = orderRow(nowMs, {
    id: 1039,
    title: 'Trocar resistência do chuveiro',
    detail: 'Resistência nova já comprada.',
    neighborhood: 'Méier',
    state: 'awaiting_payment',
    amountCents: 9000,
    providerId: PROVIDER.id,
    acceptedAt: nowMs - 6 * MIN,
    expiresAt: nowMs + 24 * MIN,
    createdAt: nowMs - 30 * MIN,
    scheduledAt: startOfDay(nowMs) + DAY + 18 * HOUR,
  });
  const confirmed = orderRow(nowMs, {
    id: 1031,
    title: 'Pintar um quarto de 12 m²',
    detail: 'Paredes e teto, tinta incluída.',
    neighborhood: 'Vila Isabel',
    state: 'confirmed',
    amountCents: 42000,
    payMode: 'half',
    providerId: PROVIDER.id,
    acceptedAt: nowMs - 2 * DAY,
    paidAt: nowMs - 2 * DAY + 11 * MIN,
    createdAt: nowMs - 3 * DAY,
    scheduledAt: startOfDay(nowMs) + 4 * DAY + 8 * HOUR,
  });
  const completed = orderRow(nowMs, {
    id: 1018,
    title: 'Instalar ventilador de teto',
    detail: 'Já existe ponto de luz no centro.',
    neighborhood: 'Grajaú',
    state: 'completed',
    amountCents: 15000,
    providerId: PROVIDER.id,
    address: 'Rua Barão de Itapagipe, 410 · Grajaú',
    acceptedAt: nowMs - 7 * DAY,
    paidAt: nowMs - 7 * DAY + 7 * MIN,
    markedDoneAt: nowMs - 5 * DAY,
    completedAt: nowMs - 5 * DAY + HOUR,
    createdAt: nowMs - 8 * DAY,
    scheduledAt: startOfDay(nowMs) - 5 * DAY + 11 * HOUR,
    ratingStars: 5,
    ratingText: 'Pontual e deixou tudo limpo.',
  });
  const expired = orderRow(nowMs, {
    id: 1011,
    title: 'Desentupir pia da cozinha',
    detail: 'Água descendo muito devagar.',
    neighborhood: 'Maracanã',
    state: 'expired',
    amountCents: 12000,
    providerId: PROVIDER.id,
    acceptedAt: nowMs - 9 * DAY,
    createdAt: nowMs - 10 * DAY,
    scheduledAt: startOfDay(nowMs) - 8 * DAY + 9 * HOUR,
  });
  const cancelled = orderRow(nowMs, {
    id: 1007,
    title: 'Regular portas do armário',
    detail: 'Três portas desalinhadas.',
    neighborhood: 'Tijuca',
    state: 'cancelled',
    amountCents: 8000,
    cancelledAt: nowMs - 11 * DAY,
    createdAt: nowMs - 12 * DAY,
    scheduledAt: startOfDay(nowMs) - 10 * DAY + 19 * HOUR,
  });
  const open = [
    orderRow(nowMs, {
      id: 1042,
      title: 'Montar guarda-roupa de seis portas',
      detail: 'Móvel na caixa, com manual. Terceiro andar com elevador.',
      neighborhood: 'Tijuca',
      state: 'open',
      amountCents: 18000,
      createdAt: nowMs - 20 * MIN,
      scheduledAt: startOfDay(nowMs) + 2 * DAY + 10 * HOUR,
    }),
    orderRow(nowMs, {
      id: 1027,
      title: 'Fixar armário aéreo de cozinha com nicho para micro-ondas e prateleira',
      detail: 'Parede de azulejo. Tenho furadeira, faltam as buchas.',
      neighborhood: 'Engenho de Dentro',
      state: 'open',
      amountCents: 22000,
      createdAt: nowMs - 2 * HOUR,
      scheduledAt: startOfDay(nowMs) + 5 * DAY + 14 * HOUR,
    }),
  ];
  const all = [...open, awaiting, confirmed, completed, expired, cancelled];
  // D1 aceita no máximo 100 parâmetros por consulta: um pedido por vez.
  for (const order of all) await db.insert(orders).values(order);

  const [firstHalf] = halfSpecs(confirmed.amountCents);
  const fullDone = firstCharge(completed.amountCents, 'full', 2);
  await db
    .insert(charges)
    .values([
      chargeRow(
        awaiting,
        firstCharge(awaiting.amountCents, 'full', 2),
        'pending',
        awaiting.acceptedAt ?? nowMs,
      ),
      chargeRow(confirmed, firstHalf, 'paid', confirmed.acceptedAt ?? nowMs),
      chargeRow(completed, fullDone, 'paid', completed.acceptedAt ?? nowMs),
      chargeRow(
        expired,
        firstCharge(expired.amountCents, 'full', 2),
        'expired',
        expired.acceptedAt ?? nowMs,
      ),
    ]);
  await db.insert(ledger).values([
    {
      userId: PROVIDER.id,
      orderId: 1031,
      kind: 'reserve',
      amountCents: firstHalf?.providerCents ?? 0,
      note: 'Primeira metade paga por Pix',
      createdAt: nowMs - 2 * DAY + 11 * MIN,
    },
    {
      userId: PROVIDER.id,
      orderId: 1018,
      kind: 'reserve',
      amountCents: providerShare(completed.amountCents),
      note: 'Pagamento confirmado',
      createdAt: completed.paidAt ?? nowMs,
    },
    {
      userId: PROVIDER.id,
      orderId: 1018,
      kind: 'release',
      amountCents: providerShare(completed.amountCents),
      note: 'Serviço concluído',
      createdAt: completed.completedAt ?? nowMs,
    },
  ]);
  await db.insert(events).values([
    {
      at: nowMs - 6 * MIN,
      kind: 'charge_created',
      orderId: 1039,
      title: 'Cobrança Pix criada · pedido 1039',
      note: 'Gerada no aceite; aguardando pagamento',
      code: '200',
    },
    {
      at: nowMs - 2 * DAY + 11 * MIN,
      kind: 'payment_processed',
      orderId: 1031,
      title: 'Pagamento recebido · pedido 1031',
      note: 'Processado; pedido confirmado',
      code: '200',
    },
    {
      at: nowMs - 2 * DAY + 11 * MIN + 1000,
      kind: 'payment_duplicate',
      orderId: 1031,
      title: 'Pagamento recebido · pedido 1031',
      note: 'Repetido pelo provedor; ignorado',
      code: '200',
    },
    {
      at: nowMs - 8 * DAY,
      kind: 'order_expired',
      orderId: 1011,
      title: 'Prazo vencido · pedido 1011',
      note: 'Cobrança removida pelo job de expiração',
      code: 'job',
    },
  ]);
  await db.insert(questions).values({
    orderId: 1042,
    authorId: PROVIDER.id,
    text: 'O guarda-roupa já está dentro do apartamento?',
    answer: 'Sim, está na sala, ainda na caixa.',
    createdAt: nowMs - 15 * MIN,
    answeredAt: nowMs - 10 * MIN,
  });
  return true;
}
