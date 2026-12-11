// Chamadas à API. Erros viram ApiError com a mensagem pronta para a pessoa.
export class ApiError extends Error {
  constructor(mensagem, status, campo) {
    super(mensagem);
    this.status = status;
    this.campo = campo;
  }
}

const SEM_SESSAO_EM = ['entrar.html', 'cadastro.html', 'senha.html', 'redefinir.html'];

export async function api(metodo, caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: corpo === undefined ? {} : { 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ApiError('Sem conexão. Confira a internet e tente de novo.', 0);
  }
  const dados = await resposta.json().catch(() => ({}));
  if (resposta.ok) return dados;
  const pagina = location.pathname.split('/').pop();
  if (resposta.status === 401 && !SEM_SESSAO_EM.includes(pagina) && caminho !== '/auth/login') {
    location.assign('entrar.html');
  }
  throw new ApiError(
    dados.error?.message ?? 'Algo deu errado. Tente de novo.',
    resposta.status,
    dados.error?.field,
  );
}

export const get = (caminho) => api('GET', caminho);
export const post = (caminho, corpo = {}) => api('POST', caminho, corpo);
