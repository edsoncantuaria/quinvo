// Landing: o eixo do acordo avança por clique (não por rolagem) e a prova da regra
// acompanha o exemplo; reduced-motion mostra cada estado direto, sem animação.
import { hidratarIcones } from './icones.js';

hidratarIcones();
const eixo = document.querySelector('.eixo');
const fio = eixo?.querySelector('[data-eixo-fio]');
const pontos = [...(eixo?.querySelectorAll('.eixo-ponto') ?? [])];
const avancar = document.querySelector('[data-eixo-avancar]');
const reiniciarEixo = document.querySelector('[data-eixo-reiniciar]');
const acordoStatus = document.querySelector('[data-acordo-status]');
const acordoFrase = document.querySelector('[data-acordo-frase]');
const acordoRetido = document.querySelector('[data-acordo-retido]');
const acordoLiberado = document.querySelector('[data-acordo-liberado]');
// O painel do hero acompanha a etapa com os mesmos estados da tela do pedido.
const ACORDO = [
  ['Aguardando prestador', 'espera', 'Sem cobrança até alguém aceitar.', 'R$ 0,00', 'R$ 0,00'],
  [
    'Aceito · Pix com 30 min de prazo',
    'espera',
    'A cobrança nasceu agora, com prazo para pagar.',
    'R$ 0,00',
    'R$ 0,00',
  ],
  ['Pix pago', 'pago', 'R$ 180,00 reservados até a confirmação.', 'R$ 180,00', 'R$ 0,00'],
  [
    'Serviço em execução',
    'neutro',
    'O valor segue reservado durante o serviço.',
    'R$ 180,00',
    'R$ 0,00',
  ],
  [
    'Serviço confirmado',
    'pago',
    'Confirmação registrada; repasse a caminho.',
    'R$ 180,00',
    'R$ 0,00',
  ],
  [
    'Repasse dividido 90/10',
    'pago',
    'R$ 162,00 para quem fez e R$ 18,00 de taxa, antes da tarifa do Asaas.',
    'R$ 0,00',
    'R$ 162,00',
  ],
];
const FIM_EIXO = pontos.length - 1;
let etapa = 0;

function pintarEixo() {
  eixo.dataset.etapa = String(etapa);
  fio.style.width = `${(etapa / FIM_EIXO) * 100}%`;
  pontos.forEach((ponto, i) => {
    ponto.classList.toggle('feito', i <= etapa);
    ponto.classList.toggle('atual', i === etapa);
  });
  avancar.hidden = etapa === FIM_EIXO;
  reiniciarEixo.hidden = etapa !== FIM_EIXO;
  const [status, tom, frase, retido, liberado] = ACORDO[etapa];
  acordoStatus.textContent = status;
  acordoStatus.className = `estado estado--${tom}`;
  acordoFrase.textContent = frase;
  acordoRetido.textContent = retido;
  acordoLiberado.textContent = liberado;
}
avancar?.addEventListener('click', () => {
  etapa = Math.min(FIM_EIXO, etapa + 1);
  pintarEixo();
});
reiniciarEixo?.addEventListener('click', () => {
  etapa = 0;
  pintarEixo();
});
pintarEixo();

