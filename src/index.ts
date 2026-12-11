import { Hono } from 'hono';
import { sameOrigin } from './auth/middleware';
import type { AppBindings } from './auth/middleware';
import { getDb } from './db/client';
import type { Env } from './env';
import { AppError } from './lib/http';
import { getPaymentProvider } from './payments';
import { accountRoutes } from './routes/account';
import { auth } from './routes/auth';
import { demoRoutes } from './routes/demo';
import { orderRoutes } from './routes/orders';
import { webhookRoutes } from './routes/webhook';
import { sweep } from './services/sweep';

export const app = new Hono<AppBindings>();

app.use('/api/*', async (c, next) => {
  c.set('db', getDb(c.env.DB));
  await next();
  c.header('cache-control', 'no-store');
  c.header('x-content-type-options', 'nosniff');
});
app.use('/api/auth/*', sameOrigin);
app.use('/api/orders/*', sameOrigin);
app.use('/api/questions/*', sameOrigin);
app.use('/api/demo/*', sameOrigin);

// A ordem importa: orderRoutes e accountRoutes exigem sessão em tudo que sobrar sob /api, então vêm por último.
app.get('/api/health', (c) => c.json({ ok: true }));
app.route('/api/auth', auth);
app.route('/api/webhooks', webhookRoutes);
app.route('/api/demo', demoRoutes);
app.route('/api', orderRoutes);
app.route('/api', accountRoutes);

app.notFound((c) =>
  c.req.path.startsWith('/api/')
    ? c.json({ error: { message: 'Não encontrado.' } }, 404)
    : c.env.ASSETS.fetch(c.req.raw),
);

app.onError((error, c) => {
  if (error instanceof AppError) {
    return c.json({ error: { message: error.message, field: error.field } }, error.status);
  }
  console.error('Erro inesperado:', error instanceof Error ? error.message : error);
  return c.json(
    { error: { message: 'Algo deu errado do nosso lado. Tente de novo em instantes.' } },
    500,
  );
});

export default {
  fetch: app.fetch,
  /** Expira o que passou do prazo e libera o repasse das 48 h, mesmo sem ninguém abrir o app. */
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await sweep({ db: getDb(env.DB), env, payments: getPaymentProvider(env) });
  },
};
