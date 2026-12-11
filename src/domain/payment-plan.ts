import { MAX_INSTALLMENTS, MIN_INSTALLMENTS, PLATFORM_FEE_RATE } from '../config';
import type { ChargeKind, PayMode } from '../db/schema';

export interface ChargeSpec {
  kind: ChargeKind;
  amountCents: number;
  /** O que o prestador recebe (split) nesta cobrança. */
  providerCents: number;
  /** O que fica com o Tandem nesta cobrança. */
  feeCents: number;
  installments: number;
}

export const platformFee = (amountCents: number): number =>
  Math.round(amountCents * PLATFORM_FEE_RATE);
export const providerShare = (amountCents: number): number =>
  amountCents - platformFee(amountCents);

export function isValidInstallments(count: number): boolean {
  return Number.isInteger(count) && count >= MIN_INSTALLMENTS && count <= MAX_INSTALLMENTS;
}

/** Valor aproximado de cada parcela, em centavos. */
export const installmentCents = (amountCents: number, count: number): number =>
  Math.round(amountCents / count);

const spec = (
  kind: ChargeKind,
  amountCents: number,
  providerCents: number,
  installments = 1,
): ChargeSpec => ({
  kind,
  amountCents,
  providerCents,
  feeCents: amountCents - providerCents,
  installments,
});

/**
 * As duas metades. A primeira arredonda para baixo; a segunda fecha a conta, então a soma dos
 * repasses é sempre igual ao repasse do valor inteiro.
 */
export function halfSpecs(amountCents: number): [ChargeSpec, ChargeSpec] {
  const firstAmount = Math.floor(amountCents / 2);
  const firstProvider = Math.round((providerShare(amountCents) * firstAmount) / amountCents);
  return [
    spec('first_half', firstAmount, firstProvider),
    spec('second_half', amountCents - firstAmount, providerShare(amountCents) - firstProvider),
  ];
}

/** A primeira cobrança de cada forma de pagamento, gerada no aceite ou na troca da forma. */
export function firstCharge(amountCents: number, mode: PayMode, installments: number): ChargeSpec {
  if (mode === 'half') return halfSpecs(amountCents)[0];
  if (mode === 'card') return spec('card', amountCents, providerShare(amountCents), installments);
  return spec('full', amountCents, providerShare(amountCents));
}

/** A metade que falta, cobrada quando o cliente confirma o serviço. */
export const secondHalfCharge = (amountCents: number): ChargeSpec => halfSpecs(amountCents)[1];
