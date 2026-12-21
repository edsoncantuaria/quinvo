import { and, eq, gt, isNull } from 'drizzle-orm';
import { MIN_PASSWORD_LENGTH, RESET_TTL_MS, SESSION_TTL_MS } from '../config';
import type { AppDb } from '../db/client';
import { passwordResets, sessions, users } from '../db/schema';
import type { User } from '../db/schema';
import { hashPassword, randomToken, sha256Hex, verifyPassword } from '../lib/crypto';
import { AppError, conflict } from '../lib/http';
import { now } from '../lib/time';
import type { z } from 'zod';
import type { registerSchema } from '../lib/validation';

export type RegisterInput = z.infer<typeof registerSchema>;

/** Hash de uma senha qualquer, usado para o tempo de resposta não revelar se o e-mail existe. */
const DUMMY_HASH = `pbkdf2$100000$${'0'.repeat(32)}$${'0'.repeat(64)}`;

export async function createSession(db: AppDb, userId: string): Promise<string> {
  const token = randomToken();
  await db
    .insert(sessions)
    .values({ tokenHash: await sha256Hex(token), userId, expiresAt: now() + SESSION_TTL_MS });
  return token;
}

export async function userFromSession(db: AppDb, token: string): Promise<User | null> {
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, await sha256Hex(token)), gt(sessions.expiresAt, now())));
  return row?.user ?? null;
}

export async function destroySession(db: AppDb, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, await sha256Hex(token)));
}

export async function register(db: AppDb, input: RegisterInput): Promise<User> {
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
  if (taken) throw conflict('Esse e-mail já tem conta. Entre ou recupere a senha.');
  const user = {
    id: crypto.randomUUID(),
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    role: input.role,
    cpf: input.cpf,
    phone: input.phone,
    oficio: null,
    bio: null,
    foto: null,
    asaasCustomerId: null,
    walletId: null,
    createdAt: now(),
  };
  await db.insert(users).values(user);
  return user;
}

export async function authenticate(db: AppDb, email: string, password: string): Promise<User> {
  const [user] = await db.select().from(users).where(eq(users.email, email));
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) throw new AppError(401, 'E-mail ou senha não conferem.');
  return user;
}

/** Cria o token de redefinição (uso único, curto) e devolve o texto puro, que só vai por e-mail. */
export async function issueResetToken(
  db: AppDb,
  email: string,
): Promise<{ user: User; token: string } | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) return null;
  const token = randomToken();
  await db.insert(passwordResets).values({
    tokenHash: await sha256Hex(token),
    userId: user.id,
    expiresAt: now() + RESET_TTL_MS,
  });
  return { user, token };
}

export async function resetPassword(db: AppDb, token: string, password: string): Promise<void> {
  if (password.length < MIN_PASSWORD_LENGTH)
    throw new AppError(422, 'A senha é curta demais.', 'password');
  const tokenHash = await sha256Hex(token);
  const claimed = await db
    .update(passwordResets)
    .set({ usedAt: now() })
    .where(
      and(
        eq(passwordResets.tokenHash, tokenHash),
        isNull(passwordResets.usedAt),
        gt(passwordResets.expiresAt, now()),
      ),
    )
    .returning({ userId: passwordResets.userId });
  const userId = claimed[0]?.userId;
  if (!userId) throw new AppError(400, 'Esse link venceu ou já foi usado. Peça um novo.');
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(users.id, userId));
  await db.delete(sessions).where(eq(sessions.userId, userId));
}
