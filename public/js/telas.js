// Telas secundárias: novo pedido, carteira, conta e eventos de pagamento.
import { get } from './api.js';
import { dataHora } from './format.js';
import { estado, souCliente } from './estado.js';
import { dinheiro, info, seguro } from './ui.js';

export const cabeca = (titulo, apoio = '', voltar = '#/pedidos', opcoes = '') =>
  `<header class="cabeca"><a class="botao botao--voltar voltar" href="${voltar}">Voltar</a><div><h1 tabindex="-1">${titulo}</h1>${apoio ? `<p>${apoio}</p>` : ''}</div>${opcoes}</header>`;
const campo = (rotulo, atributos, ajuda = '') =>
  `<label class="campo"><span>${rotulo}</span><input ${atributos}>${ajuda ? `<small>${ajuda}</small>` : ''}</label>`;

export function novo() {
  return `<div class="palco-in">${cabeca('Novo pedido', 'Publicar não cobra nada.')}
  <div class="junta-area"><form class="junta" data-junta="aberta" data-form="novo">
    <div class="bloco metade metade--pede"><span class="lado">Eu peço</span>
      ${campo('O que preciso', 'name="title" data-regra="texto" maxlength="90" autocomplete="off"')}
      <label class="campo"><span>Detalhes</span><textarea name="detail" data-regra="texto" maxlength="300"></textarea></label>
      ${campo('Bairro', 'name="neighborhood" data-regra="texto" maxlength="60" autocomplete="address-level3"')}
      ${campo('Endereço do serviço', 'name="address" data-regra="texto" data-minimo="5" maxlength="120" autocomplete="street-address"', 'Só aparece para quem aceitar e pagar.')}
      <div class="campo" data-datahora><span>Dia e hora</span>
        <div class="datahora">
          <input name="scheduledAt" data-regra="futuro" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa hh:mm" aria-label="Dia e hora">
          <button type="button" class="datahora-botao" data-calendario-botao aria-label="Abrir calendário" aria-expanded="false"><span class="data-icone" aria-hidden="true"></span></button>
          <div class="calendario" data-calendario role="dialog" aria-label="Escolher dia e hora" hidden></div>
        </div>
      </div>
      <div class="campo" data-foto><span>Foto do serviço (opcional)</span>
        <input type="hidden" name="photo" value="">
        <input type="file" accept="image/jpeg,image/png,image/webp" class="oculto" tabindex="-1" aria-hidden="true">
        <div class="foto-campo">
          <span class="foto-previa" data-foto-previa aria-hidden="true"><span>?</span></span>
          <div class="foto-acoes">
            <button type="button" class="botao" data-foto-escolher>Escolher foto</button>
            <button type="button" class="link" data-foto-remover hidden>Remover</button>
            <small data-foto-nome>Mostra o que precisa ser feito. JPG, PNG ou WebP, até 2 MB.</small>
          </div>
        </div>
      </div>
      ${campo('Quanto proponho (R$)', 'name="amount" data-regra="valor" inputmode="decimal"', 'De R$ 20,00 a R$ 10.000,00.')}
    </div>
    <div class="bloco metade metade--faz"><span class="lado">Quem faz</span><h2>Esperando por alguém</h2>
      <p>Depois de publicar, o primeiro prestador que aceitar fecha o encaixe. Só então o Pix é gerado.</p>
      <div class="acoes-metade"><button type="submit" class="botao botao--acao">Publicar pedido</button></div></div>
  </form></div></div>`;
}

const vazioBusca = (termo, dica) =>
  `<li class="vazio"><div></div><div><strong>Nada com “${seguro(termo)}”.</strong><p>${dica}</p><button type="button" class="botao" data-acao="limpar-busca">Limpar busca</button></div></li>`;

