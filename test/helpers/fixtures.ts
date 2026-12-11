import type { Person, TestApp } from './app';

let counter = 0;
const CPFS = ['52998224725', '11144477735', '39053344705', '16899535009'];

export async function signUp(
  testApp: TestApp,
  role: 'cliente' | 'prestador',
  name = 'Pessoa Teste',
): Promise<Person> {
  const person = testApp.person();
  counter += 1;
  const { status, json } = await person.call('POST', '/api/auth/register', {
    name,
    email: `pessoa${counter}-${role}@exemplo.com`,
    password: 'senha-forte-123',
    role,
    cpf: CPFS[counter % CPFS.length],
    phone: '(21) 98888-7777',
  });
  if (status !== 201) throw new Error(`cadastro falhou: ${JSON.stringify(json)}`);
  return person;
}

export const futureDay = (): number => Date.now() + 2 * 24 * 60 * 60 * 1000;

export const newOrderBody = (overrides: Record<string, unknown> = {}) => ({
  title: 'Montar guarda-roupa',
  detail: 'Móvel na caixa, com manual.',
  neighborhood: 'Tijuca',
  address: 'Rua Haddock Lobo, 100',
  scheduledAt: futureDay(),
  amountCents: 18000,
  ...overrides,
});

export async function publishOrder(
  client: Person,
  overrides: Record<string, unknown> = {},
): Promise<number> {
  const { status, json } = await client.call('POST', '/api/orders', newOrderBody(overrides));
  if (status !== 201) throw new Error(`pedido falhou: ${JSON.stringify(json)}`);
  return json.id as number;
}

/** Cliente publica e prestador aceita: devolve o pedido já com Pix. */
export async function acceptedOrder(testApp: TestApp, overrides: Record<string, unknown> = {}) {
  const client = await signUp(testApp, 'cliente', 'Marina Teste');
  const provider = await signUp(testApp, 'prestador', 'Rafael Teste');
  const id = await publishOrder(client, overrides);
  const accepted = await provider.call('POST', `/api/orders/${id}/accept`);
  if (accepted.status !== 200) throw new Error(`aceite falhou: ${JSON.stringify(accepted.json)}`);
  return { client, provider, id };
}

export const webhookBody = (
  externalId: string,
  id = `evt_${crypto.randomUUID()}`,
  event = 'PAYMENT_RECEIVED',
) => ({ id, event, payment: { id: externalId } });
export const WEBHOOK_HEADERS = { 'asaas-access-token': 'token-do-teste' };
