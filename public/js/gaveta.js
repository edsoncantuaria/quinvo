// Gaveta lateral de detalhes técnicos: ID da cobrança no provedor e eventos recentes.
import { get } from './api.js';
import { dataHora } from './format.js';
import { seguro } from './ui.js';

const linha = (e) =>
  `<li><time>${dataHora(e.at)}</time><div><strong>${seguro(e.title)}</strong><small>${seguro(e.note)}</small></div><b>${seguro(e.code)}</b></li>`;

export async function abrirGaveta(pedido, provedor) {
  const eventos = pedido ? pedido.events : (await get('/events')).events;
  const cobranca = pedido ? (pedido.current ?? pedido.trail.at(-1)) : null;
  const ambiente = provedor === 'asaas' ? 'no sandbox do Asaas' : 'no provedor simulado';
  const gaveta = document.createElement('dialog');
  gaveta.className = 'gaveta';
  gaveta.setAttribute('aria-labelledby', 'gaveta-titulo');
  gaveta.innerHTML = `<header><h2 id="gaveta-titulo">Detalhes técnicos</h2><button type="button" class="botao botao--curto" data-fechar autofocus>Fechar</button></header>
    <p class="suave">${pedido ? `Pedido ${pedido.id} ${ambiente}.` : `Eventos ${ambiente}.`} Para quem integra; quem usa o Tandem não precisa disto.</p>
    ${pedido ? `<dl class="dados"><dt>ID da cobrança</dt><dd>${cobranca ? seguro(cobranca.externalId) : 'Ainda não existe'}</dd><dt>Situação da cobrança</dt><dd>${cobranca ? seguro(cobranca.status) : '—'}</dd></dl>` : ''}
    <h3>Eventos recentes</h3><ul class="tabela">${eventos.length ? eventos.map(linha).join('') : '<li class="vazio"><div></div><div><strong>Nenhum evento ainda.</strong></div></li>'}</ul><a class="botao" href="#/eventos" data-fechar>Ver todos os eventos</a>`;
  gaveta.addEventListener('click', (e) => {
    if (e.target === gaveta || e.target.closest('[data-fechar]')) gaveta.close();
  });
  gaveta.addEventListener('close', () => gaveta.remove());
  document.body.append(gaveta);
  gaveta.showModal();
}
