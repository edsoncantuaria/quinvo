// Formatação de datas, rótulos e prazos. Fuso fixo: o produto atende o Brasil.
const FUSO = 'America/Sao_Paulo';
const formato = (opcoes) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, ...opcoes });
const partes = (ms, opcoes) =>
  Object.fromEntries(
    formato(opcoes)
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );

/** "10/12 09:12" */
export function dataHora(ms) {
  const p = partes(ms, {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}

/** "09:12" */
export function hora(ms) {
  const p = partes(ms, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p.hour}:${p.minute}`;
}

/** "sáb, 12/12 às 10h" (com minutos só quando não são zero) */
export function quando(ms) {
  const p = partes(ms, {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const hora = p.minute === '00' ? `${Number(p.hour)}h` : `${Number(p.hour)}h${p.minute}`;
  return `${p.weekday.replace('.', '')}, ${p.day}/${p.month} às ${hora}`;
}

export const mesAno = (ms) => formato({ month: 'long', year: 'numeric' }).format(ms);
export const relogio = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
export const primeiro = (nome) => nome.split(' ')[0];
export const iniciais = (nome) =>
  nome
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
export const segundosAte = (ms) => Math.max(0, Math.round((ms - Date.now()) / 1000));

export const ROTULOS = {
  open: ['Aguardando prestador', 'espera'],
  awaiting_payment: ['Aguardando pagamento', 'espera'],
  confirmed: ['Confirmado', 'pago'],
  completed: ['Concluído', 'pago'],
  expired: ['Expirado sem pagamento', 'falha'],
  cancelled: ['Cancelado', 'neutro'],
};

/** Estado da junta (as duas metades) que cada situação do pedido desenha. */
export const JUNTA = {
  open: 'aberta',
  awaiting_payment: 'fechada',
  confirmed: 'fechada',
  completed: 'fechada',
  expired: 'rompida',
  cancelled: 'aberta',
};

export const LADOS = {
  pede: ['pede', 'Pede'],
  faz: ['faz', 'Faz'],
  livre: ['livre', 'Disponível'],
};

/** Texto de urgência da lista: Pix vencendo ou serviço próximo. */
export function urgencia(pedido) {
  if (pedido.state === 'awaiting_payment' && pedido.expiresAt)
    return `Pix vence em ${Math.max(1, Math.ceil(segundosAte(pedido.expiresAt) / 60))} min`;
  if (pedido.state !== 'open') return null;
  const horas = (pedido.scheduledAt - Date.now()) / 3_600_000;
  if (horas > 48 || horas < 0) return null;
  return horas < 24
    ? `Serviço em ${Math.max(1, Math.round(horas))} h`
    : `Serviço em ${Math.round(horas / 24)} dias`;
}
