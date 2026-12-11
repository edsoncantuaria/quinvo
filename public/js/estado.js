// Estado da tela: quem sou eu, a lista, o pedido aberto e os filtros.
export const estado = {
  eu: null,
  config: { provider: 'stub', demo: false },
  pedidos: [],
  filtro: 'todos',
  termo: '',
  aberto: null,
  pedido: null,
  ultimoEvento: null,
};

export const souCliente = () => estado.eu.role === 'cliente';
