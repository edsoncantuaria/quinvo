import { and, eq, isNull } from 'drizzle-orm';
import { orders, questions } from '../db/schema';
import type { User } from '../db/schema';
import { AppError, conflict, notFound } from '../lib/http';
import { now } from '../lib/time';
import { loadVisibleOrder } from './access';
import type { Deps } from './context';

const CLOSED = ['completed', 'expired', 'cancelled'];

export async function askQuestion(
  deps: Deps,
  user: User,
  orderId: number,
  text: string,
): Promise<void> {
  const order = await loadVisibleOrder(deps.db, user, orderId);
  if (CLOSED.includes(order.state))
    throw conflict('Esse pedido já terminou; não recebe mais perguntas.');
  if (user.id === order.clientId && !order.providerId)
    throw conflict('Ainda não há prestador para responder.');
  await deps.db.insert(questions).values({ orderId, authorId: user.id, text, createdAt: now() });
}

/** Responde quem não escreveu a pergunta: o cliente responde aos prestadores e o prestador, ao cliente. */
export async function answerQuestion(
  deps: Deps,
  user: User,
  questionId: number,
  text: string,
): Promise<void> {
  const [question] = await deps.db.select().from(questions).where(eq(questions.id, questionId));
  if (!question) throw notFound('Essa pergunta não existe.');
  const [order] = await deps.db.select().from(orders).where(eq(orders.id, question.orderId));
  if (!order) throw notFound();
  await loadVisibleOrder(deps.db, user, order.id);
  if (question.authorId === user.id)
    throw new AppError(403, 'Quem perguntou não responde a própria pergunta.');
  const mayAnswer = user.id === order.clientId || user.id === order.providerId;
  if (!mayAnswer) throw new AppError(403, 'Só os dois lados do pedido respondem.');
  const updated = await deps.db
    .update(questions)
    .set({ answer: text, answeredAt: now() })
    .where(and(eq(questions.id, questionId), isNull(questions.answer)))
    .returning({ id: questions.id });
  if (!updated.length) throw conflict('Essa pergunta já foi respondida.');
}
