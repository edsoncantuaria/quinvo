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
import { AppError } from '../lib/http';
import { mailConfigured, resetMail, sendMail } from '../mail';
import { clientIp, parseBody } from './parse';

export const auth = new Hono<AppBindings>();

const MAIL_UNAVAILABLE =
  'Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos; se continuar, fale com o suporte.';

export const publicUser = (user: User) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  since: user.createdAt,
  ...(user.role === 'prestador'
    ? { oficio: user.oficio ?? '', bio: user.bio ?? '', foto: user.foto ?? null }
    : {}),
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

/**
 * Responde igual, exista a conta ou não, para ninguém descobrir quem tem cadastro. A exceção é falha
 * de envio: ela vira erro 503 visível (e-mail não configurado ou recusado), nunca um "ok" falso.
 */
auth.post('/forgot', async (c) => {
  const db = c.get('db');
  await hit({ db, env: c.env }, `forgot:${clientIp(c)}`, RATE_LIMITS.forgot);
  const { email } = await parseBody(c, forgotSchema);
  if (!mailConfigured(c.env)) {
    console.error(
      'Recuperação de senha indisponível: SMTP_HOST ou MAIL_FROM não está configurado.',
    );
    throw new AppError(503, MAIL_UNAVAILABLE);
  }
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
      throw new AppError(503, MAIL_UNAVAILABLE);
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

/** Quem sou eu e como o ambiente está configurado (pagamento, modo de teste e suporte). */
auth.get('/me', requireUser, (c) =>
  c.json({
    user: publicUser(c.get('user')),
    config: {
      provider: c.env.PAYMENT_PROVIDER === 'stub' ? 'stub' : 'asaas',
      testEnv: (c.env.ASAAS_API_BASE ?? '').includes('sandbox'),
      demo: c.env.DEMO_MODE === '1',
      supportEmail: c.env.SUPPORT_EMAIL?.trim() || null,
    },
  }),
);
