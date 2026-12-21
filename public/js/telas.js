// Telas secundárias: novo pedido, carteira, conta e eventos de pagamento.
import { get } from './api.js';
import { dataHora } from './format.js';
import { estado, souCliente } from './estado.js';
import { dinheiro, info, seguro } from './ui.js';

export const cabeca = (titulo, apoio = '', voltar = '#/pedidos', opcoes = '') =>
  `<header class="cabeca"><a class="botao botao--voltar voltar" href="${voltar}">Voltar</a><div><h1 tabindex="-1">${titulo}</h1>${apoio ? `<p>${apoio}</p>` : ''}</div>${opcoes}</header>`;
const campo = (rotulo, atributos, ajuda = '') =>
  `<label class="campo"><span>${rotulo}</span><input ${atributos}>${ajuda ? `<small>${ajuda}</small>` : ''}</label>`;

export function formularioNovo() {
  return `<form class="novo-form" data-form="novo">
    ${campo('Serviço necessário', 'name="title" data-regra="texto" maxlength="90" autocomplete="off"')}
    <label class="campo"><span>Detalhes</span><textarea name="detail" data-regra="texto" maxlength="300"></textarea></label>
    ${campo('Bairro', 'name="neighborhood" data-regra="texto" maxlength="60" autocomplete="address-level3"')}
    ${campo('Endereço do serviço', 'name="address" data-regra="texto" data-minimo="5" maxlength="120" autocomplete="street-address"', 'Só aparece para quem aceitar e pagar.')}
    <div class="campo" data-datahora><span>Dia e hora</span>
      <div class="datahora">
        <input name="scheduledAt" data-regra="futuro" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa hh:mm" aria-label="Dia e hora">
        <button type="button" class="datahora-botao" data-calendario-botao aria-label="Abrir calendário" aria-expanded="false"><span data-icone="calendar" aria-hidden="true"></span></button>
        <div class="calendario" data-calendario role="dialog" aria-label="Calendário" hidden></div>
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
    ${campo('Valor proposto (R$)', 'name="amount" data-regra="valor" inputmode="decimal"', 'De R$ 20,00 a R$ 10.000,00.')}
    <div class="acoes-metade"><button type="submit" class="botao botao--acao botao--cheio">Publicar pedido</button></div>
  </form>`;
}

export function novo() {
  return `<div class="palco-in estreito">${cabeca('Novo pedido', 'Publicar não cobra nada.')}<div class="bloco">${formularioNovo()}</div></div>`;
}

export function formularioRemarcar() {
  return `<form class="remarca-form" data-form="remarcar">
    <div class="campo" data-datahora><span>Nova data e hora</span>
      <div class="datahora">
        <input name="scheduledAt" data-regra="futuro" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa hh:mm" aria-label="Nova data e hora">
        <button type="button" class="datahora-botao" data-calendario-botao aria-label="Abrir calendário" aria-expanded="false"><span data-icone="calendar" aria-hidden="true"></span></button>
        <div class="calendario" data-calendario role="dialog" aria-label="Calendário" hidden></div>
      </div>
    </div>
    <div class="acoes-metade"><button type="submit" class="botao botao--acao botao--cheio">Enviar proposta de nova data</button></div>
  </form>`;
}

const vazioBusca = (termo, dica) =>
  `<li class="vazio"><div></div><div><strong>Nada com “${seguro(termo)}”.</strong><p>${dica}</p><button type="button" class="botao" data-acao="limpar-busca">Limpar busca</button></div></li>`;

export function linhasLancamentos(carteira, termo, filtro = estado.filtroCarteira) {
  const filtrados = filtro
    ? carteira.entries.filter((l) =>
        filtro === 'reservado' ? l.kind === 'reserve' : l.kind !== 'reserve',
      )
    : carteira.entries;
  if (!filtrados.length) {
    if (termo) return vazioBusca(termo, 'A busca olha o número do pedido e a descrição.');
    if (filtro)
      return `<li class="vazio"><div></div><div><strong>Nenhum lançamento ${filtro === 'reservado' ? 'reservado' : 'liberado'}.</strong><p>Altere o filtro para ver os demais lançamentos.</p><button type="button" class="botao" data-acao="limpar-filtro-carteira">Mostrar todos</button></div></li>`;
    return '<li class="vazio"><div></div><div><strong>Nenhum lançamento ainda.</strong><p>Os lançamentos aparecem após o pagamento de um pedido.</p></div></li>';
  }
  return filtrados
    .map(
      (l) =>
        `<li><time>${dataHora(l.at)}</time><div><strong>${seguro(l.title)}</strong><small>${seguro(l.note)}</small></div><b class="estado--${l.kind === 'reserve' ? 'espera' : 'pago'}">${dinheiro(l.amountCents)}</b></li>`,
    )
    .join('');
}

