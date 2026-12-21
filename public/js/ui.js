// Peças compartilhadas: formatação de dinheiro, avisos, modal do sistema, menus e dicas próprios.
import { icone } from './icones.js';

export const dinheiro = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const seguro = (texto) => String(texto).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function avisar(texto, opcoes = false) {
  const erro = typeof opcoes === 'boolean' ? opcoes : Boolean(opcoes?.erro);
  const acao = typeof opcoes === 'object' ? opcoes?.acao : null;
  document.querySelector('.aviso')?.remove();
  const aviso = document.createElement('div');
  aviso.className = erro ? 'aviso erro-geral' : 'aviso';
  aviso.setAttribute('role', erro ? 'alert' : 'status');
  const msg = document.createElement('span');
  msg.textContent = texto;
  aviso.append(msg);
  if (acao?.href) {
    const link = document.createElement('a');
    link.className = 'link aviso-acao';
    link.href = acao.href;
    link.textContent = acao.texto;
    link.addEventListener('click', () => aviso.remove());
    aviso.append(link);
  }
  document.body.append(aviso);
  setTimeout(() => aviso.remove(), acao ? 6500 : 4000);
}

/** Confirmação no modal do produto (nunca confirm() nativo). Devolve true se a pessoa confirmar. */
export function confirmar({ titulo, texto, acao }) {
  const modal = document.createElement('dialog');
  modal.className = 'modal';
  modal.setAttribute('role', 'alertdialog');
  modal.setAttribute('aria-labelledby', 'modal-titulo');
  modal.setAttribute('aria-describedby', 'modal-texto');
  modal.innerHTML = `<h2 id="modal-titulo">${seguro(titulo)}</h2><p id="modal-texto">${seguro(texto)}</p>
    <form method="dialog" class="acoes"><button class="botao" value="nao" autofocus>Voltar</button><button class="botao botao--perigo" value="sim">${seguro(acao)}</button></form>`;
  document.body.append(modal);
  modal.showModal();
  return new Promise((resolver) =>
    modal.addEventListener('close', () => {
      resolver(modal.returnValue === 'sim');
      modal.remove();
    }),
  );
}

/** Fecha um flutuante próprio (dica, menu) pelo gatilho. */
export function fecharFlutuante(flutuante) {
  const gatilho = flutuante.querySelector('[aria-expanded]');
  const painel = flutuante.querySelector('[data-flutuante-painel]');
  if (gatilho) gatilho.setAttribute('aria-expanded', 'false');
  if (painel) painel.hidden = true;
}

/** Cliques fora e Esc fecham dicas e menus próprios; Esc devolve o foco ao gatilho. */
export function fecharFlutuantes() {
  const todos = () => document.querySelectorAll('[data-flutuante]');
  const fechados = () => [...todos()].filter((f) => f.querySelector('[aria-expanded="true"]'));
  document.addEventListener('click', (evento) => {
    for (const aberto of fechados()) {
      if (!aberto.contains(evento.target)) fecharFlutuante(aberto);
    }
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape') return;
    for (const aberto of fechados()) {
      fecharFlutuante(aberto);
      aberto.querySelector('[aria-expanded]')?.focus();
    }
  });
}

/** Liga os flutuantes próprios de uma raiz: botão alterna o painel; abrir um fecha os outros. */
export function ligarFlutuantes(raiz = document) {
  for (const flutuante of raiz.querySelectorAll('[data-flutuante]')) {
    const gatilho = flutuante.querySelector('[aria-expanded]');
    const painel = flutuante.querySelector('[data-flutuante-painel]');
    if (!gatilho || !painel || gatilho.dataset.flutuanteLigado) continue;
    gatilho.dataset.flutuanteLigado = '1';
    gatilho.addEventListener('click', () => {
      const abrir = painel.hidden;
      for (const outro of fechadosEm(flutuante)) fecharFlutuante(outro);
      painel.hidden = !abrir;
      gatilho.setAttribute('aria-expanded', String(abrir));
    });
  }
}

function fechadosEm(exceto) {
  return [...document.querySelectorAll('[data-flutuante]')]
    .filter((f) => f !== exceto)
    .filter((f) => f.querySelector('[aria-expanded="true"]'));
}

/** Menu "Opções" próprio, igual em todas as telas de detalhe; ação destrutiva só aqui, e sempre com confirmação. */
export function menuOpcoes(itens) {
  const linhas = itens
    .map(
      ({ acao, href, texto, perigo }) =>
        `<li>${
          href
            ? `<a href="${href}">${texto}</a>`
            : `<button type="button" ${perigo ? 'class="perigo"' : ''} data-acao="${acao}">${texto}</button>`
        }</li>`,
    )
    .join('');
  return `<span class="menu" data-flutuante><button type="button" class="botao" aria-expanded="false" aria-haspopup="true"><span data-icone="ellipsis" aria-hidden="true"></span>Opções</button>
    <ul data-flutuante-painel hidden>${linhas}</ul></span>`;
}

/** Dica própria (botão + painel sob demanda; sem details/summary e sem title nativo). */
export const info = (rotulo, texto) =>
  `<span class="dica" data-flutuante><button type="button" class="dica-botao" aria-expanded="false" aria-label="${seguro(rotulo)}">${icone('info', 'ico-16')}</button>
    <span class="dica-painel" data-flutuante-painel hidden role="note">${texto}</span></span>`;
