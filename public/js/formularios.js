// Formulários do app: novo pedido, perguntas, respostas e avaliação.
import { post } from './api.js';
import { estado } from './estado.js';
import { valorEmCentavos, validar } from './forms.js';
import { avisar } from './ui.js';
import { paraIsoLocal } from './componentes.js';

/** `recarregar` redesenha a tela; `ir(hash)` navega. Ligados de novo a cada desenho do palco. */
export function ligarFormularios(palco, { recarregar, ir }) {
  const enviar = async (caminho, corpo, mensagem) => {
    await post(caminho, corpo);
    await recarregar();
    avisar(mensagem);
  };

  async function publicar(dados) {
    const { id } = await post('/orders', {
      title: dados.get('title'),
      detail: dados.get('detail'),
      neighborhood: dados.get('neighborhood'),
      address: dados.get('address'),
      // O produto atende o Brasil: o horário digitado é o de Brasília.
      scheduledAt: new Date(`${paraIsoLocal(String(dados.get('scheduledAt')))}:00-03:00`).getTime(),
      photo: String(dados.get('photo') || '') || null,
      amountCents: valorEmCentavos(dados.get('amount')),
    });
    estado.aberto = id;
    ir(`#/pedido/${id}`);
    avisar('Pedido publicado. Nenhuma cobrança foi criada.');
  }

  const novo = palco.querySelector('[data-form=novo]');
  if (novo) validar(novo, publicar, { amountCents: 'amount' });

  const pergunta = palco.querySelector('[data-form=pergunta]');
  if (pergunta) {
    validar(pergunta, (dados) =>
      enviar(
        `/orders/${estado.pedido.id}/questions`,
        { text: dados.get('text') },
        'Pergunta enviada. A resposta aparece aqui.',
      ),
    );
  }

  for (const resposta of palco.querySelectorAll('[data-form=resposta]')) {
    validar(resposta, (dados) =>
      enviar(
        `/questions/${resposta.dataset.pergunta}/answer`,
        { text: dados.get('text') },
        'Resposta enviada.',
      ),
    );
  }

  const avaliar = palco.querySelector('[data-form=avaliar]');
  if (!avaliar) return;
  avaliar.noValidate = true;
  avaliar.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const dados = new FormData(avaliar);
    const estrelas = Number(dados.get('stars'));
    if (!estrelas) return avisar('Escolha de 1 a 5 estrelas.', true);
    enviar(
      `/orders/${estado.pedido.id}/rating`,
      { stars: estrelas, text: dados.get('text') },
      'Avaliação enviada. Obrigado.',
    );
  });
}
