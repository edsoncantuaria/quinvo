// Lista lateral de pedidos, com busca e filtros por situação.
import { LADOS, ROTULOS, urgencia } from './format.js';
import { dinheiro, seguro } from './ui.js';
import { estado } from './estado.js';

const lista = document.querySelector('.lista');
const busca = document.querySelector('#busca');

function item(pedido) {
  const [classe, lado] = LADOS[pedido.side];
  const aviso = urgencia(pedido);
  const atual = pedido.id === estado.aberto ? 'aria-current="true"' : '';
  const foto = pedido.photo
    ? `<img class="lista-foto" src="${seguro(pedido.photo)}" alt="">`
    : `<span class="lista-foto lista-sem-foto" aria-hidden="true">${seguro(pedido.title.slice(0, 1).toUpperCase())}</span>`;
  return `<li><a href="#/pedido/${pedido.id}" ${atual}>${foto}<strong>${seguro(pedido.title)}</strong><b class="quanto">${dinheiro(pedido.amountCents)}</b>
    <span class="meta"><i class="lado-${classe}">${lado}</i>${ROTULOS[pedido.state][0]} · ${seguro(pedido.neighborhood)}</span>${aviso ? `<span class="urgente">${aviso}</span>` : ''}</a></li>`;
}

function mensagemVazia() {
  if (estado.termo || estado.filtro !== 'todos') {
    const quando = estado.termo ? `com “${seguro(estado.termo)}”` : 'nesta situação';
    return `<li class="lista-vazia">Nada ${quando}. <button class="link" data-acao="limpar">${estado.termo ? 'Limpar busca' : 'Limpar filtro'}</button></li>`;
  }
  return estado.eu.role === 'cliente'
    ? '<li class="lista-vazia">Nenhum pedido ainda. O primeiro começa em “Novo pedido”.</li>'
    : '<li class="lista-vazia">Nenhum pedido aberto agora. Eles aparecem aqui assim que alguém publica.</li>';
}

export function desenharLista() {
  for (const chip of document.querySelectorAll('[data-filtro]'))
    chip.setAttribute('aria-pressed', String(chip.dataset.filtro === estado.filtro));
  lista.innerHTML = estado.pedidos.length ? estado.pedidos.map(item).join('') : mensagemVazia();
}

export function limparBusca() {
  busca.value = '';
  estado.termo = '';
  estado.filtro = 'todos';
}
