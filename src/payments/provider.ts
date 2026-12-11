import type { ChargeSpec } from '../domain/payment-plan';

export interface Payer {
  name: string;
  email: string;
  cpf: string;
  phone: string;
}

export interface ChargeRequest {
  /** Id interno da cobrança, enviado como referência externa. */
  chargeId: string;
  orderId: number;
  description: string;
  customerId: string;
  /** Carteira (subconta) do prestador, que recebe o split. */
  walletId: string;
  spec: ChargeSpec;
  dueAt: number;
}

export interface CreatedCharge {
  externalId: string;
  pixPayload: string | null;
  qrImage: string | null;
  invoiceUrl: string | null;
}

/** Erro do provedor com texto seguro para mostrar à pessoa. Nada foi cobrado quando ele sobe. */
export class PaymentProviderError extends Error {}

export interface PaymentProvider {
  readonly name: 'stub' | 'asaas';
  createCustomer(payer: Payer): Promise<string>;
  createSubaccount(payer: Payer): Promise<string>;
  createCharge(request: ChargeRequest): Promise<CreatedCharge>;
  cancelCharge(externalId: string): Promise<void>;
}
