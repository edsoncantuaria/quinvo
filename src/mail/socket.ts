import { connect } from 'cloudflare:sockets';
import type { SmtpConnection } from './smtp';

/** Adapta um socket do Workers à interface do cliente SMTP (leitura por linha, escrita em texto). */
export function wrapSocket(socket: Socket): SmtpConnection {
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffered = '';

  return {
    async readLine() {
      for (;;) {
        const end = buffered.indexOf('\r\n');
        if (end >= 0) {
          const line = buffered.slice(0, end);
          buffered = buffered.slice(end + 2);
          return line;
        }
        const chunk = await reader.read();
        if (chunk.done) throw new Error('O servidor SMTP fechou a conexão.');
        buffered += decoder.decode(chunk.value, { stream: true });
      }
    },
    write: (text) => writer.write(encoder.encode(text)),
    startTls() {
      reader.releaseLock();
      writer.releaseLock();
      return wrapSocket(socket.startTls());
    },
    async close() {
      await socket.close().catch(() => undefined);
    },
  };
}

export function openSocket(
  host: string,
  port: number,
  security: 'starttls' | 'tls' | 'none',
): SmtpConnection {
  const secureTransport = security === 'tls' ? 'on' : security === 'starttls' ? 'starttls' : 'off';
  return wrapSocket(connect({ hostname: host, port }, { secureTransport, allowHalfOpen: false }));
}
