// Inspetor único do pedido: escrow metade/metade, ação atual, detalhes, eixo do acordo e dúvidas sem repetição.
import {
  JUNTA,
  ROTULOS,
  dataHora,
  quando,
  primeiro,
  relogio,
  segundosAte,
  iniciais,
} from './format.js';
import { canalDuvidas, historicoDoCliente, reputacao } from './duvidas.js';
import { linkDoSuporte } from './estado.js';
import { cobranca, pixAberto } from './pagamento.js';
import { rastro } from './rastro.js';
import { dinheiro, menuOpcoes, seguro } from './ui.js';

const selo = (estado) =>
  `<span class="estado estado--${ROTULOS[estado][1]}">${ROTULOS[estado][0]}</span>`;
const botao = (acao, texto, classe = '') =>
  `<button type="button" class="botao ${classe}" data-acao="${acao}">${texto}</button>`;
const nomeDoPrestador = (p, souCliente) => (souCliente ? (p.counterpart?.name ?? '') : '');

/** Filete superior do cartão na cor da situação: neutro, espera, pago ou falha. */
const FILETE = {
  open: 'filete--neutro',
  awaiting_payment: 'filete--espera',
  confirmed: 'filete--espera',
  completed: 'filete--pago',
  expired: 'filete--neutro',
  cancelled: 'filete--falha',
};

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

function historico(p) {
  const passos = passosDe(p);
  const ultimoFeito = passos.reduce((ultimo, [, data], i) => (data ? i : ultimo), -1);
  const itens = passos
    .map(([titulo, data], i) => {
      const classes = [data ? 'feito' : 'falta'];
      if (i === ultimoFeito && !(p.state === 'completed')) classes.push('atual');
      if (data && passos[i + 1]?.[1]) classes.push('fio-feito');
      return `<li class="${classes.join(' ')}"><span>${titulo}</span>${data ? `<time>${dataHora(data)}</time>` : '<span class="oculto">ainda não aconteceu</span>'}</li>`;
    })
    .join('');
  return `<ol class="linha-tempo">${itens}</ol>`;
}

function notaEscrow(p) {
  if (p.state === 'open') return 'Sem cobrança até alguém aceitar';
  if (p.state === 'awaiting_payment') return 'Aguardando pagamento · nada retido';
  if (p.state === 'confirmed') {
    if (p.dates.disputedAt) return 'Retido em disputa · aguardando suporte';
    if (p.payMode === 'half') return 'Primeira metade retida · restante na conclusão';
    return 'Retido até confirmação ou 48 h sem disputa';
  }
  if (p.state === 'completed') return 'Repasse liberado';
  if (p.state === 'expired') return 'Cobrança removida · nada retido';
  return 'Pedido cancelado · nada retido';
}

/** Elemento de identidade: barra metade/metade do escrow (retido × liberado) com divisão 90/10. */
function barraEscrow(p, junta) {
  const liberadoCents = p.state === 'completed' ? p.amountCents : 0;
  const retidoCents = p.state === 'confirmed' ? p.paidCents : 0;
  const nivel = (c) => (!c || !p.amountCents ? '0' : c >= p.amountCents ? '100' : '50');
  return `<section class="escrow" aria-label="Escrow do pedido">
    <div class="escrow-topo">
      <div class="escrow-total"><span class="lado">Escrow · divisão 90/10</span><strong class="num">${dinheiro(p.amountCents)}</strong></div>
      <span class="escrow-nota">${notaEscrow(p)}</span>
    </div>
    <div class="escrow-barra junta" data-junta="${junta ?? JUNTA[p.state]}">
      <div class="metade escrow-lado escrow-lado--retido" data-ativo="${retidoCents > 0}">
        <div class="escrow-rotulo"><span>Retido</span><b class="num">${dinheiro(retidoCents)}</b></div>
        <div class="escrow-trilho" aria-hidden="true"><i data-pct="${nivel(retidoCents)}"></i></div>
      </div>
      <div class="metade escrow-lado escrow-lado--liberado" data-ativo="${liberadoCents > 0}">
        <div class="escrow-rotulo"><span>Liberado</span><b class="num">${dinheiro(liberadoCents)}</b></div>
        <div class="escrow-trilho" aria-hidden="true"><i data-pct="${nivel(liberadoCents)}"></i></div>
      </div>
    </div>
    <div class="escrow-split">
      <span>Prestador (90%) <b class="num">${dinheiro(p.split.providerCents)}</b></span>
      <span>Taxa Quinvo (10%) <b class="num">${dinheiro(p.split.feeCents)}</b></span>
    </div>
  </section>`;
}

