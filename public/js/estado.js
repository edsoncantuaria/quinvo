// Estado da tela: quem sou eu, a lista, o pedido aberto e os filtros.
export const estado = {
  eu: null,
  config: { provider: 'asaas', sandbox: false, demo: false },
  pedidos: [],
  filtro: 'todos',
  termo: '',
  aberto: null,
  pedido: null,
  ultimoEvento: null,
};

/** Onde as cobranças acontecem, para o rodapé da lista e para a gaveta de detalhes. */
export const nomeDoAmbiente = () =>
  estado.config.provider === 'stub'
    ? 'provedor simulado'
    : estado.config.sandbox
      ? 'sandbox do Asaas'
      : 'Asaas';

export const souCliente = () => estado.eu.role === 'cliente';
