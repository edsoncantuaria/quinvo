import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { RATE_LIMITS, SESSION_COOKIE, SESSION_TTL_MS } from '../config';
import { requireUser } from '../auth/middleware';
import type { AppBindings } from '../auth/middleware';
import { hit } from '../auth/rate-limit';
import {
  authenticate,
  createSession,
  destroySession,
  issueResetToken,
  register,
  resetPassword,
} from '../auth/service';
import type { User } from '../db/schema';
import { forgotSchema, loginSchema, registerSchema, resetSchema } from '../lib/validation';
import { resetMail, sendMail } from '../mail';
import { clientIp, parseBody } from './parse';

export const auth = new Hono<AppBindings>();

export const publicUser = (user: User) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  since: user.createdAt,
});

async function startSession(
  c: Parameters<typeof setCookie>[0],
  db: AppBindings['Variables']['db'],
  user: User,
): Promise<void> {
  const token = await createSession(db, user.id);
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: new URL(c.req.url).protocol === 'https:',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  });
}

auth.post('/register', async (c) => {
  const db = c.get('db');
  await hit({ db, env: c.env }, `register:${clientIp(c)}`, RATE_LIMITS.register);
  const user = await register(db, await parseBody(c, registerSchema));
  await startSession(c, db, user);
  return c.json({ user: publicUser(user) }, 201);
});

auth.post('/login', async (c) => {
  const db = c.get('db');
  const input = await parseBody(c, loginSchema);
  await hit({ db, env: c.env }, `login:${clientIp(c)}:${input.email}`, RATE_LIMITS.login);
  const user = await authenticate(db, input.email, input.password);
  await startSession(c, db, user);
  return c.json({ user: publicUser(user) });
});

auth.post('/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await destroySession(c.get('db'), token);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

/** Sempre responde igual, exista a conta ou não, para ninguém descobrir quem tem cadastro. */
auth.post('/forgot', async (c) => {
  const db = c.get('db');
  await hit({ db, env: c.env }, `forgot:${clientIp(c)}`, RATE_LIMITS.forgot);
  const { email } = await parseBody(c, forgotSchema);
  const issued = await issueResetToken(db, email);
  if (issued) {
    try {
      await sendMail(c.env, {
        to: issued.user.email,
        ...resetMail(c.env.APP_URL, issued.user.name, issued.token),
      });
    } catch (error) {
      console.error(
        'Falha ao enviar o e-mail de redefinição:',
        error instanceof Error ? error.message : error,
      );
    }
  }
  return c.json({ ok: true });
});

auth.post('/reset', async (c) => {
  const db = c.get('db');
  await hit({ db, env: c.env }, `reset:${clientIp(c)}`, RATE_LIMITS.reset);
  const input = await parseBody(c, resetSchema);
  await resetPassword(db, input.token, input.password);
  return c.json({ ok: true });
});

/** Quem sou eu e como o ambiente está configurado (provedor de pagamento e modo demonstração). */
auth.get('/me', requireUser, (c) =>
  c.json({
    user: publicUser(c.get('user')),
    config: {
      provider: c.env.PAYMENT_PROVIDER === 'asaas' ? 'asaas' : 'stub',
      demo: c.env.DEMO_MODE === '1',
    },
  }),
);
