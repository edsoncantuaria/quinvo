// Ações do pedido: cada uma chama a API e pede a tela de volta, já com a animação da junta.
import { get, post } from './api.js';
import { abrirGaveta, abrirRemarcar } from './gaveta.js';
import { estado, nomeDoAmbiente } from './estado.js';
import { limparBusca, limparFiltro, limparTermo } from './lista.js';
import { linhasDoRecibo } from './recibo.js';
import { baixarPdf } from './pdf.js';
import { avisar, confirmar } from './ui.js';

const SECOES_SEM_PEDIDO = ['novo', 'carteira', 'conta', 'eventos'];

/** `ctx`: executar(fn, mensagem, opcoes) refaz a tela depois da ação; ir(hash) navega; rota() lê a rota atual. */
export function criarAcoes(ctx) {
  const pedido = () => estado.pedido;
  const emPedido = (caminho, mensagem, opcoes) => () =>
    ctx.executar(
      () => post(`/orders/${pedido().id}/${caminho}`),
      mensagem,
      typeof opcoes === 'function' ? opcoes(pedido()) : opcoes,
    );
  const simular = (caminho, mensagem, opcoes) => () =>
    ctx.executar(
      () => post(`/demo/orders/${pedido().id}/${caminho}`),
      mensagem,
      typeof opcoes === 'function' ? opcoes(pedido()) : opcoes,
    );
  const comModal = (modal, fazer) => async () => {
    if (await confirmar(modal)) await fazer();
  };
  const irRecibo = (p) => ({ acao: { texto: 'Abrir recibo', href: `#/recibo/${p.id}` } });

  return {
    aceitar: emPedido('accept', 'Encaixou. O Pix foi gerado para quem pediu.'),
    confirmar: emPedido(
      'confirm',
      'Serviço confirmado. Repasse liberado e recibo disponível.',
      irRecibo,
    ),
    feito: emPedido(
      'mark-done',
      'Marcado como feito. O repasse sai quando o cliente confirmar ou em 48 h sem disputa.',
    ),
    segunda: emPedido('second-payment', 'Pix da segunda metade gerado.'),
    reabrir: emPedido('reopen', 'Pedido publicado de novo, sem cobrança.'),
    remarcar: () => abrirRemarcar({ recarregar: ctx.recarregar }),
    'reschedule-accept': emPedido(
      'reschedule-accept',
      'Nova data aceita. O eixo do acordo mostra o dia marcado.',
    ),
    'reschedule-decline': emPedido('reschedule-decline', 'Data atual mantida.'),
    disputar: comModal(
      {
        titulo: 'Abrir disputa?',
        texto: 'O repasse fica retido até o suporte decidir. O prestador é avisado.',
        acao: 'Abrir disputa',
      },
      emPedido('dispute', 'Disputa aberta. O repasse está retido.'),
    ),
    cancelar: comModal(
      {
        titulo: 'Cancelar este pedido?',
        texto: 'Ele sai da lista dos prestadores e qualquer cobrança aberta é removida.',
        acao: 'Cancelar pedido',
      },
      emPedido('cancel', 'Pedido cancelado.'),
    ),
    recusar: comModal(
      {
        titulo: 'Recusar este pedido?',
        texto: 'O pedido sai da lista. Nada é cobrado e outro prestador ainda pode aceitar.',
        acao: 'Recusar pedido',
      },
      async () => {
        await ctx.executar(
          () => post(`/orders/${pedido().id}/decline`),
          'Pedido recusado. Saiu da lista de pedidos.',
        );
        ctx.ir('#/pedidos');
      },
    ),
    'simular-pagamento': simular('pay', 'Pagamento recebido. Pedido confirmado.'),
    'simular-prazo': simular('expire', 'Prazo vencido. Cobrança removida.'),
    'simular-janela': simular(
      'window',
      '48 h sem disputa. Repasse liberado e recibo disponível.',
      irRecibo,
    ),
    copiar: async () => {
      try {
        await navigator.clipboard.writeText(pedido().current.pixPayload);
        avisar('Código copiado.');
      } catch {
        avisar('O navegador bloqueou a cópia. Selecione o código abaixo do botão.', true);
      }
    },
    gaveta: () =>
      abrirGaveta(SECOES_SEM_PEDIDO.includes(ctx.rota()[0]) ? null : pedido(), nomeDoAmbiente()),
    limpar: () => {
      limparBusca();
      ctx.atualizarLista();
    },
    'limpar-filtro': () => {
      limparFiltro();
      ctx.atualizarLista();
    },
    'limpar-termo': () => {
      limparTermo();
      ctx.atualizarLista();
    },
    'limpar-busca': () => ctx.recarregarTela(''),
    'filtrar-carteira': (alvo) => {
      const escolhido = alvo?.dataset?.filtro ?? null;
      estado.filtroCarteira = estado.filtroCarteira === escolhido ? null : escolhido;
      ctx.atualizarCarteira();
    },
    'limpar-filtro-carteira': () => {
      estado.filtroCarteira = null;
      ctx.atualizarCarteira();
    },
    pdf: () => {
      const p = pedido();
      const prestador = estado.eu.role === 'cliente' ? p.counterpart.name : estado.eu.name;
      baixarPdf(`recibo-quinvo-${p.id}.pdf`, 'Quinvo · Recibo', linhasDoRecibo(p, prestador));
      avisar('PDF do recibo baixado.');
    },
    imprimir: () => print(),
    sair: comModal(
      {
        titulo: 'Sair da conta?',
        texto: 'Será preciso entrar de novo para ver os pedidos.',
        acao: 'Sair',
      },
      async () => {
        await post('/auth/logout');
        location.href = 'entrar.html';
      },
    ),
  };
}

export const carregarPedido = async (id) => (await get(`/orders/${id}`)).order;
