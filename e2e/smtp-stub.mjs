// Servidor SMTP mínimo para os testes de ponta a ponta: guarda as mensagens e as entrega por HTTP.
import { createServer } from 'node:net';
import { createServer as createHttp } from 'node:http';

const inbox = [];
const SMTP_PORT = Number(process.env.SMTP_STUB_PORT ?? 28796);
const HTTP_PORT = Number(process.env.SMTP_STUB_HTTP_PORT ?? 28797);

createServer((socket) => {
  let data = false;
  let buffer = '';
  let message = '';
  const send = (line) => socket.write(`${line}\r\n`);
  send('220 stub ESMTP');
  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    for (;;) {
      if (data) {
        const end = buffer.indexOf('\r\n.\r\n');
        if (end < 0) return;
        message = buffer.slice(0, end);
        buffer = buffer.slice(end + 5);
        data = false;
        inbox.push(message);
        send('250 aceito');
        continue;
      }
      const eol = buffer.indexOf('\r\n');
      if (eol < 0) return;
      const line = buffer.slice(0, eol);
      buffer = buffer.slice(eol + 2);
      const verb = line.slice(0, 4).toUpperCase();
      if (verb === 'EHLO') send('250 stub');
      else if (verb === 'DATA') {
        data = true;
        send('354 manda');
      } else if (verb === 'QUIT') {
        send('221 tchau');
        socket.end();
      } else send('250 ok');
    }
  });
}).listen(SMTP_PORT, '127.0.0.1');

/** GET /_health, GET /inbox (JSON com o texto decodificado) e DELETE /inbox. */
createHttp((req, res) => {
  if (req.url === '/_health') return res.end('ok');
  if (req.method === 'DELETE') {
    inbox.length = 0;
    return res.end('ok');
  }
  const decoded = inbox.map((raw) => {
    const [head, ...body] = raw.split('\r\n\r\n');
    return {
      to: /^To: (.+)$/m.exec(head)?.[1],
      text: Buffer.from(body.join('').replace(/\s/g, ''), 'base64').toString('utf8'),
    };
  });
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(decoded));
}).listen(HTTP_PORT, '127.0.0.1');
