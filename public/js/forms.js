// Validação de formulários no cliente (conveniência). A autoridade é o servidor, que repete tudo.
import { ApiError } from './api.js';
import { avisar } from './ui.js';

const digitos = (v) => v.replace(/\D/g, '');

function cpfValido(valor) {
  const d = digitos(valor).split('').map(Number);
  if (d.length !== 11 || new Set(d).size === 1) return false;
  const digito = (base, peso) => ((base.reduce((s, n, i) => s + n * (peso - i), 0) * 10) % 11) % 10;
  return digito(d.slice(0, 9), 10) === d[9] && digito(d.slice(0, 10), 11) === d[10];
}

export const valorEmCentavos = (texto) =>
  Math.round(Number(texto.replace(/\./g, '').replace(',', '.')) * 100);

const REGRAS = {
  email: (v) => /^\S+@\S+\.\S+$/.test(v.trim()) || 'Digite um e-mail como nome@dominio.com.',
  senha: (v) => (v.length >= 10 && /\d/.test(v)) || 'Use 10 caracteres ou mais, com um número.',
  entrar: (v) => v.length > 0 || 'Digite a senha.',
  texto: (v, campo) =>
    v.trim().length >= Number(campo.dataset.minimo ?? 3) ||
    `Preencha com pelo menos ${campo.dataset.minimo ?? 3} letras.`,
  valor: (v) => {
    const centavos = valorEmCentavos(v);
    if (!/^[\d.]+(,\d{1,2})?$/.test(v.trim())) return 'Digite o valor em reais, como 90,00.';
    return (centavos >= 2000 && centavos <= 1_000_000) || 'O valor vai de R$ 20,00 a R$ 10.000,00.';
  },
  cpf: (v) => cpfValido(v) || 'Esse CPF não é válido.',
  celular: (v) =>
    /^[1-9]{2}9\d{8}$/.test(digitos(v)) || 'Digite o celular com DDD, como (21) 98888-7777.',
  futuro: (v) => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/.exec(v.trim());
    if (!m) return 'Escolha um dia e uma hora, como 20/12/2026 10:00.';
    const quando = new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00-03:00`).getTime();
    return quando > Date.now() || 'Escolha um dia e uma hora que ainda não passaram.';
  },
  igual: (v, campo) =>
    v === campo.form.elements.password.value || 'As duas senhas precisam ser iguais.',
};

export function mostrarErro(campo, mensagem) {
  const rotulo = campo.closest('.campo');
  rotulo.querySelector('.erro')?.remove();
  campo.setAttribute('aria-invalid', String(Boolean(mensagem)));
  if (!mensagem) return;
  const id = `erro-${campo.name}`;
  rotulo.insertAdjacentHTML(
    'beforeend',
    `<span class="erro" id="${id}" role="alert">${mensagem}</span>`,
  );
  campo.setAttribute('aria-describedby', id);
}

function conferir(campo) {
  const resultado = REGRAS[campo.dataset.regra](campo.value, campo);
  mostrarErro(campo, resultado === true ? '' : resultado);
  return resultado === true;
}

/**
 * Valida no envio e chama `aoPassar(dados)` só quando todos os campos passam. Se o servidor recusar,
 * a mensagem aparece no campo certo (`apelidos` liga o nome do campo da API ao do formulário).
 */
export function validar(form, aoPassar, apelidos = {}) {
  const campos = [...form.querySelectorAll('[data-regra]')];
  form.noValidate = true;
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const falhas = campos.filter((campo) => !conferir(campo));
    if (falhas.length) return falhas[0].focus();
    const botao = form.querySelector('[type=submit]');
    botao.setAttribute('aria-busy', 'true');
    botao.disabled = true;
    try {
      await aoPassar(new FormData(form));
    } catch (erro) {
      if (!(erro instanceof ApiError)) throw erro;
      const campo = form.elements[apelidos[erro.campo] ?? erro.campo];
      if (campo?.dataset?.regra) {
        mostrarErro(campo, erro.message);
        campo.focus();
      } else avisar(erro.message, true);
    } finally {
      botao.removeAttribute('aria-busy');
      botao.disabled = false;
    }
  });
  for (const campo of campos)
    campo.addEventListener(
      'input',
      () => campo.getAttribute('aria-invalid') === 'true' && conferir(campo),
    );
}
