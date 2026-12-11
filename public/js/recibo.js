// Recibo do serviço concluído: quem fez o quê, a divisão paga, avaliação e PDF.
import { linkDoSuporte } from './estado.js';
import { dataHora, primeiro } from './format.js';
import { cabeca } from './telas.js';
import { rastro } from './rastro.js';
import { dinheiro, menuOpcoes, seguro } from './ui.js';

const FORMAS = {
  full: 'Pix integral',
  half: 'Pix em duas metades',
  card: (p) => `Cartão em ${p.installments}x`,
};
const formaDe = (p) =>
  typeof FORMAS[p.payMode] === 'function' ? FORMAS[p.payMode](p) : FORMAS[p.payMode];
const idDaTransacao = (p) =>
  p.trail
    .filter((c) => c.status === 'paid')
    .map((c) => c.externalId)
    .join(', ');

function avaliacao(p) {
  if (p.rating)
    return `${p.rating.stars} de 5${p.rating.text ? ` · “${seguro(p.rating.text)}”` : ''}`;
  return 'Ainda não avaliado';
}

function formularioAvaliacao(p) {
  if (!p.can.rate) return '';
  const opcoes = [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<label><input type="radio" name="stars" value="${n}">${n}<span class="oculto"> de 5</span></label>`,
    )
    .join('');
  return `<form class="avaliar" data-form="avaliar"><fieldset><legend>De 1 a 5, como foi o serviço? <small>5 é ótimo.</small></legend><div class="estrelas">${opcoes}</div></fieldset>
    <label class="campo"><span>Comentário (opcional)</span><input name="text" maxlength="200" autocomplete="off"></label>
    <div class="acoes-metade"><button type="submit" class="botao botao--acao">Enviar avaliação</button></div></form>`;
}

export function recibo(p, souCliente, prestador) {
  const suporte = linkDoSuporte(p.id);
  const pagoEm = p.trail
    .filter((c) => c.paidAt)
    .map((c) => dataHora(c.paidAt))
    .at(0);
  return `<div class="palco-in">${cabeca(
    seguro(p.title),
    `Recibo · Pedido ${p.id}`,
    `#/pedido/${p.id}`,
    menuOpcoes([
      { acao: 'gaveta', texto: 'Detalhes técnicos' },
      ...(suporte ? [{ href: suporte, texto: 'Falar com o suporte' }] : []),
    ]),
  )}
  <div class="junta-area"><div class="junta junta--recibo" data-junta="fechada">
    <section class="bloco metade metade--pede"><span class="estado estado--pago">Pago e concluído</span>
      <h2>Quem fez o quê</h2><dl class="dados"><dt>Quem pediu</dt><dd>${seguro(p.clientName)}</dd><dt>Quem fez</dt><dd>${seguro(prestador)}</dd><dt>Endereço do serviço</dt><dd>${seguro(p.address ?? p.neighborhood)}</dd><dt>Pagamento</dt><dd>${formaDe(p)}</dd><dt>Confirmado em</dt><dd>${pagoEm ?? '—'}</dd><dt>Concluído em</dt><dd>${dataHora(p.dates.completedAt)}</dd><dt>Avaliação do serviço</dt><dd>${avaliacao(p)}</dd></dl>
      ${formularioAvaliacao(p)}
      <p class="suave">Comprovante da cobrança feita pelo Tandem. Não substitui nota fiscal de serviço.</p>
      <div class="acoes-metade"><a class="link" href="#/pedido/${p.id}">Histórico do pedido</a></div></section>
    <section class="bloco metade metade--faz"><span class="lado">Total pago</span><p class="valor">${dinheiro(p.amountCents)}</p>
      <dl class="dados"><dt>Repasse ao prestador</dt><dd>${dinheiro(p.split.providerCents)}</dd><dt>Taxa Tandem (10%)</dt><dd>${dinheiro(p.split.feeCents)}</dd></dl>
      <div class="acoes-metade"><button type="button" class="botao botao--acao" data-acao="pdf">Baixar PDF</button><button type="button" class="botao" data-acao="imprimir">Imprimir recibo</button></div></section>
  </div></div>${rastro(p, souCliente, { semSplit: true })}</div>`;
}

/** Linhas do recibo em texto simples, usadas no PDF. */
export function linhasDoRecibo(p, prestador) {
  return [
    `Pedido ${p.id}: ${p.title}`,
    `Quem pediu: ${p.clientName}`,
    `Quem fez: ${prestador}`,
    `Endereco: ${p.address ?? p.neighborhood}`,
    `Avaliacao: ${p.rating ? `${p.rating.stars} de 5` : 'sem avaliacao'}`,
    `Total pago: ${dinheiro(p.amountCents)}`,
    `Repasse ao prestador: ${dinheiro(p.split.providerCents)}`,
    `Taxa Tandem (10%): ${dinheiro(p.split.feeCents)}`,
    `Pagamento: ${formaDe(p)}`,
    `ID da transacao: ${idDaTransacao(p)}`,
    `Concluido em ${dataHora(p.dates.completedAt)}`,
    `${primeiro(p.clientName)} confirmou o servico.`,
    'Comprovante da cobranca feita pelo Tandem. Nao substitui nota fiscal de servico.',
  ];
}
