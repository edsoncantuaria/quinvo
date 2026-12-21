// Gavetas laterais sob demanda: detalhes técnicos/webhooks e criação de novo pedido.
import { get } from './api.js';
import { ligarComponentes } from './componentes.js';
import { dataHora } from './format.js';
import { ligarFormularios } from './formularios.js';
import { formularioNovo, formularioRemarcar } from './telas.js';
import { seguro } from './ui.js';

const linha = (e) =>
  `<li><time>${dataHora(e.at)}</time><div><strong>${seguro(e.title)}</strong><small>${seguro(e.note)}</small></div><b>${seguro(e.code)}</b></li>`;

export async function abrirGaveta(pedido, ambiente) {
  const eventos = pedido ? pedido.events : (await get('/events')).events;
  const cobranca = pedido ? (pedido.current ?? pedido.trail.at(-1)) : null;
  const gaveta = document.createElement('dialog');
  gaveta.className = 'gaveta';
  gaveta.setAttribute('aria-labelledby', 'gaveta-titulo');
  gaveta.innerHTML = `<header><h2 id="gaveta-titulo">Detalhes técnicos</h2><button type="button" class="botao botao--curto" data-fechar autofocus>Fechar</button></header>
    <p class="suave">${pedido ? `Pedido ${pedido.id} no ${ambiente}.` : `Webhooks ativos no ${ambiente}.`} Para quem integra; quem usa o Quinvo não precisa disto.</p>
    ${pedido ? `<dl class="dados"><dt>ID da cobrança</dt><dd>${cobranca ? seguro(cobranca.externalId) : 'Ainda não existe'}</dd><dt>Situação da cobrança</dt><dd>${cobranca ? seguro(cobranca.status) : '—'}</dd></dl>` : ''}
    <h3>Eventos recentes</h3><ul class="tabela">${eventos.length ? eventos.map(linha).join('') : '<li class="vazio"><div></div><div><strong>Nenhum evento ainda.</strong></div></li>'}</ul><a class="botao" href="#/eventos" data-fechar>Ver todos os eventos</a>`;
  gaveta.addEventListener('click', (e) => {
    if (e.target === gaveta || e.target.closest('[data-fechar]')) gaveta.close();
  });
  gaveta.addEventListener('close', () => gaveta.remove());
  document.body.append(gaveta);
  gaveta.showModal();
}

export function fecharNovoPedido() {
  const aberta = document.querySelector('dialog.gaveta--form');
  if (aberta) {
    aberta.dataset.silencioso = '1';
    aberta.close();
  }
}

/** Gaveta de remarcação: cliente propõe nova data; o prestador aceita ou mantém a atual. */
export function abrirRemarcar({ recarregar }) {
  fecharNovoPedido();
  const gaveta = document.createElement('dialog');
  gaveta.className = 'gaveta gaveta--form';
  gaveta.setAttribute('aria-labelledby', 'remarcar-titulo');
  gaveta.innerHTML = `<header><div><h2 id="remarcar-titulo">Remarcar dia e hora</h2><p class="suave">A proposta chega ao prestador, que aceita ou mantém a data atual.</p></div><button type="button" class="botao botao--curto" data-fechar>Fechar</button></header>
    ${formularioRemarcar()}`;
  gaveta.addEventListener('click', (e) => {
    if (e.target === gaveta || e.target.closest('[data-fechar]')) gaveta.close();
  });
  gaveta.addEventListener('close', () => gaveta.remove());
  document.body.append(gaveta);
  ligarFormularios(gaveta, {
    recarregar,
    ir: (hash) => {
      gaveta.close();
      location.hash = hash;
    },
  });
  ligarComponentes(gaveta);
  gaveta.showModal();
}

export function abrirNovoPedido({ recarregar, ir, aoFechar }) {
  fecharNovoPedido();
  const gaveta = document.createElement('dialog');
  gaveta.className = 'gaveta gaveta--form';
  gaveta.setAttribute('aria-labelledby', 'novo-pedido-titulo');
  gaveta.innerHTML = `<header><div><h2 id="novo-pedido-titulo">Novo pedido</h2><p class="suave">Publicar não cobra nada. O Pix só nasce quando alguém aceita.</p></div><button type="button" class="botao botao--curto" data-fechar>Fechar</button></header>
    ${formularioNovo()}`;
  gaveta.addEventListener('click', (e) => {
    if (e.target === gaveta || e.target.closest('[data-fechar]')) gaveta.close();
  });
  gaveta.addEventListener('close', () => {
    const silencioso = gaveta.dataset.silencioso === '1';
    gaveta.remove();
    if (!silencioso && aoFechar) aoFechar();
  });
  document.body.append(gaveta);
  ligarFormularios(gaveta, {
    recarregar,
    ir: (hash) => {
      gaveta.dataset.silencioso = '1';
      gaveta.close();
      ir(hash);
    },
  });
  ligarComponentes(gaveta);
  gaveta.showModal();
}
