import { z } from 'zod';
import {
  MAX_AMOUNT_CENTS,
  MIN_AMOUNT_CENTS,
  MAX_INSTALLMENTS,
  MIN_INSTALLMENTS,
  MIN_PASSWORD_LENGTH,
} from '../config';
import { isValidCpf, onlyDigits } from './cpf';

const text = (min: number, max: number, label: string) =>
  z
    .string({ required_error: `Preencha ${label}.` })
    .trim()
    .min(min, `${label} precisa de pelo menos ${min} letras.`)
    .max(max, `${label} aceita no máximo ${max} caracteres.`);

export const emailField = z
  .string({ required_error: 'Digite o e-mail.' })
  .trim()
  .toLowerCase()
  .max(120, 'O e-mail é longo demais.')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Digite um e-mail como nome@dominio.com.');

export const passwordField = z
  .string({ required_error: 'Digite a senha.' })
  .min(MIN_PASSWORD_LENGTH, `Use ${MIN_PASSWORD_LENGTH} caracteres ou mais, com um número.`)
  .max(128, 'A senha aceita no máximo 128 caracteres.')
  .regex(/\d/, `Use ${MIN_PASSWORD_LENGTH} caracteres ou mais, com um número.`);

export const registerSchema = z.object({
  name: text(3, 80, 'O nome'),
  email: emailField,
  password: passwordField,
  role: z.enum(['cliente', 'prestador'], {
    errorMap: () => ({ message: 'Escolha o lado da conta.' }),
  }),
  cpf: z
    .string({ required_error: 'Digite o CPF.' })
    .refine(isValidCpf, 'Esse CPF não é válido.')
    .transform(onlyDigits),
  phone: z
    .string({ required_error: 'Digite o celular.' })
    .transform(onlyDigits)
    .refine(
      (digits) => /^[1-9]{2}9\d{8}$/.test(digits),
      'Digite o celular com DDD, como (21) 98888-7777.',
    ),
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string({ required_error: 'Digite a senha.' }).min(1, 'Digite a senha.').max(128),
});

export const forgotSchema = z.object({ email: emailField });
export const resetSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordField,
});

const amountField = z
  .number({ required_error: 'Informe o valor.', invalid_type_error: 'Informe o valor em reais.' })
  .int('O valor precisa estar em centavos inteiros.')
  .min(MIN_AMOUNT_CENTS, 'O valor mínimo é R$ 20,00.')
  .max(MAX_AMOUNT_CENTS, 'O valor máximo é R$ 10.000,00.');

const futuro = z
  .number({
    required_error: 'Escolha o dia e a hora.',
    invalid_type_error: 'Escolha o dia e a hora.',
  })
  .int()
  .refine((ms) => ms > Date.now(), 'Escolha um dia e uma hora que ainda não passaram.');

const fotoField = z
  .string()
  .max(2_800_000, 'A foto passa de 2 MB. Escolha uma menor.')
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'Use uma foto JPG, PNG ou WebP.')
  .refine((valor) => {
    const cabeca = atob(valor.split(',')[1]?.slice(0, 24) ?? '');
    const bytes = [...cabeca].map((c) => c.charCodeAt(0));
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const webp = cabeca.slice(0, 4) === 'RIFF' && cabeca.slice(8, 12) === 'WEBP';
    return png || jpg || webp;
  }, 'Use uma foto JPG, PNG ou WebP.')
  .nullable()
  .optional()
  .transform((valor) => valor ?? null);

export const newOrderSchema = z.object({
  title: text(3, 90, 'O título'),
  detail: text(3, 300, 'Os detalhes'),
  neighborhood: text(3, 60, 'O bairro'),
  address: text(5, 120, 'O endereço'),
  scheduledAt: futuro,
  amountCents: amountField,
  photo: fotoField,
});

export const payModeSchema = z
  .object({
    payMode: z.enum(['full', 'half', 'card']),
    installments: z.number().int().min(MIN_INSTALLMENTS).max(MAX_INSTALLMENTS).optional(),
  })
  .strict();

export const rescheduleSchema = z.object({ scheduledAt: futuro }).strict();

export const rescheduleAnswerSchema = z.object({ accept: z.boolean() }).strict();

export const perfilSchema = z
  .object({
    oficio: z
      .string({ required_error: 'Escreva o ofício.' })
      .trim()
      .min(3, 'O ofício precisa de pelo menos 3 letras.')
      .max(60, 'O ofício aceita no máximo 60 caracteres.'),
    bio: z
      .string()
      .trim()
      .max(200, 'A apresentação aceita no máximo 200 caracteres.')
      .default(''),
    foto: fotoField,
  })
  .strict();

export const questionSchema = z.object({ text: text(3, 140, 'A pergunta') });
export const answerSchema = z.object({ text: text(1, 140, 'A resposta') });
export const ratingSchema = z.object({
  stars: z.number().int().min(1, 'Escolha de 1 a 5 estrelas.').max(5, 'Escolha de 1 a 5 estrelas.'),
  text: z.string().trim().max(200, 'O comentário aceita no máximo 200 caracteres.').default(''),
});

export const searchSchema = z.object({
  q: z.string().trim().max(60).default(''),
  filter: z.enum(['todos', 'abertos', 'curso', 'encerrados']).default('todos'),
});
