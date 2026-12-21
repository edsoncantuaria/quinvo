import { isoDay } from '../lib/time';
import { PaymentProviderError } from './provider';
import type { ChargeRequest, CreatedCharge, Payer, PaymentProvider } from './provider';

interface AsaasError {
  errors?: { description?: string }[];
}

const reais = (cents: number): number => Number((cents / 100).toFixed(2));

/** Cliente da API v3 do Asaas (a URL vem da configuração). Autentica com o cabeçalho access_token. */
export class AsaasPaymentProvider implements PaymentProvider {
  readonly name = 'asaas' as const;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  private async call<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          'content-type': 'application/json',
          access_token: this.apiKey,
          'user-agent': 'combri',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new PaymentProviderError(
        'Não foi possível falar com o Asaas. Nada foi cobrado; tente de novo em instantes.',
      );
    }
    if (response.ok) return (await response.json()) as T;
    const detail = ((await response.json().catch(() => ({}))) as AsaasError).errors?.[0]
      ?.description;
    throw new PaymentProviderError(
      `O Asaas recusou o pedido (erro ${response.status})${detail ? `: ${detail}` : ''}. Nada foi cobrado.`,
    );
  }

  async createCustomer(payer: Payer): Promise<string> {
    const customer = await this.call<{ id: string }>('POST', '/customers', {
      name: payer.name,
      email: payer.email,
      cpfCnpj: payer.cpf,
      mobilePhone: payer.phone,
    });
    return customer.id;
  }

  async createSubaccount(payer: Payer): Promise<string> {
    const account = await this.call<{ walletId: string }>('POST', '/accounts', {
      name: payer.name,
      email: payer.email,
      cpfCnpj: payer.cpf,
      mobilePhone: payer.phone,
    });
    return account.walletId;
  }

  async createCharge(request: ChargeRequest): Promise<CreatedCharge> {
    const { spec } = request;
    const isCard = spec.kind === 'card';
    const installments = isCard
      ? { installmentCount: spec.installments, totalValue: reais(spec.amountCents) }
      : { value: reais(spec.amountCents) };
    const splitValue = isCard
      ? { totalFixedValue: reais(spec.providerCents) }
      : { fixedValue: reais(spec.providerCents) };
    const payment = await this.call<{ id: string; installment?: string; invoiceUrl?: string }>(
      'POST',
      '/payments',
      {
        customer: request.customerId,
        billingType: isCard ? 'UNDEFINED' : 'PIX',
        dueDate: isoDay(request.dueAt),
        description: request.description,
        externalReference: request.chargeId,
        split: [{ walletId: request.walletId, ...splitValue }],
        ...installments,
      },
    );
    if (isCard) {
      return {
        externalId: payment.installment ?? payment.id,
        pixPayload: null,
        qrImage: null,
        invoiceUrl: payment.invoiceUrl ?? null,
      };
    }
    const qr = await this.call<{ encodedImage: string; payload: string }>(
      'GET',
      `/payments/${payment.id}/pixQrCode`,
    );
    return {
      externalId: payment.id,
      pixPayload: qr.payload,
      qrImage: `data:image/png;base64,${qr.encodedImage}`,
      invoiceUrl: null,
    };
  }

  async cancelCharge(externalId: string): Promise<void> {
    const path = externalId.startsWith('ins_')
      ? `/installments/${externalId}`
      : `/payments/${externalId}`;
    await this.call('DELETE', path);
  }
}
