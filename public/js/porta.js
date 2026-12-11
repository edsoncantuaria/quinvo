// Entrar, criar conta e recuperar a senha.
import { post } from './api.js';
import { validar } from './forms.js';

const form = (nome) => document.querySelector(`[data-form="${nome}"]`);

function passo(nome) {
  for (const bloco of document.querySelectorAll('[data-passo]'))
    bloco.hidden = bloco.dataset.passo !== nome;
  document.querySelector(`[data-passo="${nome}"] h1`).focus();
}

if (form('entrar')) {
  validar(form('entrar'), async (dados) => {
    await post('/auth/login', { email: dados.get('email'), password: dados.get('password') });
    location.assign('app.html');
  });
}

if (form('cadastro')) {
  const cadastro = form('cadastro');
  const junta = cadastro.querySelector('.junta');
  const falta = cadastro.querySelector('.porta-falta');
  cadastro.addEventListener('change', (e) => {
    if (e.target.name !== 'role') return;
    junta.dataset.junta = 'fechada';
    falta.hidden = true;
  });
  validar(cadastro, async (dados) => {
    if (!dados.get('role')) {
      falta.hidden = false;
      cadastro.elements.role[0].focus();
      return;
    }
    const corpo = Object.fromEntries(dados);
    await post('/auth/register', corpo);
    location.assign('app.html');
  });
}

if (form('pedir')) {
  validar(form('pedir'), async (dados) => {
    await post('/auth/forgot', { email: dados.get('email') });
    passo('enviado');
  });
}

if (form('nova')) {
  const token = new URLSearchParams(location.search).get('token');
  if (!token) location.replace('senha.html');
  else passo('nova');
  validar(form('nova'), async (dados) => {
    await post('/auth/reset', { token, password: dados.get('password') });
    passo('trocada');
  });
}
