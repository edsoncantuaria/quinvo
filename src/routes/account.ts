import { Hono } from 'hono';
import { requireUser } from '../auth/middleware';
import type { AppBindings } from '../auth/middleware';
import { eq } from 'drizzle-orm';
import { users } from '../db/schema';
import type { User } from '../db/schema';
import { AppError } from '../lib/http';
import { eventsOf } from '../services/order-view';
import { walletOf } from '../services/ledger';
import { logEvent } from '../services/events';
import { orders, ledger as ledgerTable } from '../db/schema';
import { perfilSchema, searchSchema } from '../lib/validation';
import { parseBody, parseQuery } from './parse';

export const accountRoutes = new Hono<AppBindings>();
accountRoutes.use('*', requireUser);

accountRoutes.get('/wallet', async (c) => {
  const user = c.get('user');
  if (user.role !== 'prestador') throw new AppError(403, 'A carteira é de quem faz os serviços.');
  return c.json({ wallet: await walletOf(c.get('db'), user.id, parseQuery(c, searchSchema).q) });
});

accountRoutes.get('/events', async (c) =>
  c.json({ events: await eventsOf(c.get('db'), c.get('user'), parseQuery(c, searchSchema).q) }),
);

/** Perfil público do prestador: ofício, apresentação e foto aparecem no detalhe do pedido. */
accountRoutes.post('/account/perfil', async (c) => {
  const user = c.get('user');
  if (user.role !== 'prestador')
    throw new AppError(403, 'O perfil público é de quem faz os serviços.');
  const entrada = await parseBody(c, perfilSchema);
  const db = c.get('db');
  await db
    .update(users)
    .set({ oficio: entrada.oficio, bio: entrada.bio || null, foto: entrada.foto })
    .where(eq(users.id, user.id));
  return c.json({ ok: true });
});

/** Exportação dos próprios dados: pedidos, eventos e lançamentos, só do próprio escopo. */
accountRoutes.get('/account/export', async (c) => {
  const db = c.get('db');
  const user: User = c.get('user');
  const meuCampo = user.role === 'cliente' ? orders.clientId : orders.providerId;
  const meusPedidos = await db.select().from(orders).where(eq(meuCampo, user.id));
  const meusEventos = await eventsOf(db, user, '');
  const meusLancamentos =
    user.role === 'prestador'
      ? await db.select().from(ledgerTable).where(eq(ledgerTable.userId, user.id))
      : [];
  const corpo = {
    exportadoEm: new Date().toISOString(),
    conta: {
      nome: user.name,
      email: user.email,
      papel: user.role,
      criadaEm: new Date(user.createdAt).toISOString(),
      ...(user.role === 'prestador' ? { oficio: user.oficio, bio: user.bio } : {}),
    },
    pedidos: meusPedidos.map((o) => ({
      id: o.id,
      titulo: o.title,
      situacao: o.state,
      valorCentavos: o.amountCents,
      agendadoPara: new Date(o.scheduledAt).toISOString(),
      criadoEm: new Date(o.createdAt).toISOString(),
      concluidoEm: o.completedAt ? new Date(o.completedAt).toISOString() : null,
      canceladoEm: o.cancelledAt ? new Date(o.cancelledAt).toISOString() : null,
      avaliacao: o.ratingStars,
    })),
    eventos: meusEventos.map((e) => ({
      em: new Date(e.at).toISOString(),
      titulo: e.title,
      nota: e.note,
      codigo: e.code,
    })),
    lancamentos: meusLancamentos.map((l) => ({
      em: new Date(l.createdAt).toISOString(),
      tipo: l.kind,
      valorCentavos: l.amountCents,
      nota: l.note,
    })),
  };
  await logEvent(db, {
    kind: 'account_export',
    orderId: null,
    title: 'Exportação de dados',
    note: `Conta ${user.role} exportou os próprios dados`,
    code: '200',
  });
  c.header('content-type', 'application/json; charset=utf-8');
  c.header('content-disposition', `attachment; filename="quinvo-dados-${user.id}.json"`);
  return c.body(JSON.stringify(corpo, null, 2));
});