function prestadorConfirmado(p) {
  if (p.dates.disputedAt)
    return '<p class="suave">Disputa aberta por quem pediu. O repasse fica retido até o suporte decidir.</p>';
  if (p.dates.markedDoneAt)
    return `<p class="suave">Marcado como feito em ${dataHora(p.dates.markedDoneAt)}. Aguardando ${seguro(primeiro(p.clientName))} confirmar; sem disputa, o repasse sai em 48 h.</p>`;
  if (p.payMode === 'half')
    return '<p class="suave">A confirmação é liberada quando o restante for pago.</p>';
  return `<div class="acoes-metade">${botao('feito', 'Marcar como feito', 'botao--acao')}</div>`;
}

function secaoAcao(p, souCliente, nasce) {
  if (p.state === 'open') {
    return souCliente
      ? '<h2>Ninguém aceitou ainda</h2><p class="suave">Enquanto não houver aceite, não existe cobrança.</p>'
      : `<h2>Aceitar este pedido?</h2><p class="suave">Ao aceitar, o Pix nasce para ${seguro(primeiro(p.clientName))}, com 30 minutos de prazo. Os ${dinheiro(p.split.providerCents)} são liberados quando o cliente confirmar ou após 48 h sem disputa.</p><div class="acoes-metade">${botao('aceitar', 'Aceitar pedido', 'botao--acao')}</div>`;
  }
  if (p.state === 'awaiting_payment') {
    if (souCliente) {
      return `<h2>Pagamento pendente</h2><p class="suave">${seguro(nomeDoPrestador(p, true))} aceitou · o prazo vence em <strong class="prazo-inline" data-prazo="${p.dates.expiresAt}" role="timer">${relogio(segundosAte(p.dates.expiresAt))}</strong></p>${cobranca(p, nasce)}`;
    }
    return `<h2>Aceito. Aguardando o pagamento</h2><p class="suave">O prazo vence em</p><div class="prazo" data-prazo="${p.dates.expiresAt}" role="timer">${relogio(segundosAte(p.dates.expiresAt))}</div>`;
  }
  if (p.state === 'confirmed') {
    if (souCliente && p.payMode === 'half') {
      const resto = p.amountCents - p.paidCents;
      const fim = p.current
        ? pixAberto(p.current, { nasce })
        : `<div class="acoes-metade">${botao('segunda', `Pagar ${dinheiro(resto)} e confirmar`, 'botao--acao')}</div>`;
      return `<h2>${seguro(nomeDoPrestador(p, true))} vai fazer</h2><p class="suave">Pago: ${dinheiro(p.paidCents)}. O restante é pago após a confirmação do serviço.</p>${fim}`;
    }
    if (souCliente && p.can.confirm) {
      return `<h2>${seguro(primeiro(nomeDoPrestador(p, true)))} marcou como feito</h2><p class="suave">A confirmação libera o repasse. Sem resposta, o repasse é liberado em 48 h.</p><div class="acoes-metade">${botao('confirmar', 'Confirmar serviço', 'botao--acao')}${botao('disputar', 'Abrir disputa')}</div>`;
    }
    if (souCliente) {
      const texto = p.dates.disputedAt
        ? 'Disputa aberta. O repasse fica retido até o suporte decidir.'
        : p.dates.markedDoneAt
          ? `${seguro(primeiro(nomeDoPrestador(p, true)))} marcou como feito em ${dataHora(p.dates.markedDoneAt)}.`
          : 'O horário está combinado e o pagamento registrado.';
      return `<h2>${seguro(nomeDoPrestador(p, true))} vai fazer</h2><p class="suave">${texto}</p>`;
    }
    return `<h2>Serviço aceito</h2>${prestadorConfirmado(p)}`;
  }
  if (p.state === 'completed') {
    return `<h2>Feito</h2><p class="suave">${souCliente ? `${seguro(nomeDoPrestador(p, true))} concluiu o serviço.` : `${dinheiro(p.split.providerCents)} liberados.`}</p>${souCliente ? `<div class="acoes-metade"><a class="botao botao--acao" href="#/recibo/${p.id}">Ver recibo</a></div>` : ''}`;
  }
  if (p.state === 'expired') {
    return `<h2>As metades se soltaram</h2><p class="suave">O prazo passou sem pagamento. A cobrança foi removida e não há nada a estornar.</p>${p.can.reopen ? `<div class="acoes-metade">${botao('reabrir', 'Publicar de novo', 'botao--acao')}</div>` : ''}`;
  }
  return '<h2>Pedido cancelado</h2><p class="suave">Nenhuma cobrança ficou aberta.</p>';
}

