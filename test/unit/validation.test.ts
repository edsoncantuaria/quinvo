import { describe, expect, it } from 'vitest';
import {
  newOrderSchema,
  passwordField,
  payModeSchema,
  registerSchema,
} from '../../src/lib/validation';

const base = {
  name: 'Marina Duarte',
  email: ' MARINA@Exemplo.com ',
  password: 'senha-forte-123',
  role: 'cliente',
  cpf: '529.982.247-25',
  phone: '(21) 98888-7777',
};
const message = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe('cadastro', () => {
  it('normaliza e-mail, CPF e celular', () => {
    expect(registerSchema.parse(base)).toMatchObject({
      email: 'marina@exemplo.com',
      cpf: '52998224725',
      phone: '21988887777',
    });
  });

  it.each([
    [{ email: 'sem-arroba' }, 'Digite um e-mail como nome@dominio.com.'],
    [{ cpf: '111.111.111-11' }, 'Esse CPF não é válido.'],
    [{ phone: '2188887777' }, 'Digite o celular com DDD, como (21) 98888-7777.'],
    [{ role: 'admin' }, 'Escolha de que lado eu entro.'],
    [{ name: 'Al' }, 'O nome precisa de pelo menos 3 letras.'],
  ])('recusa %j', (patch, expected) => {
    expect(message(registerSchema.safeParse({ ...base, ...patch }))).toBe(expected);
  });

  it('senha pede 10 caracteres e um número', () => {
    expect(passwordField.safeParse('curta1').success).toBe(false);
    expect(passwordField.safeParse('senhasemnumero').success).toBe(false);
    expect(passwordField.safeParse('senha-forte-123').success).toBe(true);
    expect(passwordField.safeParse('x'.repeat(129) + '1').success).toBe(false);
  });
});

describe('novo pedido', () => {
  const order = {
    title: 'Trocar chuveiro',
    detail: 'Resistência nova em mãos',
    neighborhood: 'Méier',
    address: 'Rua Dias da Cruz, 10',
    scheduledAt: Date.now() + 86_400_000,
    amountCents: 9000,
  };

  it('aceita o limite mínimo e o máximo de valor', () => {
    expect(newOrderSchema.safeParse({ ...order, amountCents: 2000 }).success).toBe(true);
    expect(newOrderSchema.safeParse({ ...order, amountCents: 1_000_000 }).success).toBe(true);
  });

  it('recusa valor fora da faixa, fracionado ou data passada', () => {
    expect(message(newOrderSchema.safeParse({ ...order, amountCents: 1999 }))).toBe(
      'O valor mínimo é R$ 20,00.',
    );
    expect(message(newOrderSchema.safeParse({ ...order, amountCents: 1_000_001 }))).toBe(
      'O valor máximo é R$ 10.000,00.',
    );
    expect(newOrderSchema.safeParse({ ...order, amountCents: 20.5 }).success).toBe(false);
    expect(message(newOrderSchema.safeParse({ ...order, scheduledAt: Date.now() - 1000 }))).toBe(
      'Escolha um dia e uma hora que ainda não passaram.',
    );
  });

  it('aceita foto do serviço válida e recusa arquivo disfarçado', () => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    expect(newOrderSchema.safeParse({ ...order, photo: png }).success).toBe(true);
    expect(newOrderSchema.safeParse({ ...order, photo: null }).success).toBe(true);
    expect(
      newOrderSchema.safeParse({ ...order, photo: 'data:image/png;base64,aGVsbG8=' }).success,
    ).toBe(false);
  });

  it('limita o tamanho dos textos', () => {
    expect(newOrderSchema.safeParse({ ...order, title: 'a'.repeat(91) }).success).toBe(false);
    expect(newOrderSchema.safeParse({ ...order, detail: 'a'.repeat(301) }).success).toBe(false);
  });
});

describe('forma de pagamento', () => {
  it('parcelas só de 2 a 12 e campos extras são recusados', () => {
    expect(payModeSchema.safeParse({ payMode: 'card', installments: 12 }).success).toBe(true);
    expect(payModeSchema.safeParse({ payMode: 'card', installments: 13 }).success).toBe(false);
    expect(payModeSchema.safeParse({ payMode: 'card', installments: 1 }).success).toBe(false);
    expect(payModeSchema.safeParse({ payMode: 'pix' }).success).toBe(false);
    expect(payModeSchema.safeParse({ payMode: 'full', amountCents: 1 }).success).toBe(false);
  });
});
