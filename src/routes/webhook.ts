import { Hono } from 'hono';
import type { AppBindings } from '../auth/middleware';
import { logEvent } from '../services/events';
import { checkWebhookToken, handleWebhook } from '../services/webhook';
import { AppError } from '../lib/http';
import { depsOf } from './parse';

export const webhookRoutes = new Hono<AppBindings>();

/** Aviso de pagamento do Asaas. Autentica pelo token do cabeçalho; sem ele, nada é alterado. */
webhookRoutes.post('/asaas', async (c) => {
  const deps = depsOf(c);
  try {
    await checkWebhookToken(c.env.ASAAS_WEBHOOK_TOKEN, c.req.header('asaas-access-token'));
  } catch (error) {
    const status = error instanceof AppError ? error.status : 401;
    await logEvent(deps.db, {
      kind: 'webhook_rejected',
      orderId: null,
      title: status === 503 ? 'Webhook sem token configurado' : 'Chamada sem token válido',
      note: 'Recusada; nada alterado',
      code: String(status),
    });
    throw error;
  }
  const body: unknown = await c.req.json().catch(() => {
    throw new AppError(400, 'Corpo do webhook inválido.');
  });
  return c.json({ outcome: await handleWebhook(deps, body) });
});
