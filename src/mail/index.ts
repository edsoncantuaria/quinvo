import type { Env } from '../env';
import { sendViaSmtp } from './smtp';
import type { SmtpMessage } from './smtp';

export type Mail = Omit<SmtpMessage, 'from'>;

type Security = 'starttls' | 'tls' | 'none';
const parseSecurity = (value: string | undefined): Security =>
  value === 'tls' || value === 'none' ? value : 'starttls';

export const mailConfigured = (env: Env): boolean => Boolean(env.SMTP_HOST && env.MAIL_FROM);

/** Envia por SMTP, com as credenciais do ambiente. Sem SMTP_HOST e MAIL_FROM falha com um erro claro. */
export async function sendMail(env: Env, mail: Mail): Promise<void> {
  if (!env.SMTP_HOST || !env.MAIL_FROM)
    throw new Error('SMTP_HOST ou MAIL_FROM não está configurado: o e-mail não foi enviado.');
  const security = parseSecurity(env.SMTP_SECURITY);
  // Carregado só aqui: `cloudflare:sockets` existe apenas dentro do Workers.
  const { openSocket } = await import('./socket');
  const connection = openSocket(env.SMTP_HOST, Number(env.SMTP_PORT ?? 587), security);
  const auth =
    env.SMTP_USER && env.SMTP_PASSWORD
      ? { user: env.SMTP_USER, password: env.SMTP_PASSWORD }
      : null;
  await sendViaSmtp(
    connection,
    { from: env.MAIL_FROM, ...mail },
    { host: env.SMTP_HOST, startTls: security === 'starttls', auth },
  );
}

export function resetMail(
  appUrl: string,
  name: string,
  token: string,
): Pick<Mail, 'subject' | 'text'> {
  return {
    subject: 'Redefinir a senha do Combri',
    text: [
      `Olá, ${name}.`,
      '',
      'Pediram para redefinir a senha da sua conta no Combri. Abra o link abaixo em até 30 minutos; ele só funciona uma vez:',
      '',
      `${appUrl}/redefinir.html?token=${token}`,
      '',
      'Se não foi você, ignore este e-mail. Nada muda na sua conta.',
    ].join('\n'),
  };
}
