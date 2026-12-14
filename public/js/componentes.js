// Componentes próprios: seleção (listbox), calendário com hora e foto do serviço.
// Nada de select, datetime-local ou botão de arquivo nativos visíveis.
import { avisar, seguro } from './ui.js';

const fecharAoClicarFora = (raiz, fechar) => {
  const fora = (e) => {
    if (!raiz.contains(e.target)) {
      fechar();
      document.removeEventListener('mousedown', fora);
    }
  };
  document.addEventListener('mousedown', fora);
};

/* Chevron de estado com morph de mola (sem bundler: equivalente à mão, sem CDN).
   Fechado/aberto seguem o aria-expanded do botão; reduced-motion troca direto. */
function morphChevron(botao, seta, tamanho, espessura) {
  seta.innerHTML =
    '<svg width="' + tamanho + '" height="' + tamanho + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + espessura + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const caminho = seta.querySelector('path');
  let t = botao.getAttribute('aria-expanded') === 'true' ? 1 : 0;
  let velocidade = 0;
  let quadro = 0;
  const pintar = () => {
    caminho.setAttribute('d', 'm6 ' + (9 + 6 * t) + ' 6 ' + (6 - 12 * t) + ' 6 ' + (12 * t - 6));
  };
  pintar();
  new MutationObserver(() => {
    const alvo = botao.getAttribute('aria-expanded') === 'true' ? 1 : 0;
    cancelAnimationFrame(quadro);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      t = alvo;
      velocidade = 0;
      pintar();
      return;
    }
    let anterior = performance.now();
    const passo = (agora) => {
      const dt = Math.min(0.032, (agora - anterior) / 1000);
      anterior = agora;
      velocidade += (320 * (alvo - t) - 26 * velocidade) * dt;
      t += velocidade * dt;
      pintar();
      if (Math.abs(alvo - t) > 0.001 || Math.abs(velocidade) > 0.01) {
        quadro = requestAnimationFrame(passo);
      } else {
        t = alvo;
        velocidade = 0;
        pintar();
      }
    };
    quadro = requestAnimationFrame(passo);
  }).observe(botao, { attributes: true, attributeFilter: ['aria-expanded'] });
}

function ligarSelecao(raiz) {
  const botao = raiz.querySelector('[data-selecao-botao]');
  const lista = raiz.querySelector('[data-selecao-lista], [data-filtro-lista]');
  if (!botao || !lista) return;
  const seta = botao.querySelector('.selecao-seta');
  if (seta) morphChevron(botao, seta, 14, 2.6);
  const opcoes = [...lista.querySelectorAll('[role=option]')];
  let ativa = Math.max(
    0,
    opcoes.findIndex((o) => o.getAttribute('aria-selected') === 'true'),
  );
  const pintar = () => opcoes.forEach((o, i) => o.classList.toggle('ativa', i === ativa));
  const fechar = () => {
    lista.hidden = true;
    botao.setAttribute('aria-expanded', 'false');
  };
  const abrir = () => {
    ativa = Math.max(
      0,
      opcoes.findIndex((o) => o.getAttribute('aria-selected') === 'true'),
    );
    pintar();
    lista.hidden = false;
    botao.setAttribute('aria-expanded', 'true');
    fecharAoClicarFora(raiz, fechar);
  };
  const escolher = (opcao) => {
    opcoes.forEach((o) => o.setAttribute('aria-selected', String(o === opcao)));
    botao.querySelector('[data-selecao-rotulo]').textContent = opcao.textContent.trim();
    botao.value = opcao.dataset.valor;
    fechar();
    botao.focus();
    botao.dispatchEvent(new Event('change', { bubbles: true }));
  };
  botao.addEventListener('click', () => (lista.hidden ? abrir() : fechar()));
  botao.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (lista.hidden) abrir();
      else {
        ativa = Math.min(opcoes.length - 1, Math.max(0, ativa + (e.key === 'ArrowDown' ? 1 : -1)));
        pintar();
        opcoes[ativa].scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'Escape') fechar();
    else if ((e.key === 'Enter' || e.key === ' ') && !lista.hidden) {
      e.preventDefault();
      escolher(opcoes[ativa]);
    } else if (e.key === 'Home' && !lista.hidden) {
      ativa = 0;
      pintar();
    } else if (e.key === 'End' && !lista.hidden) {
      ativa = opcoes.length - 1;
      pintar();
    }
  });
  opcoes.forEach((opcao, i) => {
    opcao.addEventListener('mouseenter', () => {
      ativa = i;
      pintar();
    });
    opcao.addEventListener('mousedown', (e) => {
      e.preventDefault();
      escolher(opcao);
    });
  });
}

