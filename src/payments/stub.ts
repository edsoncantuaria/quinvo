import type { ChargeRequest, CreatedCharge, PaymentProvider } from './provider';

const shortId = (): string => crypto.randomUUID().replace(/-/g, '').slice(0, 10);

/** Provedor simulado: não fala com ninguém, devolve ids e um copia-e-cola que não é pagável. */
export class StubPaymentProvider implements PaymentProvider {
  readonly name = 'stub' as const;

  constructor(private readonly appUrl: string) {}

  async createCustomer(): Promise<string> {
    return `cus_demo_${shortId()}`;
  }

  async createSubaccount(): Promise<string> {
    return crypto.randomUUID();
  }

  async createCharge(request: ChargeRequest): Promise<CreatedCharge> {
    const externalId = `pay_demo_${shortId()}`;
    if (request.spec.kind === 'card') {
      return {
        externalId,
        pixPayload: null,
        qrImage: null,
        invoiceUrl: `${this.appUrl}/app.html#/pedido/${request.orderId}`,
      };
    }
    return {
      externalId,
      pixPayload: `COMBRI-DEMONSTRACAO-${request.orderId}-${request.spec.kind.toUpperCase()}-NAO-PAGAVEL`,
      qrImage: null,
      invoiceUrl: null,
    };
  }

  async cancelCharge(): Promise<void> {}
}
