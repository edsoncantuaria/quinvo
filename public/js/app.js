// Rotas por hash, lista lateral, gavetas sob demanda e atualização ao vivo do pedido aberto.
import { ApiError, get, post } from './api.js';
import { carregarPedido, criarAcoes } from './acoes.js';
import { ligarFormularios } from './formularios.js';
import { JUNTA, hora, iniciais, relogio, segundosAte } from './format.js';
import { abrirNovoPedido, fecharNovoPedido } from './gaveta.js';
import { desenharLista } from './lista.js';
import { desenharPedido } from './pedido.js';
import { recibo } from './recibo.js';
import { estado, nomeDoAmbiente, souCliente } from './estado.js';
import { hidratarIcones } from './icones.js';
import * as telas from './telas.js';
import { avisar, fecharFlutuante, fecharFlutuantes, seguro } from './ui.js';
import { ligarComponentes } from './componentes.js';

const app = document.querySelector('.app');
const palco = document.querySelector('.palco');
const busca = document.querySelector('#busca');
const eu = document.querySelector('.eu');
const novoPedido = document.querySelector('#novo-pedido');
const SONDAGEM_MS = 3000;
const TERMINAIS = ['completed', 'expired', 'cancelled'];

const rota = () => location.hash.replace(/^#\//, '').split('/');
const ir = (hash) => {
  location.hash = hash;
};
const ocupado = () =>
  document.activeElement?.matches('input:not([type=radio]), textarea') &&
  document.activeElement.value !== '';

function textoStatusWebhooks() {
  const nome = nomeDoAmbiente();
  const ambiente = nome[0].toUpperCase() + nome.slice(1);
  const detalhe = estado.ultimoEvento
    ? `Webhooks ativos · último evento ${hora(estado.ultimoEvento)}`
    : 'Webhooks ativos · nenhum evento ainda';
  return `${ambiente} · ${detalhe}`;
}

function atualizarStatusWebhooks() {
  const status = eu.querySelector('.eu-status span');
  if (status) status.textContent = textoStatusWebhooks();
}

function desenharEu() {
  novoPedido.hidden = !souCliente();
  const papel = souCliente() ? 'Cliente · pede' : 'Prestador · faz';
  eu.innerHTML = `<div class="eu-menu">
    <button type="button" class="eu-gatilho" aria-expanded="false">
      <span class="eu-selo" aria-hidden="true">${iniciais(estado.eu.name)}</span>
      <span class="eu-texto"><strong>${seguro(estado.eu.name)}</strong><span>${papel}</span></span>
      <span class="eu-seta-ico" aria-hidden="true" data-icone="chevron-down"></span>
    </button>
    <div class="eu-lista" hidden>
      <div class="eu-cabeca">
        <span class="eu-email">${seguro(estado.eu.email)}</span>
        <span class="eu-status"><i aria-hidden="true"></i><span>${seguro(textoStatusWebhooks())}</span></span>
      </div>
      <ul>
        <li><a href="#/conta">Conta</a></li>
        <li><button type="button" data-acao="gaveta">Eventos e webhooks</button></li>
        <li><button type="button" class="perigo" data-acao="sair">Sair da conta</button></li>
      </ul>
    </div>
  </div>`;
  hidratarIcones(eu);
}

function fecharMenuEu() {
  const gatilho = eu.querySelector('.eu-gatilho');
  const lista = eu.querySelector('.eu-lista');
  if (gatilho && lista) {
    lista.hidden = true;
    gatilho.setAttribute('aria-expanded', 'false');
  }
}

async function atualizarLista() {
  const consulta = new URLSearchParams({ q: estado.termo, filter: estado.filtro });
  const [{ orders }, { events }] = await Promise.all([get(`/orders?${consulta}`), get('/events')]);
  estado.pedidos = orders;
  estado.ultimoEvento = events[0]?.at ?? null;
  desenharLista();
  atualizarStatusWebhooks();
}

const vazio = () =>
  `<div class="palco-in estreito"><div class="bloco vazio-estado"><h1 tabindex="-1">${souCliente() ? 'Nenhum pedido ainda' : 'Nenhum pedido aberto'}</h1><p class="suave">${souCliente() ? 'Descreva o serviço e proponha um valor. Publicar não cobra nada; o Pix só nasce quando um prestador aceita.' : 'Os pedidos abertos aparecem na lista assim que alguém publica.'}</p>${souCliente() ? '<div class="acoes-metade"><a class="botao botao--acao" href="#/novo">Novo pedido</a></div>' : ''}</div></div>`;

async function desenharPalco(opcoes = {}) {
  const [secao, id] = rota();
  const pedido = estado.pedido;
  const opcao = { souCliente: souCliente(), demo: estado.config.demo, ...opcoes };
  const secoes = {
    carteira: telas.carteira,
    conta: telas.conta,
    eventos: telas.eventos,
  };
  if (secoes[secao]) palco.innerHTML = await secoes[secao]();
  else if (secao === 'recibo')
    palco.innerHTML =
      pedido?.state === 'completed' && String(pedido.id) === id
        ? recibo(pedido, souCliente(), souCliente() ? pedido.counterpart.name : estado.eu.name)
        : telas.naoAchado();
  else if (!estado.aberto && !estado.pedidos.length) palco.innerHTML = vazio();
  else palco.innerHTML = pedido ? desenharPedido(pedido, opcao) : telas.naoAchado();
  ligarFormularios(palco, { recarregar, ir });
  ligarComponentes(palco);
  if (secao === 'novo') {
    abrirNovoPedido({
      recarregar,
      ir,
      aoFechar: () => {
        if (rota()[0] === 'novo') ir(estado.aberto ? `#/pedido/${estado.aberto}` : '#/pedidos');
      },
    });
  } else {
    fecharNovoPedido();
  }
}

async function lerPedido(id) {
  try {
    estado.pedido = await carregarPedido(id);
  } catch (erro) {
    if (!(erro instanceof ApiError) || erro.status !== 404) throw erro;
    estado.pedido = null;
  }
}

/** Busca de novo o pedido aberto e redesenha. Se a situação mudou, as metades deslizam do estado antigo para o novo. */
async function recarregar() {
  const anterior = estado.pedido;
  if (estado.aberto) await lerPedido(estado.aberto);
  await atualizarLista();
  const agora = estado.pedido;
  const mudou = anterior && agora && anterior.id === agora.id && anterior.state !== agora.state;
  await desenharPalco(
    mudou
      ? {
          junta: JUNTA[anterior.state],
          nasce: anterior.state === 'open' && agora.state === 'awaiting_payment',
        }
      : {},
  );
  if (!mudou) return;
  const junta = palco.querySelector('.junta');
  if (!junta) return;
  junta.getBoundingClientRect();
  junta.dataset.junta = JUNTA[agora.state];
}

async function executar(fazer, mensagem, opcoes) {
  try {
    await fazer();
  } catch (erro) {
    if (!(erro instanceof ApiError)) throw erro;
    avisar(erro.message, true);
    await recarregar();
    return;
  }
  await recarregar();
  if (mensagem) avisar(mensagem, opcoes);
}

function marcarNavegacao(secao) {
  const atual = { carteira: 'carteira', conta: 'conta', eventos: 'conta' }[secao] ?? 'pedidos';
  for (const link of document.querySelectorAll('a[data-secao]')) {
    if (link.dataset.secao === atual) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

async function navegar(foco = true) {
  const [secao = 'pedidos', id] = rota();
  if (secao !== 'novo') fecharNovoPedido();
  if ((secao === 'pedido' || secao === 'recibo') && id) estado.aberto = Number(id) || null;
  app.dataset.vista = secao === '' || secao === 'pedidos' ? 'lista' : 'detalhe';
  marcarNavegacao(secao);
  desenharEu();
  await atualizarLista();
  if (
    !estado.aberto &&
    !['carteira', 'conta', 'eventos'].includes(secao) &&
    matchMedia('(min-width: 768px)').matches
  )
    estado.aberto = estado.pedidos[0]?.id ?? null;
  if (estado.aberto && !['carteira', 'conta', 'eventos'].includes(secao))
    await lerPedido(estado.aberto);
  else estado.pedido = null;
  desenharLista();
  await desenharPalco();
  document.querySelector('.lista [aria-current]')?.scrollIntoView({ block: 'nearest' });
  palco.scrollTop = 0;
  scrollTo(0, 0);
  if (foco && app.dataset.vista === 'detalhe' && secao !== 'novo')
    palco.querySelector('h1')?.focus({ preventScroll: true });
}

const acoes = criarAcoes({
  executar,
  ir,
  rota,
  recarregar,
  atualizarLista,
  atualizarCarteira: async () => {
    const campoBusca = palco.querySelector('[data-busca="carteira"]');
    const termo = campoBusca?.value ?? '';
    const { wallet } = await get(`/wallet?q=${encodeURIComponent(termo)}`);
    const lista = palco.querySelector('.tabela');
    if (lista) lista.innerHTML = telas.linhasLancamentos(wallet, termo, estado.filtroCarteira);
    for (const botao of palco.querySelectorAll('[data-acao="filtrar-carteira"]')) {
      botao.setAttribute('aria-pressed', String(botao.dataset.filtro === estado.filtroCarteira));
    }
  },
  recarregarTela: async () => {
    busca.value = '';
    estado.termo = '';
    await desenharPalco();
  },
});

document.addEventListener('click', (evento) => {
  const gatilhoEu = evento.target.closest('.eu-gatilho');
  if (gatilhoEu) {
    const lista = eu.querySelector('.eu-lista');
    if (lista) {
      const abrir = lista.hidden;
      lista.hidden = !abrir;
      gatilhoEu.setAttribute('aria-expanded', String(abrir));
    }
    return;
  }
  if (!evento.target.closest('.eu-menu')) fecharMenuEu();
  const linkMenu = evento.target.closest('.eu-lista a');
  if (linkMenu) {
    fecharMenuEu();
    return;
  }
  const alvo = evento.target.closest('[data-acao]');
  if (!alvo) return;
  fecharMenuEu();
  const flutuante = alvo.closest('[data-flutuante]');
  if (flutuante) fecharFlutuante(flutuante);
  acoes[alvo.dataset.acao](alvo);
});

document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape') fecharMenuEu();
});

document.addEventListener('change', (evento) => {
  if (evento.target.matches('[data-filtro-selecao]')) {
    estado.filtro = evento.target.value;
    atualizarLista();
    return;
  }
  const { name, value } = evento.target;
  const parcelas = evento.target.matches('[data-parcelas]');
  if (!parcelas && name !== 'forma') return;
  const corpo = parcelas
    ? { payMode: 'card', installments: Number(value) }
    : { payMode: value, installments: estado.pedido.installments };
  executar(() => post(`/orders/${estado.pedido.id}/pay-mode`, corpo)).then(() =>
    palco.querySelector(parcelas ? '[data-parcelas]' : `input[value="${value}"]`)?.focus(),
  );
});

let atrasoBusca;
document.addEventListener('input', (evento) => {
  const tipo = evento.target.dataset.busca;
  if (evento.target === busca) {
    clearTimeout(atrasoBusca);
    atrasoBusca = setTimeout(() => {
      estado.termo = busca.value.trim();
      atualizarLista();
    }, 200);
  } else if (tipo) {
    clearTimeout(atrasoBusca);
    atrasoBusca = setTimeout(async () => {
      const termo = evento.target.value;
      const lista = palco.querySelector('.tabela');
      lista.innerHTML =
        tipo === 'carteira'
          ? telas.linhasLancamentos(
              (await get(`/wallet?q=${encodeURIComponent(termo)}`)).wallet,
              termo,
              estado.filtroCarteira,
            )
          : telas.linhasEventos(
              (await get(`/events?q=${encodeURIComponent(termo)}`)).events,
              termo,
            );
    }, 200);
  }
});

async function sondar() {
  const p = estado.pedido;
  if (
    !p ||
    TERMINAIS.includes(p.state) ||
    document.hidden ||
    ocupado() ||
    !['pedido', 'recibo'].includes(rota()[0])
  )
    return;
  const novo = await carregarPedido(p.id).catch(() => null);
  if (novo && JSON.stringify(novo) !== JSON.stringify(p)) await recarregar();
}

setInterval(() => {
  for (const relogioNaTela of palco.querySelectorAll('[data-prazo]')) {
    const resta = segundosAte(Number(relogioNaTela.dataset.prazo));
    relogioNaTela.textContent = relogio(resta);
  }
}, 1000);
setInterval(() => sondar().catch(() => undefined), SONDAGEM_MS);

addEventListener('offline', () =>
  avisar(
    'Sem conexão. O que está na tela pode estar desatualizado; nova tentativa quando a rede voltar.',
    true,
  ),
);
addEventListener('online', () => avisar('Conexão de volta.'));
addEventListener('hashchange', () => navegar());
fecharFlutuantes();
ligarComponentes(document.body);

/* Trilho da lista: colapsável para só-ícone, com tooltip próprio; estado persistido. */
const appRaiz = document.querySelector('.app');
const lateralRaiz = document.querySelector('.lateral');
const botaoTrilho = document.querySelector('#alternar-trilho');
const TRILHO_CHAVE = 'quinvo-trilho';
function aplicarTrilho(fechado) {
  appRaiz.dataset.trilho = fechado ? 'fechado' : 'aberto';
  lateralRaiz.dataset.trilho = fechado ? 'fechado' : 'aberto';
  botaoTrilho.setAttribute('aria-expanded', String(!fechado));
  const rotulo = `${fechado ? 'Expandir' : 'Colapsar'} lista de pedidos`;
  botaoTrilho.setAttribute('aria-label', rotulo);
  botaoTrilho.querySelector('.oculto').textContent = rotulo;
  try {
    localStorage.setItem(TRILHO_CHAVE, fechado ? 'fechado' : 'aberto');
  } catch {
    /* armazenamento indisponível: a preferência só não persiste */
  }
}
botaoTrilho?.addEventListener('click', () => aplicarTrilho(appRaiz.dataset.trilho !== 'fechado'));
try {
  if (localStorage.getItem(TRILHO_CHAVE) === 'fechado') aplicarTrilho(true);
} catch {
  /* sem armazenamento, o trilho nasce aberto */
}

async function iniciar() {
  palco.innerHTML =
    '<div class="palco-in estreito" aria-busy="true"><div class="bloco esqueleto"><i></i><i></i><i></i></div></div>';
  const { user, config } = await get('/auth/me');
  Object.assign(estado, { eu: user, config });
  await navegar(false);
}
iniciar();
