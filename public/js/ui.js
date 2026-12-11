// Peças compartilhadas: formatação de dinheiro, avisos, modal do sistema, menus e dicas.
export const dinheiro = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const seguro = (texto) => String(texto).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function avisar(texto, erro = false) {
  document.querySelector('.aviso')?.remove();
  const aviso = Object.assign(document.createElement('div'), {
    className: erro ? 'aviso erro-geral' : 'aviso',
    textContent: texto,
  });
  aviso.setAttribute('role', erro ? 'alert' : 'status');
  document.body.append(aviso);
  setTimeout(() => aviso.remove(), 4000);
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

export function fecharFlutuantes() {
  document.addEventListener('click', (evento) => {
    for (const aberto of document.querySelectorAll('details[open]')) {
      if (!aberto.contains(evento.target)) aberto.open = false;
    }
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape') return;
    for (const aberto of document.querySelectorAll('details[open]')) {
      aberto.open = false;
      aberto.querySelector('summary').focus();
    }
  });
}

/** Menu "Opções" igual em todas as telas de detalhe; ação destrutiva só aqui, e sempre com confirmação. */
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
  return `<details class="menu"><summary class="botao">Opções</summary><ul>${linhas}</ul></details>`;
}

export const info = (rotulo, texto) =>
  `<details class="info"><summary aria-label="${rotulo}"></summary><p>${texto}</p></details>`;
