import type { AppDb } from '../db/client';
import type { Env } from '../env';
import type { PaymentProvider } from '../payments/provider';

/** Tudo que um caso de uso precisa: banco, ambiente e o provedor de pagamento. */
export interface Deps {
  db: AppDb;
  env: Env;
  payments: PaymentProvider;
}