export async function carteira(termo = '') {
  if (souCliente()) {
    return `<div class="palco-in estreito">${cabeca('Carteira')}<div class="bloco"><h2>A carteira é de quem faz</h2><p>Quem pede paga direto na cobrança; não existe saldo guardado na plataforma.</p><div class="acoes-metade"><a class="botao botao--acao" href="#/novo">Publicar um pedido</a></div></div></div>`;
  }
  const { wallet } = await get(`/wallet?q=${encodeURIComponent(termo)}`);
  const filtro = estado.filtroCarteira;
  return `<div class="palco-in estreito">${cabeca('Carteira', 'Registro contábil dos valores recebidos e reservados.')}
    <div class="bloco"><div class="carteira-resumo" role="group" aria-label="Filtrar lançamentos por situação">
      <button type="button" class="badge-filtro badge-filtro--pago" data-acao="filtrar-carteira" data-filtro="liberado" aria-pressed="${filtro === 'liberado'}"><span>Liberado</span><strong class="num">${dinheiro(wallet.releasedCents)}</strong></button>
      <span class="carteira-item"><button type="button" class="badge-filtro badge-filtro--espera" data-acao="filtrar-carteira" data-filtro="reservado" aria-pressed="${filtro === 'reservado'}"><span>Reservado</span><strong class="num">${dinheiro(wallet.reservedCents)}</strong></button>${info('O que é reservado', 'Já pago pelo cliente e ainda não liberado. O Quinvo não guarda dinheiro: o split do Asaas faz o repasse. Guardar saldo de cliente exige autorização regulatória.')}</span></div>
      <label class="busca"><span class="oculto">Buscar lançamentos</span><input type="text" data-busca="carteira" placeholder="Buscar lançamentos" value="${seguro(termo)}"></label>
      <ul class="tabela">${linhasLancamentos(wallet, termo, filtro)}</ul></div></div>`;
}

export function conta() {
  const { eu } = estado;
  const papel = souCliente() ? 'Cliente' : 'Prestador';
  const perfil =
    !souCliente()
      ? `<section aria-label="Perfil público"><h3 class="secao-titulo">Perfil público</h3><p class="suave">Aparece para o cliente no detalhe do pedido, com o nome e a reputação.</p>
        <form data-form="perfil">
          <div class="campo" data-foto><span>Foto</span>
            <input type="hidden" name="photo" value="${seguro(eu.foto ?? '')}">
            <input type="file" accept="image/jpeg,image/png,image/webp" class="oculto" tabindex="-1" aria-hidden="true">
            <div class="foto-campo">
              <span class="foto-previa" data-foto-previa aria-hidden="true">${eu.foto ? '' : '<span>?</span>'}</span>
              <div class="foto-acoes">
                <button type="button" class="botao" data-foto-escolher>${eu.foto ? 'Trocar foto' : 'Escolher foto'}</button>
                <button type="button" class="link" data-foto-remover ${eu.foto ? '' : 'hidden'}>Remover</button>
                <small data-foto-nome>JPG, PNG ou WebP, até 2 MB.</small>
              </div>
            </div>
          </div>
          <label class="campo"><span>Ofício</span><input name="oficio" value="${seguro(eu.oficio ?? '')}" maxlength="60" autocomplete="organization-title" placeholder="Eletricista, pintor, montador…"></label>
          <label class="campo"><span>Apresentação</span><textarea name="bio" maxlength="200" placeholder="Uma linha sobre como trabalha.">${seguro(eu.bio ?? '')}</textarea></label>
          <div class="acoes-metade"><button type="submit" class="botao botao--acao">Salvar perfil</button></div>
        </form></section>`
      : '';
  return `<div class="palco-in estreito">${cabeca('Conta')}<div class="bloco"><span class="estado estado--neutro">${papel}</span>
    <h2>${seguro(eu.name)}</h2><p class="suave">${seguro(eu.email)}</p>
    ${perfil}
    <div class="acoes-metade"><a class="botao botao--acao" href="#/eventos">Eventos de pagamento</a><a class="botao" href="/api/account/export" download>Exportar meus dados</a><button type="button" class="link" data-acao="sair">Sair da conta</button></div></div></div>`;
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
  return `<div class="palco-in estreito">${cabeca('Pedido não encontrado')}<div class="bloco"><h2>Esse pedido não está aqui</h2><p>O endereço pode estar errado, ou o recibo ainda não existe porque o serviço não terminou.</p><div class="acoes-metade"><a class="botao botao--acao" href="#/pedidos">Ver pedidos</a></div></div></div>`;
}
