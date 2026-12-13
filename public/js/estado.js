// Estado da tela: quem sou eu, a lista, o pedido aberto e os filtros.
export const estado = {
  eu: null,
  config: { provider: 'asaas', testEnv: false, demo: false, supportEmail: null },
  pedidos: [],
  filtro: 'todos',
  filtroCarteira: null,
  termo: '',
  aberto: null,
  pedido: null,
  ultimoEvento: null,
};

/** Onde as cobranças acontecem, para o menu da conta e para a gaveta de detalhes. */
export const nomeDoAmbiente = () =>
  estado.config.provider === 'stub'
    ? 'ambiente de testes'
    : estado.config.testEnv
      ? 'Asaas (ambiente de testes)'
      : 'Asaas';

export const souCliente = () => estado.eu.role === 'cliente';

/** Link de e-mail para o suporte; null quando SUPPORT_EMAIL não está configurado. */
export const linkDoSuporte = (pedidoId) => {
  const { supportEmail } = estado.config;
  if (!supportEmail) return null;
  const destino = encodeURIComponent(supportEmail).replaceAll('%40', '@');
  return `mailto:${destino}?subject=${encodeURIComponent(`Pedido ${pedidoId}`)}`;
};
