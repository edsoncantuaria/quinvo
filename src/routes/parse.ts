import type { Context } from 'hono';
import type { ZodTypeAny, z } from 'zod';
import { AppError } from '../lib/http';
import { getPaymentProvider } from '../payments';
import { PaymentProviderError } from '../payments/provider';
import type { AppBindings } from '../auth/middleware';
import type { Deps } from '../services/context';

/** Lê o corpo JSON e valida; a primeira falha vira 422 com a mensagem e o campo. */
export async function parseBody<T extends ZodTypeAny>(
  c: Context<AppBindings>,
  schema: T,
): Promise<z.infer<T>> {
  const body: unknown = await c.req.json().catch(() => null);
  const parsed = schema.safeParse(body ?? {});
  if (parsed.success) return parsed.data as z.infer<T>;
  const issue = parsed.error.issues[0];
  throw new AppError(422, issue?.message ?? 'Dados inválidos.', issue?.path[0]?.toString());
}

export function parseQuery<T extends ZodTypeAny>(c: Context<AppBindings>, schema: T): z.infer<T> {
  const parsed = schema.safeParse(c.req.query());
  if (!parsed.success)
    throw new AppError(422, parsed.error.issues[0]?.message ?? 'Busca inválida.');
  return parsed.data as z.infer<T>;
}

export function orderIdParam(c: Context<AppBindings>): number {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(404, 'Esse pedido não está aqui.');
  return id;
}

export function depsOf(c: Context<AppBindings>): Deps {
  try {
    return { db: c.get('db'), env: c.env, payments: getPaymentProvider(c.env) };
  } catch (error) {
    if (error instanceof PaymentProviderError)
      throw new AppError(503, 'O provedor de pagamento não está configurado.');
    throw error;
  }
}

export const clientIp = (c: Context<AppBindings>): string =>
  c.req.header('cf-connecting-ip') ?? 'local';
