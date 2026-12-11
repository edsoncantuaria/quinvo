import { describe, expect, it } from 'vitest';
import { canTransition, groupOf, nextState } from '../../src/domain/order-state';
import {
  firstCharge,
  halfSpecs,
  installmentCents,
  isValidInstallments,
  platformFee,
  providerShare,
  secondHalfCharge,
} from '../../src/domain/payment-plan';
import { isValidCpf } from '../../src/lib/cpf';
import { parseBrlToCents } from '../../src/lib/money';

describe('máquina de estados do pedido', () => {
  it('segue o caminho feliz open → awaiting_payment → confirmed → completed', () => {
    expect(nextState('open', 'accept')).toBe('awaiting_payment');
    expect(nextState('awaiting_payment', 'pay')).toBe('confirmed');
    expect(nextState('confirmed', 'complete')).toBe('completed');
  });

  it('expira só quando está aguardando pagamento e só reabre quando expirou', () => {
    expect(nextState('awaiting_payment', 'expire')).toBe('expired');
    expect(nextState('open', 'expire')).toBeNull();
    expect(nextState('expired', 'reopen')).toBe('open');
    expect(canTransition('confirmed', 'reopen')).toBe(false);
  });

  it('não deixa cancelar depois de pago nem mexer em pedido encerrado', () => {
    expect(canTransition('confirmed', 'cancel')).toBe(false);
    expect(canTransition('completed', 'cancel')).toBe(false);
    expect(canTransition('cancelled', 'accept')).toBe(false);
  });

  it('agrupa os estados para os filtros da lista', () => {
    expect(groupOf('open')).toBe('abertos');
    expect(groupOf('confirmed')).toBe('curso');
    expect(groupOf('expired')).toBe('encerrados');
  });
});

describe('plano de pagamento', () => {
  it('divide 90% para o prestador e 10% para a plataforma', () => {
    expect(providerShare(18000)).toBe(16200);
    expect(platformFee(18000)).toBe(1800);
  });

  it('as duas metades somam o valor e o repasse do valor inteiro, mesmo com centavo ímpar', () => {
    for (const amount of [2001, 4200, 9999, 123457]) {
      const [first, second] = halfSpecs(amount);
      expect((first?.amountCents ?? 0) + (second?.amountCents ?? 0)).toBe(amount);
      expect((first?.providerCents ?? 0) + (second?.providerCents ?? 0)).toBe(
        providerShare(amount),
      );
    }
  });

  it('cada forma de pagamento gera a cobrança certa', () => {
    expect(firstCharge(18000, 'full', 2)).toMatchObject({ kind: 'full', amountCents: 18000 });
    expect(firstCharge(18000, 'half', 2)).toMatchObject({ kind: 'first_half', amountCents: 9000 });
    expect(firstCharge(18000, 'card', 12)).toMatchObject({ kind: 'card', installments: 12 });
    expect(secondHalfCharge(18000)).toMatchObject({ kind: 'second_half', amountCents: 9000 });
  });

  it('aceita de 2 a 12 parcelas e nada fora disso', () => {
    expect([1, 2, 12, 13, 2.5].map(isValidInstallments)).toEqual([false, true, true, false, false]);
    expect(installmentCents(18000, 12)).toBe(1500);
  });
});

describe('CPF e valores', () => {
  it('valida os dígitos verificadores', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('529.982.247-24')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('123')).toBe(false);
  });

  it('lê reais em centavos', () => {
    expect(parseBrlToCents('1.234,56')).toBe(123456);
    expect(parseBrlToCents('90')).toBe(9000);
    expect(parseBrlToCents('abc')).toBeNaN();
    expect(parseBrlToCents('10,999')).toBeNaN();
  });
});
