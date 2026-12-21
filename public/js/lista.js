// Lista lateral de pedidos, com busca, combobox próprio, chips removíveis e tooltip no trilho.
import { LADOS, ROTULOS, urgencia } from './format.js';
import { dinheiro, seguro } from './ui.js';
import { hidratarIcones } from './icones.js';
import { estado } from './estado.js';

const lista = document.querySelector('.lista');
const busca = document.querySelector('#busca');
const ativos = document.querySelector('.filtros-ativos');
const botaoFiltro = document.querySelector('[data-filtro-selecao]');
const ROTULOS_FILTRO = {
  todos: 'Todos',
  abertos: 'Abertos',
  curso: 'Em curso',
  encerrados: 'Encerrados',
};

function item(pedido) {
  const [classe, lado] = LADOS[pedido.side];
  const aviso = urgencia(pedido);
  const atual = pedido.id === estado.aberto ? 'aria-current="true"' : '';
  const foto = pedido.photo
    ? `<img class="lista-foto" src="${seguro(pedido.photo)}" alt="">`
    : `<span class="lista-foto lista-sem-foto" aria-hidden="true">${seguro(pedido.title.slice(0, 1).toUpperCase())}</span>`;
  const dica = `Pedido ${pedido.id} · ${pedido.title} · ${ROTULOS[pedido.state][0]} · ${dinheiro(pedido.amountCents)}`;
  return `<li><a href="#/pedido/${pedido.id}" ${atual} data-tooltip="${seguro(dica)}">${foto}<strong>${seguro(pedido.title)}</strong><b class="quanto">${dinheiro(pedido.amountCents)}</b>
    <span class="meta"><i class="lado-${classe}">${lado}</i>${ROTULOS[pedido.state][0]} · ${seguro(pedido.neighborhood)}</span>${aviso ? `<span class="urgente">${aviso}</span>` : ''}</a></li>`;
}

function mensagemVazia() {
  if (estado.termo || estado.filtro !== 'todos') {
    const quando = estado.termo ? `com “${seguro(estado.termo)}”` : 'nesta situação';
    return `<li class="lista-vazia">Nada ${quando}. <button type="button" class="link" data-acao="limpar">${estado.termo ? 'Limpar busca' : 'Limpar filtro'}</button></li>`;
  }
  return estado.eu.role === 'cliente'
    ? '<li class="lista-vazia">Nenhum pedido ainda. O primeiro começa em “Novo pedido”.</li>'
    : '<li class="lista-vazia">Nenhum pedido aberto agora. Eles aparecem aqui assim que alguém publica.</li>';
}

function sincronizarFiltro() {
  if (botaoFiltro) {
    botaoFiltro.value = estado.filtro;
    const rotulo = botaoFiltro.querySelector('[data-selecao-rotulo]');
    if (rotulo) rotulo.textContent = ROTULOS_FILTRO[estado.filtro] ?? 'Todos';
    const caixa = botaoFiltro.closest('[data-selecao]');
    caixa?.querySelectorAll('[role=option]').forEach((o) => {
      o.setAttribute('aria-selected', String(o.dataset.valor === estado.filtro));
    });
  }
  if (!ativos) return;
  const chips = [];
  if (estado.filtro !== 'todos') {
    chips.push(
      `<button type="button" class="chip-ativo" data-acao="limpar-filtro" aria-label="Remover filtro ${ROTULOS_FILTRO[estado.filtro]}">${ROTULOS_FILTRO[estado.filtro]} <span aria-hidden="true" data-icone="x"></span></button>`,
    );
  }
  if (estado.termo) {
    chips.push(
      `<button type="button" class="chip-ativo" data-acao="limpar-termo" aria-label="Limpar busca">“${seguro(estado.termo)}” <span aria-hidden="true" data-icone="x"></span></button>`,
    );
  }
  ativos.hidden = !chips.length;
  ativos.innerHTML = chips.join('');
  hidratarIcones(ativos);
}

export function desenharLista() {
  sincronizarFiltro();
  lista.innerHTML = estado.pedidos.length ? estado.pedidos.map(item).join('') : mensagemVazia();
}

export function limparBusca() {
  busca.value = '';
  estado.termo = '';
  estado.filtro = 'todos';
}

export function limparFiltro() {
  estado.filtro = 'todos';
}

export function limparTermo() {
  busca.value = '';
  estado.termo = '';
}