// Prova da regra real: um pedido de exemplo passa pelos mesmos estados do produto.
const prova = document.querySelector('[data-prova-passo]');
const saida = document.querySelector('[data-prova-saida]');
const linha = document.querySelector('[data-prova-linha]');
const expira = document.querySelector('[data-prova-expira]');
const b = (nome) => prova.querySelector(`[data-prova="${nome}"]`);
const modos = [...prova.querySelectorAll('input[name="prova-modo"]')];
const passoAtual = () => Number(prova.dataset.provaPasso);
const rotuloModo = () => {
  const modo = modos.find((m) => m.checked)?.value ?? 'inteiro';
  return {
    inteiro: 'Pagar R$ 180,00 com Pix',
    metade: 'Pagar R$ 90,00 (metade)',
    cartao: 'Pagar no cartão, 12x',
  }[modo];
};
const saidaDe = (passo) => {
  if (passo === 0) return 'Publicado. Nenhuma cobrança existe neste passo.';
  const modo = modos.find((m) => m.checked)?.value ?? 'inteiro';
  if (passo === 1)
    return `Pix gerado com 30 minutos de prazo (exemplo). Forma escolhida: ${rotuloModo().toLowerCase()}.`;
  if (passo === 2)
    return modo === 'metade'
      ? 'Primeira metade paga (R$ 90,00) e reservada. O restante entra na confirmação do serviço.'
      : modo === 'cartao'
        ? 'Pagamento no cartão registrado pelo Asaas (exemplo), reservado até a confirmação.'
        : 'R$ 180,00 pagos e reservados até a confirmação do serviço.';
  return 'Acordo cumprido: R$ 162,00 para quem fez e R$ 18,00 de taxa (10%), antes da tarifa do Asaas.';
};
function pintarProva() {
  const passo = passoAtual();
  prova.dataset.provaPasso = String(passo);
  b('aceitar').hidden = passo !== 0;
  b('pagar').hidden = passo !== 1;
  b('pagar').textContent = rotuloModo();
  b('confirmar').hidden = passo !== 2;
  b('expirar').hidden = passo !== 1;
  b('recibo').hidden = passo !== 3;
  b('reiniciar').hidden = passo !== 3 && !prova.dataset.expirado;
  saida.textContent = prova.dataset.expirado
    ? 'O prazo venceu sem pagamento: a cobrança foi removida e o pedido volta para a lista. Nada a estornar.'
    : saidaDe(passo);
  for (const item of linha.querySelectorAll('li')) {
    item.classList.toggle('atual', !prova.dataset.expirado && Number(item.dataset.passo) === passo);
  }
  expira.hidden = !prova.dataset.expirado;
}
b('aceitar')?.addEventListener('click', () => {
  prova.dataset.provaPasso = '1';
  pintarProva();
});
b('pagar')?.addEventListener('click', () => {
  prova.dataset.provaPasso = '2';
  pintarProva();
});
b('confirmar')?.addEventListener('click', () => {
  prova.dataset.provaPasso = '3';
  pintarProva();
});
b('expirar')?.addEventListener('click', () => {
  prova.dataset.expirado = '1';
  pintarProva();
});
b('reiniciar')?.addEventListener('click', () => {
  delete prova.dataset.expirado;
  prova.dataset.provaPasso = '0';
  pintarProva();
});
modos.forEach((modo) => modo.addEventListener('change', pintarProva));
pintarProva();

// Formas de pagamento: as fatias agora/depois mudam com o segmentado.
const VALORES = {
  inteiro: ['R$ 180,00', 'Depois', 'nada'],
  metade: ['R$ 90,00', 'Na conclusão', 'R$ 90,00'],
  cartao: ['12x R$ 15,00', 'Total no cartão', 'R$ 180,00'],
};
const fatias = document.querySelector('.fatias');
document.querySelector('.modos')?.addEventListener('change', (e) => {
  const [agora, rotulo, depois] = VALORES[e.target.value];
  fatias.dataset.modo = e.target.value;
  fatias.querySelector('[data-agora]').textContent = agora;
  fatias.querySelector('[data-rotulo]').textContent = rotulo;
  fatias.querySelector('[data-depois]').textContent = depois;
});

// FAQ próprio: botão + painel, um aberto por vez.
for (const item of document.querySelectorAll('[data-flutuante-faq]')) {
  const gatilho = item.querySelector('.faq-gatilho');
  const corpo = item.querySelector('.faq-corpo');
  gatilho.addEventListener('click', () => {
    const abrir = corpo.hidden;
    for (const outro of document.querySelectorAll('[data-flutuante-faq]')) {
      if (outro !== item) {
        outro.querySelector('.faq-corpo').hidden = true;
        outro.querySelector('.faq-gatilho').setAttribute('aria-expanded', 'false');
      }
    }
    corpo.hidden = !abrir;
    gatilho.setAttribute('aria-expanded', String(abrir));
  });
}

// Recibo de exemplo em modal próprio.
const modal = document.querySelector('[data-recibo-modal]');
b('recibo')?.addEventListener('click', () => modal.showModal());
