// Rotas por hash, lista lateral, formulários e atualização ao vivo do pedido aberto.
import { ApiError, get, post } from './api.js';
import { carregarPedido, criarAcoes } from './acoes.js';
import { ligarFormularios } from './formularios.js';
import { JUNTA, dataHora, iniciais, relogio, segundosAte } from './format.js';
import { desenharLista } from './lista.js';
import { desenharPedido } from './pedido.js';
import { recibo } from './recibo.js';
import { estado, nomeDoAmbiente, souCliente } from './estado.js';
import * as telas from './telas.js';
import { avisar, fecharFlutuantes, seguro } from './ui.js';
import { ligarComponentes } from './componentes.js';

const app = document.querySelector('.app');
const palco = document.querySelector('.palco');
const busca = document.querySelector('#busca');
const eu = document.querySelector('.eu');
const novoPedido = document.querySelector('#novo-pedido');
const faixa = document.querySelector('.ambiente');
const SONDAGEM_MS = 3000;
const TERMINAIS = ['completed', 'expired', 'cancelled'];

const rota = () => location.hash.replace(/^#\//, '').split('/');
const ir = (hash) => {
  location.hash = hash;
};
const ocupado = () =>
  document.activeElement?.matches('input:not([type=radio]), textarea') &&
  document.activeElement.value !== '';

function desenharEu() {
  novoPedido.hidden = !souCliente();
  const papel = souCliente() ? 'cliente · eu peço' : 'prestador · eu faço';
  eu.innerHTML = `<span class="eu-selo" aria-hidden="true">${iniciais(estado.eu.name)}</span>
    <div><strong>${seguro(estado.eu.name)}</strong><span>Entrei como <b>${papel}</b></span></div>`;
}

function desenharAmbiente() {
  const nome = nomeDoAmbiente();
  const ambiente = nome[0].toUpperCase() + nome.slice(1);
  const fato = estado.ultimoEvento
    ? `Webhooks ativos · último evento ${dataHora(estado.ultimoEvento)}`
    : 'Webhooks ativos · nenhum evento ainda';
  faixa.innerHTML = `<span class="ambiente-modo"><i aria-hidden="true"></i>${ambiente}</span><span class="ambiente-fato">${fato}</span><button type="button" class="link" data-acao="gaveta">Eventos<span class="oculto"> de pagamento</span></button>`;
}

async function atualizarLista() {
  const consulta = new URLSearchParams({ q: estado.termo, filter: estado.filtro });
  const [{ orders }, { events }] = await Promise.all([get(`/orders?${consulta}`), get('/events')]);
  estado.pedidos = orders;
  estado.ultimoEvento = events[0]?.at ?? null;
  desenharLista();
  desenharAmbiente();
}

const vazio =
  () => `<div class="palco-in"><header class="cabeca"><a class="link voltar" href="#/conta">Voltar</a><div><h1 tabindex="-1">Primeiro encaixe</h1></div></header><div class="junta-area"><div class="junta" data-junta="aberta">
  <section class="bloco metade metade--pede"><span class="lado">Eu peço</span><h2>${souCliente() ? 'Ainda não pedi nada' : 'Nenhum pedido por aqui'}</h2><p>${souCliente() ? 'Descrevo o serviço e proponho um valor. Publicar não cobra.' : 'Os pedidos abertos aparecem aqui assim que alguém publica.'}</p>${souCliente() ? '<div class="acoes-metade"><a class="botao botao--acao" href="#/novo">Criar meu primeiro pedido</a></div>' : ''}</section>
  <section class="bloco metade metade--faz"><span class="lado">Quem faz</span><h2>Lugar vago</h2><p>Quem aceitar aparece aqui.</p></section></div></div></div>`;

async function desenharPalco(opcoes = {}) {
  const [secao, id] = rota();
  const pedido = estado.pedido;
  const opcao = { souCliente: souCliente(), demo: estado.config.demo, ...opcoes };
  const secoes = {
    novo: telas.novo,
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
  junta.getBoundingClientRect();
  junta.dataset.junta = JUNTA[agora.state];
}

async function executar(fazer, mensagem) {
  try {
    await fazer();
  } catch (erro) {
    if (!(erro instanceof ApiError)) throw erro;
    avisar(erro.message, true);
    await recarregar();
    return;
  }
  await recarregar();
  if (mensagem) avisar(mensagem);
}

function marcarNavegacao(secao) {
  const atual = { carteira: 'carteira', conta: 'conta', eventos: 'conta' }[secao] ?? 'pedidos';
  for (const link of document.querySelectorAll('.palavras a')) {
    if (link.dataset.secao === atual) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

async function navegar(foco = true) {
  const [secao = 'pedidos', id] = rota();
  if ((secao === 'pedido' || secao === 'recibo') && id) estado.aberto = Number(id) || null;
  app.dataset.vista = secao === '' || secao === 'pedidos' ? 'lista' : 'detalhe';
  marcarNavegacao(secao);
  desenharEu();
  await atualizarLista();
  if (
    !estado.aberto &&
    !['novo', 'carteira', 'conta', 'eventos'].includes(secao) &&
    matchMedia('(min-width: 768px)').matches
  )
    estado.aberto = estado.pedidos[0]?.id ?? null;
  estado.pedido = null;
  if (estado.aberto && !['novo', 'carteira', 'conta', 'eventos'].includes(secao))
    await lerPedido(estado.aberto);
  desenharLista();
  await desenharPalco();
  document.querySelector('.lista [aria-current]')?.scrollIntoView({ block: 'nearest' });
  palco.scrollTop = 0;
  scrollTo(0, 0);
  if (foco && app.dataset.vista === 'detalhe')
    palco.querySelector('h1')?.focus({ preventScroll: true });
}

const acoes = criarAcoes({
  executar,
  ir,
  rota,
  atualizarLista,
  recarregarTela: async () => {
    busca.value = '';
    estado.termo = '';
    await desenharPalco();
  },
});

document.addEventListener('click', (evento) => {
  const chip = evento.target.closest('[data-filtro]');
  if (chip) {
    estado.filtro = chip.dataset.filtro;
    atualizarLista();
    return;
  }
  const alvo = evento.target.closest('[data-acao]');
  if (!alvo) return;
  const menu = alvo.closest('details');
  if (menu) menu.open = false;
  acoes[alvo.dataset.acao]();
});

document.addEventListener('change', (evento) => {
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
    'Sem conexão. O que está na tela pode estar desatualizado; tento de novo quando a rede voltar.',
    true,
  ),
);
addEventListener('online', () => avisar('Conexão de volta.'));
addEventListener('hashchange', () => navegar());
fecharFlutuantes();

async function iniciar() {
  palco.innerHTML =
    '<div class="palco-in estreito" aria-busy="true"><div class="bloco esqueleto"><i></i><i></i><i></i></div></div>';
  const { user, config } = await get('/auth/me');
  Object.assign(estado, { eu: user, config });
  await navegar(false);
}
iniciar();
