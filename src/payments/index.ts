import type { Env } from '../env';
import { AsaasPaymentProvider } from './asaas';
import { PaymentProviderError } from './provider';
import type { PaymentProvider } from './provider';
import { StubPaymentProvider } from './stub';

export function getPaymentProvider(env: Env): PaymentProvider {
  if (env.PAYMENT_PROVIDER !== 'asaas') return new StubPaymentProvider(env.APP_URL);
  if (!env.ASAAS_API_KEY) throw new PaymentProviderError('ASAAS_API_KEY não está configurada.');
  return new AsaasPaymentProvider(
    env.ASAAS_API_BASE ?? 'https://api-sandbox.asaas.com/v3',
    env.ASAAS_API_KEY,
  );
}
