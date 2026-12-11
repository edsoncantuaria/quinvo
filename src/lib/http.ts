/** Erro de regra de negócio ou de entrada, com status HTTP e mensagem pronta para a pessoa. */
export class AppError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 502 | 503,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Esse pedido não está aqui.'): AppError => new AppError(404, what);
export const conflict = (message: string): AppError => new AppError(409, message);
