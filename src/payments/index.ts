import type { Env } from '../env';
import { AsaasPaymentProvider } from './asaas';
import { PaymentProviderError } from './provider';
import type { PaymentProvider } from './provider';
import { StubPaymentProvider } from './stub';

export const ASAAS_PRODUCTION_URL = 'https://api.asaas.com/v3';

/** Asaas é o padrão. O provedor simulado só sai se o ambiente de teste o liberar de forma explícita. */
export function getPaymentProvider(env: Env): PaymentProvider {
  if (env.PAYMENT_PROVIDER === 'stub') {
    if (env.ALLOW_TEST_DOUBLES !== '1')
      throw new PaymentProviderError(
        'PAYMENT_PROVIDER=stub só é aceito em testes (ALLOW_TEST_DOUBLES=1). Use "asaas".',
      );
    return new StubPaymentProvider(env.APP_URL);
  }
  if (env.PAYMENT_PROVIDER && env.PAYMENT_PROVIDER !== 'asaas')
    throw new PaymentProviderError(`PAYMENT_PROVIDER "${env.PAYMENT_PROVIDER}" não existe.`);
  if (!env.ASAAS_API_KEY) throw new PaymentProviderError('ASAAS_API_KEY não está configurada.');
  return new AsaasPaymentProvider(env.ASAAS_API_BASE || ASAAS_PRODUCTION_URL, env.ASAAS_API_KEY);
}