function secaoDetalhes(p, souCliente) {
  const foto = p.photo
    ? `<img class="pedido-foto" src="${seguro(p.photo)}" alt="Foto do serviço">`
    : '';
  const prestador = p.counterpart && p.counterpart.role === 'prestador' ? p.counterpart : null;
  const perfilPrestador =
    souCliente && prestador
      ? `<div class="perfil-linha">${
          prestador.foto
            ? `<img class="perfil-foto" src="${seguro(prestador.foto)}" alt="Foto de ${seguro(prestador.name)}">`
            : `<span class="perfil-foto perfil-foto--vazia" aria-hidden="true">${iniciais(prestador.name)}</span>`
        }<div>${prestador.oficio ? `<strong>${seguro(prestador.oficio)}</strong>` : ''}${prestador.bio ? `<span>${seguro(prestador.bio)}</span>` : ''}</div></div>`
      : '';
  const prestadorLinha =
    souCliente && prestador ? `<dt>Quem faz</dt><dd>${seguro(prestador.name)}</dd>` : '';
  const enderecoLinha = p.address ? `<dt>Endereço</dt><dd>${seguro(p.address)}</dd>` : '';
  const contexto =
    souCliente && p.state === 'awaiting_payment' && prestador
      ? reputacao(p.counterpart)
      : !souCliente && p.state === 'open' && p.counterpart
        ? historicoDoCliente(p.counterpart)
        : '';
  return `<section class="inspetor-secao" aria-label="Detalhes do serviço">
    <h3 class="secao-titulo">Detalhes do serviço</h3>
    ${foto}<p>${seguro(p.detail)}</p>
    <dl class="dados"><dt>${souCliente ? 'Cliente' : 'Quem pede'}</dt><dd>${seguro(p.clientName)}</dd>${prestadorLinha}<dt>Quando</dt><dd>${quando(p.scheduledAt)}</dd><dt>Onde</dt><dd>${seguro(p.neighborhood)}</dd>${enderecoLinha}</dl>
    ${perfilPrestador}
    ${contexto}
  </section>`;
}

/** Remarcação: proposta pendente aparece para as duas partes com o próximo passo claro. */
function secaoRemarca(p, souCliente) {
  if (!p.scheduledProposedAt) return '';
  const nova = quando(p.scheduledProposedAt);
  if (p.can.rescheduleAnswer)
    return `<div class="remarca"><p><strong>Nova data proposta por ${seguro(primeiro(p.clientName))}:</strong> ${nova}. A data atual é ${quando(p.scheduledAt)}.</p>
      <div class="acoes-metade">${botao('reschedule-accept', 'Aceitar nova data', 'botao--acao')}${botao('reschedule-decline', 'Manter data atual')}</div></div>`;
  const esperando = souCliente
    ? `aguardando ${seguro(primeiro(nomeDoPrestador(p, true)))} aceitar`
    : `${seguro(primeiro(p.clientName))} propôs esta data; responder é rápido`;
  return `<div class="remarca"><p><strong>Nova data proposta:</strong> ${nova} (${esperando}).</p></div>`;
}

function secaoDuvidas(p, souCliente) {
  const outro = souCliente ? (p.counterpart?.name ?? null) : p.clientName;
  if (!p.questions.length && !(p.can.ask && outro)) return '';
  return `<section class="inspetor-secao">${canalDuvidas(p, outro)}</section>`;
}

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
  if (p.can.reschedule) itens.push({ acao: 'remarcar', texto: 'Remarcar dia e hora' });
  if (p.can.cancel) itens.push({ acao: 'cancelar', texto: 'Cancelar pedido', perigo: true });
  if (p.can.decline) itens.push({ acao: 'recusar', texto: 'Recusar pedido', perigo: true });
  itens.push({ acao: 'gaveta', texto: 'Detalhes técnicos' });
  const suporte = linkDoSuporte(p.id);
  if (suporte) itens.push({ href: suporte, texto: 'Falar com o suporte' });
  return menuOpcoes(itens);
}

export function desenharPedido(p, { souCliente, demo, junta, nasce }) {
  const remarcavel = p.can.reschedule || p.scheduledProposedAt;
  return `<div class="palco-in estreito">
    <header class="cabeca"><a class="botao botao--voltar voltar" href="#/pedidos">Voltar aos pedidos</a>
      <div><h1 tabindex="-1">${seguro(p.title)}</h1><p class="cabeca-meta">Pedido ${p.id} · ${selo(p.state)}</p></div>${opcoesDe(p)}</header>
    <article class="bloco inspetor ${FILETE[p.state] ?? ''}">
      ${barraEscrow(p, junta)}
      <section class="inspetor-secao inspetor-acao">${secaoAcao(p, souCliente, nasce)}</section>
      ${remarcavel ? `<section class="inspetor-secao" aria-label="Remarcação">${secaoRemarca(p, souCliente)}</section>` : ''}
      ${secaoDetalhes(p, souCliente)}
      <section class="inspetor-secao"><h3 class="secao-titulo">Eixo do acordo</h3>${historico(p)}${rastro(p, souCliente, { compacto: true })}</section>
      ${secaoDuvidas(p, souCliente)}
    </article>
    ${ferramentasDeTeste(p, demo)}
  </div>`;
}
