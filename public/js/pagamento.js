// Como eu pago: Pix integral, metade agora ou cartão de 2 a 12x. O QR e o prazo vêm da cobrança do servidor.
import { estado } from './estado.js';
import { relogio, segundosAte } from './format.js';
import { dinheiro, info, seguro } from './ui.js';

const FORMAS = [
  ['full', 'Pix integral'],
  ['half', 'Metade agora'],
  ['card', 'Cartão 2–12x'],
];
const AJUDA_FORMAS =
  'Pix integral: pago tudo agora, de uma vez. Metade agora: pago metade por Pix já e a outra metade só quando eu confirmar o serviço. Cartão: o valor total em 2 a 12 parcelas, na fatura hospedada pelo Asaas.';
const botao = (acao, texto, classe = '') =>
  `<button type="button" class="botao ${classe}" data-acao="${acao}">${texto}</button>`;
const httpSeguro = (url) => (/^https?:\/\//.test(url ?? '') ? seguro(url) : null);

/** QR do provedor. Sem ele, só o código copia e cola; a ilustração aparece apenas no modo de teste. */
function imagemQr(cobranca) {
  const img = (origem, alt) => `<img src="${origem}" width="144" height="144" alt="${alt}">`;
  if (cobranca.qrImage?.startsWith('data:image/'))
    return img(seguro(cobranca.qrImage), 'QR do Pix para pagar este pedido');
  if (estado.config.provider !== 'stub') return '';
  const metade = cobranca.kind === 'full' ? 'inteiro' : 'metade';
  return img(`img/qr-demo-${metade}.svg`, 'QR de teste, sem valor de pagamento');
}

/** Pix aberto: QR, valor, prazo e copia-e-cola. `restante` > 0 mostra a divisão da metade. */
export function pixAberto(cobranca, { nasce = false, total = 0 } = {}) {
  const resto = total - cobranca.amountCents;
  const partes =
    cobranca.kind === 'first_half' && resto > 0
      ? `<dl class="partes"><div><dt>Agora, por Pix</dt><dd>${dinheiro(cobranca.amountCents)}</dd></div><div><dt>Na conclusão</dt><dd>${dinheiro(resto)}</dd></div></dl>
    <p class="suave">Pagamento parcial: o restante só é cobrado quando eu confirmar o serviço.</p>`
      : '';
  const qr = imagemQr(cobranca);
  return `<div class="pix ${qr ? '' : 'pix--sem-qr'}" ${nasce ? 'data-nasce' : ''}>${qr}
    <div><span class="suave">Pagar agora</span><div class="valor">${dinheiro(cobranca.amountCents)}</div>
    <p class="prazo-curto">Vence em <span data-prazo="${cobranca.dueAt}">${relogio(segundosAte(cobranca.dueAt))}</span></p></div>
    <div class="pix-codigo">${botao('copiar', 'Copiar código Pix', 'botao--acao botao--cheio')}<p class="copia"><span class="suave">Código copia e cola</span><code>${seguro(cobranca.pixPayload ?? '')}</code></p></div></div>${partes}`;
}

function cartao(pedido) {
  const n = pedido.installments;
  const opcoes = Array.from({ length: 11 }, (_, i) => i + 2)
    .map(
      (x) =>
        `<li role="option" data-valor="${x}" aria-selected="${x === n}">${x}x de ${dinheiro(Math.round(pedido.amountCents / x))}${pedido.amountCents % x ? ' (aprox.)' : ''}</li>`,
    )
    .join('');
  const fatura = httpSeguro(pedido.current?.invoiceUrl);
  const atual = `${n}x de ${dinheiro(Math.round(pedido.amountCents / n))}${pedido.amountCents % n ? ' (aprox.)' : ''}`;
  return `<div class="campo" data-selecao><span id="rotulo-parcelas">Em quantas parcelas eu pago</span>
    <div class="selecao">
      <button type="button" class="selecao-botao" data-selecao-botao data-parcelas value="${n}" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="rotulo-parcelas"><span data-selecao-rotulo>${atual}</span><span class="selecao-seta" aria-hidden="true"></span></button>
      <ul class="selecao-lista" data-selecao-lista role="listbox" aria-labelledby="rotulo-parcelas" hidden>${opcoes}</ul>
    </div></div>
    <p class="suave">Total de ${dinheiro(pedido.amountCents)} em ${n}x de ${dinheiro(Math.round(pedido.amountCents / n))}. Os dados do cartão são digitados na fatura hospedada pelo Asaas; o Kordo não os vê.</p>
    <div class="acoes-metade">${fatura ? `<a class="botao botao--acao" href="${fatura}" target="_blank" rel="noopener noreferrer">Abrir fatura do cartão</a>` : ''}</div>`;
}

export function cobranca(pedido, nasce) {
  const opcoes = FORMAS.map(
    ([v, t]) =>
      `<label><input type="radio" name="forma" value="${v}" ${pedido.payMode === v ? 'checked' : ''}>${t}</label>`,
  ).join('');
  const meio =
    pedido.payMode === 'card'
      ? cartao(pedido)
      : pedido.current
        ? pixAberto(pedido.current, { nasce, total: pedido.amountCents })
        : '';
  return `<div class="formas-topo"><strong>Como eu pago</strong>${info('Sobre as formas de pagamento', AJUDA_FORMAS)}</div><fieldset class="formas"><legend class="oculto">Forma de pagamento</legend>${opcoes}</fieldset>${meio}`;
}
