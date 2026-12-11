import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { SESSION_COOKIE } from '../config';
import type { AppDb } from '../db/client';
import type { User } from '../db/schema';
import type { Env } from '../env';
import { AppError } from '../lib/http';
import { userFromSession } from './service';

export interface AppVars {
  db: AppDb;
  user: User;
}
export type AppBindings = { Bindings: Env; Variables: AppVars };

export const requireUser: MiddlewareHandler<AppBindings> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  const user = token ? await userFromSession(c.get('db'), token) : null;
  if (!user) throw new AppError(401, 'Entre na conta para continuar.');
  c.set('user', user);
  await next();
};

/**
 * Defesa de CSRF para rotas com cookie: o navegador manda Origin em todo POST; se vier de
 * outro site, recusa. Sem Origin só passa JSON (formulário cruzado não consegue enviar isso).
 */
export const sameOrigin: MiddlewareHandler<AppBindings> = async (c, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) return next();
  const origin = c.req.header('origin');
  const sameSite = origin
    ? new URL(origin).host === new URL(c.req.url).host
    : c.req.header('content-type')?.includes('application/json');
  if (!sameSite) throw new AppError(403, 'Pedido de outro site recusado.');
  await next();
};
