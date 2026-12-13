// Rastro do pagamento: o resumo legível da cobrança, do split e do repasse. Nomes técnicos ficam na gaveta.
import { dataHora, primeiro } from './format.js';
import { dinheiro, info } from './ui.js';

const AJUDA = {
  cobranca:
    'A cobrança só existe depois que um prestador aceita o pedido. Se o prazo de 30 minutos vence sem pagamento, ela é removida e não há nada a estornar.',
  split:
    'A divisão (split) é combinada no próprio pagamento: 90% do valor vai para a carteira de quem faz e 10% fica com o Kordo. O Kordo não guarda dinheiro de ninguém.',
  repasse:
    'O repasse é a liberação do que foi pago para quem fez o serviço. Sai quando o cliente confirma, ou 48 h depois de o prestador marcar como feito, se não houver disputa.',
  aviso:
    'O Asaas avisa o Kordo por uma chamada automática (webhook) quando o pagamento acontece. Só então o pedido passa a confirmado. Os detalhes ficam em Detalhes técnicos.',
};

const ultimaPaga = (pedido) => pedido.trail.filter((c) => c.status === 'paid').at(-1);

function textoCobranca(pedido) {
  const paga = ultimaPaga(pedido);
  const tipo = pedido.payMode === 'card' ? 'Fatura' : 'Pix';
  if (paga) {
    const rotulo =
      paga.kind === 'first_half' && pedido.state === 'confirmed'
        ? 'Primeira metade confirmada'
        : 'Confirmada';
    return [`${rotulo} em ${dataHora(paga.paidAt)}`, ''];
  }
  if (pedido.current) return [`${tipo} gerado, aguardando`, ''];
  if (pedido.state === 'expired') return ['Removida no prazo vencido', 'Sem estorno a fazer'];
  return ['Removida no cancelamento', 'Cancelado antes do pagamento'];
}

function textoRepasse(pedido) {
  if (pedido.state === 'completed')
    return [`Liberado em ${dataHora(pedido.dates.completedAt)}`, ''];
  if (pedido.dates.disputedAt) return ['Retido: disputa aberta', ''];
  if (pedido.dates.markedDoneAt)
    return [
      `Aguardando confirmação do cliente desde ${dataHora(pedido.dates.markedDoneAt)}`,
      'Após confirmação do cliente ou 48 h sem disputa',
    ];
  if (ultimaPaga(pedido))
    return [
      'Retido até a confirmação do cliente',
      'Após confirmação do cliente ou 48 h sem disputa',
    ];
  return [pedido.current ? 'Aguardando o pagamento' : 'Nada a repassar', ''];
}

function textoAviso(pedido) {
  const paga = ultimaPaga(pedido);
  if (paga) return `Pagamento avisado pelo provedor em ${dataHora(paga.paidAt)}`;
  return pedido.current ? 'Aguardando o aviso de pagamento' : 'Nenhum aviso recebido';
}

const item = (rotulo, ajuda, valor, nota = '') =>
  `<div><dt>${rotulo} ${info(`Sobre ${rotulo.toLowerCase()}`, ajuda)}</dt><dd>${valor}${nota ? `<small>${nota}</small>` : ''}</dd></div>`;

/** Sem cobrança ainda não há o que rastrear. `compacto`: inline no inspetor (sem repetir split nem botão). */
export function rastro(pedido, souCliente, { semSplit = false, compacto = false } = {}) {
  if (!pedido.trail.length) return '';
  const nome = souCliente ? (pedido.counterpart?.name ?? 'O prestador') : pedido.clientName;
  const { providerCents, feeCents } = pedido.split;
  const regra = souCliente
    ? `${primeiro(nome)} só recebe depois que eu confirmar o serviço, ou 48 h depois de ele marcar como feito sem disputa minha, com o valor total pago.`
    : `Os ${dinheiro(providerCents)} são liberados para mim quando ${primeiro(nome)} confirmar o serviço, ou 48 h depois de eu marcar como feito sem disputa, com o valor total pago. Antes disso o valor fica retido.`;
  const [cobranca, notaCobranca] = textoCobranca(pedido);
  const [repasse, notaRepasse] = textoRepasse(pedido);
  if (compacto) {
    return `<section class="rastro rastro--compacto" aria-label="Rastro do pagamento">
      <dl class="rastro-grade rastro-grade--3">${item('Cobrança', AJUDA.cobranca, cobranca, notaCobranca)}
      ${item('Repasse', AJUDA.repasse, repasse, notaRepasse)}
      ${item('Aviso de pagamento', AJUDA.aviso, textoAviso(pedido))}</dl></section>`;
  }
  return `<section class="rastro" aria-label="Rastro do pagamento"><header><h2>Rastro do pagamento ${info('Regra de liberação', regra)}</h2>
    <div class="rastro-lado"><button type="button" class="botao botao--curto" data-acao="gaveta">Detalhes técnicos</button></div></header>
    <dl class="rastro-grade${semSplit ? ' rastro-grade--3' : ''}">${item('Cobrança', AJUDA.cobranca, cobranca, notaCobranca)}
    ${semSplit ? '' : item('Divisão (split)', AJUDA.split, `${dinheiro(providerCents)} + ${dinheiro(feeCents)}`, 'Prestador 90% · Kordo 10%')}
    ${item('Repasse', AJUDA.repasse, repasse, notaRepasse)}
    ${item('Aviso de pagamento', AJUDA.aviso, textoAviso(pedido))}</dl></section>`;
}
