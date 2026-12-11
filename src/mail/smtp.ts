/** Cliente SMTP mínimo (EHLO, STARTTLS, AUTH LOGIN, MAIL/RCPT/DATA). Só texto, em UTF-8. */
export interface SmtpConnection {
  readLine(): Promise<string>;
  write(text: string): Promise<void>;
  /** Troca a conexão por uma criptografada (STARTTLS). */
  startTls(): SmtpConnection;
  close(): Promise<void>;
}

export interface SmtpMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
}

export interface SmtpAuth {
  user: string;
  password: string;
}

const b64 = (text: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const address = (from: string): string => /<([^>]+)>/.exec(from)?.[1] ?? from;

/** Lê uma resposta completa (as linhas "250-" continuam até "250 "). */
async function reply(connection: SmtpConnection): Promise<{ code: number; lines: string[] }> {
  const lines: string[] = [];
  for (;;) {
    const line = await connection.readLine();
    lines.push(line);
    if (line[3] !== '-') return { code: Number(line.slice(0, 3)), lines };
  }
}

async function command(
  connection: SmtpConnection,
  line: string | null,
  expected: number,
): Promise<string[]> {
  if (line !== null) await connection.write(`${line}\r\n`);
  const { code, lines } = await reply(connection);
  if (code !== expected)
    throw new Error(`SMTP esperava ${expected} e recebeu: ${lines.join(' / ')}`);
  return lines;
}

export function buildMessage({ from, to, subject, text }: SmtpMessage, domain: string): string {
  const body =
    b64(text)
      .match(/.{1,76}/g)
      ?.join('\r\n') ?? '';
  return [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${b64(subject)}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    body,
  ].join('\r\n');
}

export interface SendOptions {
  host: string;
  startTls: boolean;
  auth: SmtpAuth | null;
}

export async function sendViaSmtp(
  first: SmtpConnection,
  message: SmtpMessage,
  options: SendOptions,
): Promise<void> {
  let connection = first;
  const domain = options.host;
  await command(connection, null, 220);
  await command(connection, `EHLO ${domain}`, 250);
  if (options.startTls) {
    await command(connection, 'STARTTLS', 220);
    connection = connection.startTls();
    await command(connection, `EHLO ${domain}`, 250);
  }
  if (options.auth) {
    await command(connection, 'AUTH LOGIN', 334);
    await command(connection, b64(options.auth.user), 334);
    await command(connection, b64(options.auth.password), 235);
  }
  await command(connection, `MAIL FROM:<${address(message.from)}>`, 250);
  await command(connection, `RCPT TO:<${message.to}>`, 250);
  await command(connection, 'DATA', 354);
  await connection.write(`${buildMessage(message, domain)}\r\n.\r\n`);
  await command(connection, null, 250);
  await command(connection, 'QUIT', 221).catch(() => []);
  await connection.close();
}