const dois = (n) => String(n).padStart(2, '0');
export const paraIsoLocal = (texto) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/.exec(texto.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}` : '';
};

function ligarDataHora(raiz) {
  const entrada = raiz.querySelector('input[name=scheduledAt]');
  const botao = raiz.querySelector('[data-calendario-botao]');
  const caixa = raiz.querySelector('[data-calendario]');
  if (!entrada || !botao || !caixa) return;
  let mes = new Date();
  mes.setDate(1);

  const mascarar = () => {
    const d = entrada.value.replace(/\D/g, '').slice(0, 12);
    entrada.value =
      d.length > 8
        ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4, 8)} ${d.slice(8, 10)}${d.length > 10 ? `:${d.slice(10)}` : ''}`
        : d.length > 4
          ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
          : d.length > 2
            ? `${d.slice(0, 2)}/${d.slice(2)}`
            : d;
  };
  entrada.addEventListener('input', mascarar);

  const desenhar = () => {
    const nomeMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
      mes,
    );
    const primeiro = new Date(mes.getFullYear(), mes.getMonth(), 1);
    const inicio = new Date(primeiro);
    inicio.setDate(1 - ((primeiro.getDay() + 6) % 7));
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const escolhido = paraIsoLocal(entrada.value).slice(0, 10);
    const dias = Array.from({ length: 42 }, (_, i) => {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      const iso = `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
      const bloqueado = d < hoje;
      return `<button type="button" data-dia="${iso}" ${bloqueado ? 'disabled' : ''}
        aria-pressed="${iso === escolhido}" aria-label="${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' }).format(d)}"
        class="${d.getMonth() !== mes.getMonth() ? 'fora' : ''} ${iso === escolhido ? 'escolhido' : ''}">${d.getDate()}</button>`;
    }).join('');
    caixa.innerHTML = `<div class="calendario-topo">
        <button type="button" data-mes="-1" aria-label="Mês anterior">‹</button>
        <strong>${nomeMes}</strong>
        <button type="button" data-mes="1" aria-label="Mês seguinte">›</button></div>
      <div class="calendario-semana" aria-hidden="true">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="calendario-grade">${dias}</div>
      <label class="calendario-hora"><span>Hora</span>
        <input data-hora inputmode="numeric" placeholder="10:00" value="${seguro(entrada.value.slice(11) || '10:00')}"></label>
      <button type="button" class="botao botao--acao calendario-ok" data-calendario-ok>Usar este dia e hora</button>`;
    caixa.querySelectorAll('[data-mes]').forEach((b) =>
      b.addEventListener('click', () => {
        mes = new Date(mes.getFullYear(), mes.getMonth() + Number(b.dataset.mes), 1);
        desenhar();
      }),
    );
    caixa.querySelectorAll('[data-dia]').forEach((b) =>
      b.addEventListener('click', () => {
        const [a, m, d] = b.dataset.dia.split('-');
        const hora = caixa.querySelector('[data-hora]').value || '10:00';
        entrada.value = `${d}/${m}/${a} ${hora}`;
        desenhar();
      }),
    );
    const hora = caixa.querySelector('[data-hora]');
    hora.addEventListener('input', () => {
      const d = hora.value.replace(/\D/g, '').slice(0, 4);
      hora.value = d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
      if (entrada.value.length >= 10) entrada.value = `${entrada.value.slice(0, 10)} ${hora.value}`;
    });
    caixa.querySelector('[data-calendario-ok]').addEventListener('click', () => {
      caixa.hidden = true;
      botao.setAttribute('aria-expanded', 'false');
      entrada.focus();
      entrada.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  botao.addEventListener('click', () => {
    if (caixa.hidden) {
      const iso = paraIsoLocal(entrada.value);
      const base = iso ? new Date(`${iso}:00`) : new Date();
      mes = new Date(base.getFullYear(), base.getMonth(), 1);
      desenhar();
      caixa.hidden = false;
      botao.setAttribute('aria-expanded', 'true');
      fecharAoClicarFora(raiz, () => {
        caixa.hidden = true;
        botao.setAttribute('aria-expanded', 'false');
      });
    } else {
      caixa.hidden = true;
      botao.setAttribute('aria-expanded', 'false');
    }
  });
  entrada.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') caixa.hidden = true;
  });
}

const LIMITE_FOTO = 2 * 1024 * 1024;
async function lerFoto(arquivo) {
  if (arquivo.size > LIMITE_FOTO) throw new Error('A foto passa de 2 MB. Escolha uma menor.');
  const bytes = new Uint8Array(await arquivo.slice(0, 12).arrayBuffer());
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const webp =
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  if (!png && !jpg && !webp) throw new Error('Use uma foto JPG, PNG ou WebP.');
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não foi possível ler a foto.'));
    leitor.readAsDataURL(arquivo);
  });
}

function ligarFoto(raiz) {
  const oculto = raiz.querySelector('input[name=photo]');
  const arquivo = raiz.querySelector('input[type=file]');
  const previa = raiz.querySelector('[data-foto-previa]');
  const escolher = raiz.querySelector('[data-foto-escolher]');
  const remover = raiz.querySelector('[data-foto-remover]');
  const nome = raiz.querySelector('[data-foto-nome]');
  if (!oculto || !arquivo || !escolher) return;
  escolher.addEventListener('click', () => arquivo.click());
  arquivo.addEventListener('change', async () => {
    const f = arquivo.files?.[0];
    arquivo.value = '';
    if (!f) return;
    try {
      oculto.value = await lerFoto(f);
      previa.innerHTML = `<img src="${oculto.value}" alt="">`;
      nome.textContent = f.name;
      escolher.textContent = 'Trocar foto';
      remover.hidden = false;
    } catch (erro) {
      avisar(erro.message, true);
    }
  });
  remover?.addEventListener('click', () => {
    oculto.value = '';
    previa.innerHTML = '<span aria-hidden="true">?</span>';
    nome.textContent = 'JPG, PNG ou WebP, até 2 MB.';
    escolher.textContent = 'Escolher foto';
    remover.hidden = true;
  });
}

export function ligarComponentes(raiz) {
  raiz.querySelectorAll('[data-selecao]').forEach(ligarSelecao);
  raiz.querySelectorAll('[data-datahora]').forEach(ligarDataHora);
  raiz.querySelectorAll('[data-foto]').forEach(ligarFoto);
}
