// O pedido aberto: metade de quem pede, metade de quem faz.
import { JUNTA, ROTULOS, dataHora, quando, primeiro, relogio, segundosAte } from './format.js';
import { canalDuvidas, historicoDoCliente, reputacao } from './duvidas.js';
import { linkDoSuporte } from './estado.js';
import { cobranca, pixAberto } from './pagamento.js';
import { rastro } from './rastro.js';
import { dinheiro, info, menuOpcoes, seguro } from './ui.js';

const selo = (estado) =>
  `<span class="estado estado--${ROTULOS[estado][1]}">${ROTULOS[estado][0]}</span>`;
const botao = (acao, texto, classe = '') =>
  `<button type="button" class="botao ${classe}" data-acao="${acao}">${texto}</button>`;
const nomeDoPrestador = (p, souCliente) => (souCliente ? (p.counterpart?.name ?? '') : '');

function passosDe(p) {
  const d = p.dates;
  if (p.state === 'cancelled')
    return [
      ['Pedido criado', d.createdAt, 'Criado'],
      ['Cancelado', d.cancelledAt, 'Cancelado'],
    ];
  const meio =
    p.state === 'expired'
      ? ['Prazo vencido sem pagamento', d.expiresAt, 'Vencido']
      : ['Pagamento confirmado', d.paidAt, 'Pago'];
  const passos = [
    ['Pedido criado', d.createdAt, 'Criado'],
    ['Aceito pelo prestador', d.acceptedAt, 'Aceito'],
    meio,
  ];
  return p.state === 'expired'
    ? passos
    : [...passos, ['Serviço concluído', d.completedAt, 'Feito']];
}

/** Resumo do celular: quem é a outra ponta, onde e quando, e em que passo o pedido está. */
function resumoCelular(p, souCliente) {
  const outro = souCliente
    ? p.counterpart
      ? `${p.counterpart.name} aceitou`
      : 'Ninguém aceitou ainda'
    : `${p.clientName} pediu`;
  return `<section class="resumo" aria-label="Resumo do pedido"><strong>${seguro(outro)}</strong><span>${seguro(p.neighborhood)} · ${quando(p.scheduledAt)}</span>
    <ol class="passinhos">${passosDe(p)
      .map(([, data, curto]) => `<li class="${data ? 'feito' : ''}">${curto}</li>`)
      .join('')}</ol></section>`;
}

function historico(p) {
  const itens = passosDe(p).map(
    ([titulo, data]) =>
      `<li class="${data ? '' : 'falta'}"><span>${titulo}</span>${data ? `<time>${dataHora(data)}</time>` : '<span class="oculto">ainda não aconteceu</span>'}</li>`,
  );
  return `<ol class="linha-tempo">${itens.join('')}</ol>`;
}

function metadePede(p, souCliente, nasce) {
  const cabeca = `<span class="lado">${souCliente ? 'Eu peço' : 'Quem pede'} · ${seguro(p.clientName)}</span>`;
  const foto = p.photo
    ? `<img class="pedido-foto" src="${seguro(p.photo)}" alt="Foto do serviço">`
    : '';
  const resumo = `${foto}<h2>${dinheiro(p.amountCents)}</h2><p>${seguro(p.detail)}</p>
    <dl class="dados"><dt>Quando</dt><dd>${quando(p.scheduledAt)}</dd><dt>Onde</dt><dd>${seguro(p.neighborhood)}</dd></dl>`;
  if (souCliente && p.state === 'awaiting_payment') {
    return `${cabeca}<h2>Falta o meu pagamento</h2><p>${seguro(p.detail)}</p>
      <dl class="dados dados--curto"><dt>Serviço</dt><dd>${dinheiro(p.amountCents)} · ${seguro(p.neighborhood)}</dd><dt>Quando</dt><dd>${quando(p.scheduledAt)}</dd></dl>${cobranca(p, nasce)}`;
  }
  if (souCliente && p.state === 'confirmed' && p.payMode === 'half') {
    const resto = p.amountCents - p.paidCents;
    const fim = p.current
      ? pixAberto(p.current, { nasce })
      : `<div class="acoes-metade">${botao('segunda', `Pagar ${dinheiro(resto)} e confirmar`, 'botao--acao')}</div>`;
    return `${cabeca}${resumo}<p class="suave">Paguei ${dinheiro(p.paidCents)}. O restante é pago quando eu confirmar o serviço.</p>${fim}`;
  }
  if (souCliente && p.can.confirm) {
    return `${cabeca}${resumo}<p class="suave">${seguro(primeiro(nomeDoPrestador(p, true)))} marcou como feito. Se eu não responder, o repasse sai em 48 h.</p>
      <div class="acoes-metade">${botao('confirmar', 'Confirmar serviço', 'botao--acao')}${botao('disputar', 'Abrir disputa')}</div>`;
  }
  if (!souCliente && p.state === 'open')
    return `${cabeca}${resumo}${historicoDoCliente(p.counterpart)}${canalDuvidas(p, p.clientName)}`;
  const extra = {
    expired: p.can.reopen ? botao('reabrir', 'Publicar de novo', 'botao--acao') : '',
    completed: `<a class="botao botao--acao" href="#/recibo/${p.id}">Ver recibo</a>`,
  };
  return `${cabeca}${resumo}<div class="acoes-metade">${extra[p.state] ?? ''}</div>`;
}

