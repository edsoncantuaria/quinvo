import { Hono } from 'hono';
import { requireUser } from '../auth/middleware';
import type { AppBindings } from '../auth/middleware';
import { AppError } from '../lib/http';
import { searchSchema } from '../lib/validation';
import { eventsOf } from '../services/order-view';
import { walletOf } from '../services/ledger';
import { parseQuery } from './parse';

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
