import { expect, test } from '@playwright/test';
import { emailUnico, SENHA } from './helpers';

const CAIXA = 'http://127.0.0.1:28797/inbox';

test('cadastro: valida cada campo, cria a conta e abre o app', async ({ page }) => {
  await page.goto('/cadastro.html');
  await page.getByRole('button', { name: 'Criar minha conta' }).click();
  await expect(page.getByText('Preencha com pelo menos 3 letras.').first()).toBeVisible();
  await expect(page.getByText('Digite um e-mail como nome@dominio.com.')).toBeVisible();
  await expect(page.getByText('Use 10 caracteres ou mais, com um número.')).toBeVisible();
  await expect(page.getByText('Esse CPF não é válido.')).toBeVisible();
  await expect(page.getByText('Digite o celular com DDD, como (21) 98888-7777.')).toBeVisible();

  const email = emailUnico('novo');
  await page.locator('[name=name]').fill('Pessoa de Teste');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(SENHA);
  await page.locator('[name=cpf]').fill('529.982.247-24');
  await page.locator('[name=phone]').fill('(21) 98888-7777');
  await page.getByRole('button', { name: 'Criar minha conta' }).click();
  await expect(page.getByText('Esse CPF não é válido.')).toBeVisible();
  await page.locator('[name=cpf]').fill('529.982.247-25');
  await page.getByRole('button', { name: 'Criar minha conta' }).click();
  await expect(page.getByText('Escolha uma das duas metades.')).toBeVisible();
  await page.getByLabel(/Eu peço/).check();
  await page.getByRole('button', { name: 'Criar minha conta' }).click();
  await page.waitForURL(/app/);
  await expect(page.getByText('Pessoa de Teste')).toBeVisible();
  await expect(page.getByText('Nenhum pedido ainda.')).toBeVisible();
});

test('entrar: erro de senha não revela se o e-mail existe e sair encerra a sessão', async ({
  page,
}) => {
  await page.goto('/entrar.html');
  await page.getByLabel('E-mail').fill('marina@exemplo.com');
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha não conferem.');
  await page.getByLabel('Senha', { exact: true }).fill('Demo-Tandem-2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/app/);
  await page.getByRole('link', { name: 'Conta' }).first().click();
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sair' }).click();
  await page.waitForURL(/entrar/);
  await page.goto('/app.html');
  await page.waitForURL(/entrar/);
});

test('recuperar senha: o link chega por e-mail, vale uma vez e troca a senha de verdade', async ({
  page,
  request,
}) => {
  const email = emailUnico('recupera');
  const registro = await request.post('/api/auth/register', {
    data: {
      name: 'Pessoa Recupera',
      email,
      password: SENHA,
      role: 'cliente',
      cpf: '52998224725',
      phone: '21988887777',
    },
  });
  expect(registro.status()).toBe(201);
  await request.delete(CAIXA).catch(() => undefined);

  await page.goto('/senha.html');
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByRole('heading', { name: 'Confira o e-mail' })).toBeVisible();

  await expect
    .poll(
      async () =>
        (await (await request.get(CAIXA)).json()).filter((m: { to: string }) =>
          m.to.includes(email),
        ).length,
    )
    .toBe(1);
  const mensagem = (await (await request.get(CAIXA)).json()).find((m: { to: string }) =>
    m.to.includes(email),
  );
  const link = /https?:\/\/\S+redefinir\.html\?token=\S+/.exec(mensagem.text)?.[0] ?? '';
  expect(link).not.toBe('');
  const caminho = new URL(link);

  await page.goto(`/redefinir.html${caminho.search}`);
  await page.getByLabel('Nova senha').fill('curta');
  await page.getByLabel('Repetir a senha').fill('curta');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.getByText('Use 10 caracteres ou mais, com um número.')).toBeVisible();
  await page.getByLabel('Nova senha').fill('Outra-Senha-2027');
  await page.getByLabel('Repetir a senha').fill('Outra-Senha-2026');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.getByText('As duas senhas precisam ser iguais.')).toBeVisible();
  await page.getByLabel('Repetir a senha').fill('Outra-Senha-2027');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.getByRole('heading', { name: 'Pronto' })).toBeVisible();

  await page.goto(`/redefinir.html${caminho.search}`);
  await page.getByLabel('Nova senha').fill('Terceira-Senha-2028');
  await page.getByLabel('Repetir a senha').fill('Terceira-Senha-2028');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.getByRole('alert')).toContainText('venceu ou já foi usado');

  await page.goto('/entrar.html');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill('Outra-Senha-2027');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/app/);
});