function dinheiroDoPrestador(p, aposConfirmar = true) {
  const { providerCents, feeCents } = p.split;
  const quem = seguro(primeiro(p.clientName));
  return `<dl class="dados"><dt>Eu recebo ${info('Sobre o repasse', 'O repasse é a liberação do que foi pago para a minha carteira. Fica retido até o cliente confirmar o serviço ou 48 h passarem sem disputa.')}</dt><dd>${dinheiro(providerCents)}</dd><dt>Taxa Kordo (10%) ${info('Sobre a divisão (split)', 'A divisão (split) é combinada no próprio pagamento: 90% para mim, 10% para o Kordo, calculados sobre o valor do pedido. A tarifa do provedor, se houver, não está nesta conta.')}</dt><dd>${dinheiro(feeCents)}</dd></dl>
    ${aposConfirmar ? `<p class="libera">Os ${dinheiro(providerCents)} são liberados quando ${quem} confirmar o serviço, ou 48 h depois de eu marcar como feito, se não houver disputa.</p>` : ''}`;
}

function prestadorConfirmado(p) {
  if (p.dates.disputedAt)
    return '<p class="suave">Disputa aberta por quem pediu. O repasse fica retido até o suporte decidir.</p>';
  if (p.dates.markedDoneAt)
    return `<p class="suave">Marquei como feito em ${dataHora(p.dates.markedDoneAt)}. Aguardando ${seguro(primeiro(p.clientName))} confirmar; sem disputa, o repasse sai em 48 h.</p>`;
  if (p.payMode === 'half')
    return '<p class="suave">A confirmação é liberada quando o restante for pago.</p>';
  return `<div class="acoes-metade">${botao('feito', 'Marcar como feito', 'botao--acao')}</div>${p.address ? `<dl class="dados"><dt>Endereço</dt><dd>${seguro(p.address)}</dd></dl>` : ''}`;
}

function prazo(p) {
  return `<p class="suave">O prazo vence em</p><div class="prazo" data-prazo="${p.dates.expiresAt}" role="timer">${relogio(segundosAte(p.dates.expiresAt))}</div>`;
}

