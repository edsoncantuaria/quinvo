// Canal de dúvidas do pedido, reputação de quem faz e histórico de quem pede.
import { mesAno, primeiro } from './format.js';
import { seguro } from './ui.js';

const estrelas = (media) => media.toFixed(1).replace('.', ',');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Quem vai fazer o serviço: reputação calculada dos pedidos reais, para eu decidir pagar com confiança. */
export function reputacao(pessoa) {
  const nota =
    pessoa.averageStars === null
      ? 'Sem avaliações ainda'
      : `${estrelas(pessoa.averageStars)} de 5 · ${plural(pessoa.ratings, 'avaliação', 'avaliações')}`;
  return `<dl class="dados dados--reputacao"><dt>Avaliação</dt><dd>${nota}</dd><dt>Serviços concluídos</dt><dd>${pessoa.completed} · ${plural(pessoa.disputes, 'disputa', 'disputas')}</dd><dt>No Combri desde</dt><dd>${mesAno(pessoa.since)}</dd></dl>`;
}

/** Quem pede, visto por quem vai aceitar. */
export function historicoDoCliente(pessoa) {
  return `<dl class="dados dados--curto"><dt>Histórico de ${seguro(primeiro(pessoa.name))}</dt><dd>${plural(pessoa.completed, 'pedido concluído', 'pedidos concluídos')}, ${plural(pessoa.disputes, 'disputa', 'disputas')}</dd><dt>Pagamento</dt><dd>Pix, 30 min após o aceite</dd></dl>`;
}

function resposta(pergunta) {
  if (pergunta.answer) return seguro(pergunta.answer);
  if (pergunta.canAnswer) {
    return `<form class="duvida" data-form="resposta" data-pergunta="${pergunta.id}"><label class="campo"><span>Responder a ${seguro(primeiro(pergunta.authorName))}</span><input name="text" data-regra="texto" data-minimo="1" maxlength="140" autocomplete="off"></label>
      <div class="acoes-metade"><button type="submit" class="botao">Enviar resposta</button></div></form>`;
  }
  return pergunta.mine ? 'Aguardando resposta.' : 'Sem resposta ainda.';
}

/** `outro` é o nome de quem vai responder; sem ele (cliente sem prestador) não há a quem perguntar. */
export function canalDuvidas(pedido, outro) {
  const itens = pedido.questions
    .map(
      (q) =>
        `<li><b>${seguro(q.text)}</b><span>${q.authorName && !q.mine ? `${seguro(primeiro(q.authorName))} perguntou. ` : ''}${resposta(q)}</span></li>`,
    )
    .join('');
  const pergunta =
    pedido.can.ask && outro
      ? `<form class="duvida" data-form="pergunta"><label class="campo"><span>Perguntar a ${seguro(primeiro(outro))}</span><input name="text" data-regra="texto" maxlength="140" autocomplete="off"></label>
    <div class="acoes-metade"><button type="submit" class="botao">Enviar pergunta</button></div></form>`
      : '';
  return `<h3>Dúvidas do pedido</h3>${itens ? `<ul class="duvidas">${itens}</ul>` : ''}${pergunta}`;
}
