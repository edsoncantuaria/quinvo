import type { SmtpConnection } from '../../src/mail/smtp';

/** Servidor SMTP de mentira, só para os testes: guarda o que recebeu ou recusa o RCPT. */
export interface SmtpDouble {
  /** Mensagens (DATA) aceitas, decodificadas. */
  delivered: string[];
  /** Código da resposta ao RCPT TO; 250 aceita, outro recusa. */
  rcptCode: number;
}

export const smtpDouble: SmtpDouble = { delivered: [], rcptCode: 250 };

export function openDoubleSocket(): SmtpConnection {
  const queue = ['220 pronto'];
  let data = '';
  let inData = false;
  return {
    readLine: async () => queue.shift() ?? '421 sem resposta',
    write: async (text) => {
      if (inData) {
        data += text;
        if (!data.endsWith('\r\n.\r\n')) return;
        const base64 = (data.split('\r\n\r\n')[1] ?? '')
          .replace(/\r\n\.\r\n$/, '')
          .replace(/\r\n/g, '');
        smtpDouble.delivered.push(
          new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))),
        );
        inData = false;
        queue.push('250 aceito');
        return;
      }
      const verb = text.slice(0, 4).toUpperCase();
      if (verb === 'EHLO' || verb === 'MAIL') queue.push('250 ok');
      else if (verb === 'RCPT') queue.push(`${smtpDouble.rcptCode} destinatário`);
      else if (verb === 'DATA') {
        inData = true;
        data = '';
        queue.push('354 manda');
      } else if (verb === 'QUIT') queue.push('221 tchau');
    },
    startTls: () => {
      throw new Error('o dublê não faz STARTTLS');
    },
    close: async () => undefined,
  };
}