export function linhasLancamentos(carteira, termo) {
  if (!carteira.entries.length)
    return termo
      ? vazioBusca(termo, 'A busca olha o número do pedido e a descrição.')
      : '<li class="vazio"><div></div><div><strong>Nenhum lançamento ainda.</strong><p>Eles aparecem quando um pedido meu for pago.</p></div></li>';
  return carteira.entries
    .map(
      (l) =>
        `<li><time>${dataHora(l.at)}</time><div><strong>${seguro(l.title)}</strong><small>${seguro(l.note)}</small></div><b class="estado--${l.kind === 'reserve' ? 'espera' : 'pago'}">${dinheiro(l.amountCents)}</b></li>`,
    )
    .join('');
}

export async function carteira(termo = '') {
  if (souCliente()) {
    return `<div class="palco-in estreito">${cabeca('Carteira')}<div class="bloco"><h2>A carteira é de quem faz</h2><p>Quem pede paga direto na cobrança; não existe saldo guardado no meu nome.</p><div class="acoes-metade"><a class="botao botao--acao" href="#/novo">Publicar um pedido</a></div></div></div>`;
  }
  const { wallet } = await get(`/wallet?q=${encodeURIComponent(termo)}`);
  return `<div class="palco-in estreito">${cabeca('Minha carteira', 'Registro contábil do que recebi e do que está reservado.')}
    <div class="bloco"><div class="faixa"><div><span>Liberado</span><div class="valor">${dinheiro(wallet.releasedCents)}</div></div>
      <div><span>Reservado ${info('O que é reservado', 'Já pago pelo cliente e ainda não liberado. O Kordo não guarda dinheiro: o split do Asaas faz o repasse. Guardar saldo de cliente exige autorização regulatória.')}</span><div class="valor">${dinheiro(wallet.reservedCents)}</div></div></div>
      <label class="busca"><span class="oculto">Buscar lançamentos</span><input type="text" data-busca="carteira" placeholder="Buscar lançamentos" value="${seguro(termo)}"></label>
      <ul class="tabela">${linhasLancamentos(wallet, termo)}</ul></div></div>`;
}

export function conta() {
  const { eu } = estado;
  const papel = souCliente() ? 'Eu peço serviços' : 'Eu faço serviços';
  return `<div class="palco-in estreito">${cabeca('Minha conta')}<div class="bloco"><span class="estado estado--neutro">${papel}</span>
    <h2>${seguro(eu.name)}</h2><p class="suave">${seguro(eu.email)}</p>
    <div class="acoes-metade"><a class="botao botao--acao" href="#/eventos">Eventos de pagamento</a><button type="button" class="link" data-acao="sair">Sair da conta</button></div></div></div>`;
}

export function linhasEventos(eventos, termo) {
  if (!eventos.length)
    return termo
      ? vazioBusca(termo, 'A busca olha o título e a nota do evento.')
      : '<li class="vazio"><div></div><div><strong>Nenhum evento ainda.</strong><p>Cobranças e avisos de pagamento aparecem aqui.</p></div></li>';
  return eventos
    .map(
      (e) =>
        `<li><time>${dataHora(e.at)}</time><div><strong>${seguro(e.title)}</strong><small>${seguro(e.note)}</small></div><b>${seguro(e.code)}</b></li>`,
    )
    .join('');
}

export async function eventos(termo = '') {
  const { events } = await get(`/events?q=${encodeURIComponent(termo)}`);
  return `<div class="palco-in estreito">${cabeca('Eventos de pagamento', 'O que o webhook e o job fizeram.', '#/conta')}<div class="bloco">
    <label class="busca"><span class="oculto">Buscar eventos</span><input type="text" data-busca="eventos" placeholder="Buscar eventos" value="${seguro(termo)}"></label>
    <ul class="tabela">${linhasEventos(events, termo)}</ul></div></div>`;
}

export function naoAchado() {
  return `<div class="palco-in estreito">${cabeca('Não encontrei')}<div class="bloco"><h2>Esse pedido não está aqui</h2><p>O endereço pode estar errado, ou o recibo ainda não existe porque o serviço não terminou.</p><div class="acoes-metade"><a class="botao botao--acao" href="#/pedidos">Ver meus pedidos</a></div></div></div>`;
}