const FAZ = {
  open: (p, souCliente) =>
    souCliente
      ? `<h2>Ninguém aceitou ainda</h2><p>Enquanto as metades estão separadas, não existe cobrança.</p>${canalDuvidas(p, null)}`
      : `<h2>Eu topo fazer?</h2><p>Ao aceitar, o Pix nasce para ${seguro(primeiro(p.clientName))}, com 30 minutos de prazo.</p>${dinheiroDoPrestador(p)}<div class="acoes-metade">${botao('aceitar', 'Aceitar pedido', 'botao--acao')}</div>`,
  awaiting_payment: (p, souCliente) =>
    `<h2>${souCliente ? `${seguro(nomeDoPrestador(p, true))} aceitou` : 'Aceitei. Aguardando o pagamento'}</h2>${prazo(p)}${souCliente ? `${reputacao(p.counterpart)}${canalDuvidas(p, p.counterpart.name)}` : `${dinheiroDoPrestador(p)}${canalDuvidas(p, p.clientName)}`}`,
  confirmed: (p, souCliente) =>
    `<h2>${souCliente ? `${seguro(nomeDoPrestador(p, true))} vai fazer` : 'Serviço meu'}</h2>${
      souCliente
        ? `<p>${p.dates.disputedAt ? 'Disputa aberta. O repasse fica retido até o suporte decidir.' : p.dates.markedDoneAt ? `${seguro(primeiro(nomeDoPrestador(p, true)))} marcou como feito em ${dataHora(p.dates.markedDoneAt)}.` : 'O horário está combinado e o pagamento registrado.'}</p>${canalDuvidas(p, p.counterpart?.name)}`
        : `${dinheiroDoPrestador(p)}${prestadorConfirmado(p)}${canalDuvidas(p, p.clientName)}`
    }`,
  completed: (p, souCliente) =>
    `<h2>Feito</h2><p>${souCliente ? `${seguro(nomeDoPrestador(p, true))} concluiu o serviço.` : `${dinheiro(p.split.providerCents)} liberados para mim.`}</p>`,
  expired: () =>
    '<h2>As metades se soltaram</h2><p>O prazo passou sem pagamento. A cobrança foi removida e não há nada a estornar.</p>',
  cancelled: () => '<h2>Pedido cancelado</h2><p>Nenhuma cobrança ficou aberta.</p>',
};

/** Ferramentas do modo de teste (DEMO_MODE=1), em painel próprio e rotulado. */
function ferramentasDeTeste(p, demo) {
  if (!demo) return '';
  const acoes = [];
  if (p.current) acoes.push(['simular-pagamento', 'Simular pagamento recebido']);
  if (p.state === 'awaiting_payment') acoes.push(['simular-prazo', 'Simular prazo vencido']);
  if (p.state === 'confirmed' && p.dates.markedDoneAt && !p.dates.disputedAt)
    acoes.push(['simular-janela', 'Simular 48 h sem disputa']);
  if (!acoes.length) return '';
  return `<aside class="demo" aria-label="Ferramentas de teste"><div><strong>Modo de teste</strong><p>Reproduz o aviso de pagamento do Asaas e a passagem dos prazos.</p></div>
    <div class="demo-acoes">${acoes.map(([acao, texto]) => botao(acao, texto, 'botao--curto')).join('')}</div></aside>`;
}

function opcoesDe(p) {
  const itens = [];
  if (p.can.cancel) itens.push({ acao: 'cancelar', texto: 'Cancelar pedido', perigo: true });
  if (p.can.decline) itens.push({ acao: 'recusar', texto: 'Recusar pedido', perigo: true });
  itens.push({ acao: 'gaveta', texto: 'Detalhes técnicos' });
  const suporte = linkDoSuporte(p.id);
  if (suporte) itens.push({ href: suporte, texto: 'Falar com o suporte' });
  return menuOpcoes(itens);
}

export function desenharPedido(p, { souCliente, demo, junta, nasce }) {
  const lado = souCliente ? 'Andamento · quem faz' : 'Andamento · eu faço';
  return `<div class="palco-in"><header class="cabeca"><a class="botao botao--voltar voltar" href="#/pedidos">Voltar aos pedidos</a>
    <div><h1 tabindex="-1">${seguro(p.title)}</h1><p>Pedido ${p.id}</p></div>${opcoesDe(p)}</header>
    ${resumoCelular(p, souCliente)}
    <div class="junta-area"><div class="junta" data-junta="${junta ?? JUNTA[p.state]}">
      <section class="bloco metade metade--pede" aria-label="Quem pede">${metadePede(p, souCliente, nasce)}</section>
      <h2 class="separador">${souCliente ? 'Andamento do pedido' : 'Meu lado do pedido'}</h2>
      <section class="bloco metade metade--faz" aria-label="Quem faz"><span class="lado">${lado}</span>${selo(p.state)}${FAZ[p.state](p, souCliente)}${historico(p)}</section>
    </div></div>${rastro(p, souCliente)}${ferramentasDeTeste(p, demo)}</div>`;
}
