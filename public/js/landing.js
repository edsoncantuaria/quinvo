// Landing: o scroll escolhe o passo (vai e volta); as metades se soltam e se fecham.
const palco = document.querySelector('.palco-lp');
const trilho = document.querySelector('.trilho');
const cena = palco.querySelector('.junta');

function aplicar(passo) {
  if (palco.dataset.pronto === String(passo)) return;
  palco.dataset.pronto = passo;
  palco.dataset.passo = passo;
  cena.dataset.junta = passo === 0 ? 'aberta' : 'fechada';
  for (const item of palco.querySelectorAll('[data-quando]'))
    item.hidden = !item.dataset.quando.split(' ').includes(String(passo));
}

function aoRolar() {
  const caixa = trilho.getBoundingClientRect();
  const curso = caixa.height - innerHeight;
  const avanco = Math.min(1, Math.max(0, -caixa.top / curso));
  aplicar(Math.min(3, Math.floor(avanco * 4)));
}

addEventListener('scroll', aoRolar, { passive: true });
addEventListener('resize', aoRolar);
aoRolar();

// Seções seguintes: expiração separa; o convite final junta.
const solta = document.querySelector('.solta');
const fim = document.querySelector('[data-fim]');
const observar = (alvo, dentro, fora) =>
  new IntersectionObserver(
    ([e]) => {
      alvo.dataset.junta = e.isIntersecting ? dentro : fora;
    },
    { threshold: 0.6 },
  ).observe(alvo);
observar(solta, 'rompida', 'fechada');
observar(fim, 'fechada', 'aberta');

const VALORES = {
  inteiro: ['R$ 180,00', 'Depois', 'nada'],
  metade: ['R$ 90,00', 'Na conclusão', 'R$ 90,00'],
  cartao: ['12x R$ 15,00', 'Total no cartão', 'R$ 180,00'],
};
const fatias = document.querySelector('.fatias');
document.querySelector('.modos').addEventListener('change', (e) => {
  const [agora, rotulo, depois] = VALORES[e.target.value];
  fatias.dataset.modo = e.target.value;
  fatias.querySelector('[data-agora]').textContent = agora;
  fatias.querySelector('[data-rotulo]').textContent = rotulo;
  fatias.querySelector('[data-depois]').textContent = depois;
});
