<a id="readme-top"></a>

<div align="center">

<img src="public/img/favicon.svg" alt="Ícone do Quinvo: aperto de mão em traço branco sobre selo azul-aço" width="96">

# Quinvo

**Marketplace de serviços em que a cobrança Pix só nasce depois que um prestador aceita o pedido, com divisão (split) automática no Asaas.**

Para quem pede um serviço, para quem o faz e para quem precisa ver esse fluxo funcionando de ponta a ponta.

[Início rápido](#início-rápido) · [O que é](#o-que-é) · [O que valida](#o-que-valida) · [Testes](#como-testar) · [Decisões](#decisões) · [Licença](#licença)

[English](README.md) · **Português**

</div>

> [!IMPORTANT]
> O Quinvo cobra pelo **Asaas** (produção por padrão). Toda cobrança real precisa de uma conta Asaas sua, do webhook configurado e de SMTP; veja [Configuração](#configuração) e [Deploy](#deploy). O Quinvo não guarda dinheiro de ninguém; a "carteira" é um registro contábil e não substitui autorização regulatória. A subconta do prestador no Asaas hoje é criada só com nome, e-mail, CPF e celular: a produção do Asaas pode exigir mais dados (endereço, renda) e, nesse caso, recusa o primeiro aceite com uma mensagem clara (veja o Roadmap).

<p align="center"><img src="docs/screenshots/hero-1440.png" alt="Landing do Quinvo: faixa fina azul-aço no topo, eixo do acordo com seis estações em papel frio e fotografia real de ofício" width="760"></p>

## O que é

Um acordo em seis etapas: pedido → aceite → Pix → execução → confirmação → repasse. Publicar um pedido não gera cobrança. Só depois que um prestador aceita nasce o Pix, com vencimento de 30 minutos. Se o prazo passa sem pagamento, a cobrança é removida e o pedido volta a ficar sem custo, sem nada a estornar.

Ciclo completo: cadastro → perfil público com foto → pedido → aceite → cobrança → pagamento → remarcação (com aceite da outra parte) → conclusão e confirmação → repasse → recibo → avaliação → exportação de dados.

- **Pix integral**, **metade agora** (a outra metade só é cobrada quando o cliente confirma o serviço) ou **cartão em 2 a 12 parcelas** (fatura hospedada pelo Asaas).
- **Split** de 90% para o prestador e 10% para a plataforma, enviado ao Asaas junto com a cobrança.
- **Webhook** do Asaas autenticado pelo cabeçalho `asaas-access-token` (comparação em tempo constante) e idempotente; pagamento repetido não duplica nada, pagamento atrasado é registrado e não muda o pedido.
- **Job** (cron do Workers) que expira cobranças vencidas e libera o repasse 48 h após o "feito" sem disputa.
- **Remarcação de dia e hora** após o aceite, com proposta de uma parte e aceite ou recusa da outra.
- **Perfil público do prestador** com foto, ofício e apresentação exibidos no detalhe do pedido.
- **Carteira** do prestador: reservado e liberado, com busca e filtros clicáveis.
- **Recibo** com endereço, avaliação, ID da transação e PDF; **exportação** dos dados da conta em JSON.

## O que não é

- Não é um meio de pagamento nem guarda saldo: o dinheiro passa pelo Asaas.
- Não emite nota fiscal.
- Não resolve disputas: abrir uma disputa apenas retém o repasse; a decisão é humana e fica fora desta versão.
- Não gera QR de Pix sozinho: o QR vem do Asaas.

## Início rápido

Execução local com o provedor simulado e o painel de demonstração (opcional, nunca o padrão):

```bash
npm ci
npm run db:migrate:local
npm run seed:demo      # opcional: imprime as contas de demonstração no terminal
npm run dev:demo
```

Abra http://127.0.0.1:18795. O `dev:demo` define `PAYMENT_PROVIDER=stub`, `ALLOW_TEST_DOUBLES=1` e `DEMO_MODE=1`; o `npm run dev` sobe a configuração real e lê o `.dev.vars`. Com `DEMO_MODE=1`, o painel de um pedido simula o que o Asaas e o relógio fariam (pagamento recebido, prazo vencido, 48 h sem disputa).

## O que valida

Todas as regras rodam no servidor (autoridade) e, quando ajudam quem digita, também no cliente.

| Regra                                                                                        | Onde                                                    | Teste                                                               |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------- |
| CPF com dígitos verificadores; celular com DDD; e-mail normalizado                           | `src/lib/validation.ts`, `src/lib/cpf.ts`               | `test/unit/validation.test.ts`, `test/unit/domain.test.ts`          |
| Senha: 10+ caracteres, com número, até 128                                                   | `src/lib/validation.ts`                                 | `test/unit/validation.test.ts`                                      |
| Pedido: valor de R$ 20,00 a R$ 10.000,00 em centavos inteiros; data futura; limites de texto | `src/lib/validation.ts`                                 | `test/unit/validation.test.ts`, `test/integration/access.test.ts`   |
| Parcelas só de 2 a 12; campos extras recusados                                               | `src/lib/validation.ts`, `src/domain/payment-plan.ts`   | `test/unit/validation.test.ts`, `test/integration/payments.test.ts` |
| Transições do pedido (não cancela depois de pago, só reabre se expirou)                      | `src/domain/order-state.ts`                             | `test/unit/domain.test.ts`                                          |
| Soma das metades e dos repasses fecha com centavo ímpar                                      | `src/domain/payment-plan.ts`                            | `test/unit/domain.test.ts`, `test/integration/payments.test.ts`     |
| Só um prestador aceita o mesmo pedido                                                        | `src/services/orders.ts`                                | `test/integration/orders-flow.test.ts`                              |
| Webhook: token, repetição, evento irrelevante, cobrança desconhecida, pagamento atrasado     | `src/services/webhook.ts`, `src/services/settlement.ts` | `test/integration/payments.test.ts`, `e2e/seguranca.spec.ts`        |
| Autorização por dono (IDOR → 404), papéis, endereço só depois do pagamento                   | `src/services/access.ts`                                | `test/integration/access.test.ts`, `e2e/seguranca.spec.ts`          |
| Origem da requisição (CSRF)                                                                  | `src/auth/middleware.ts`                                | `test/integration/auth.test.ts`, `e2e/seguranca.spec.ts`            |
| Limite de tentativas em login, cadastro, recuperação e geração de cobrança                   | `src/auth/rate-limit.ts`                                | `test/integration/auth.test.ts`                                     |
| Recuperação de senha: uso único, validade de 30 min, mesma resposta para qualquer e-mail     | `src/auth/service.ts`                                   | `test/integration/auth.test.ts`, `e2e/auth.spec.ts`                 |
| Falha do provedor ao gerar o Pix: pedido volta a ficar aberto, nada é cobrado                | `src/services/orders.ts`                                | `test/integration/gateway-failure.test.ts`                          |
| Cliente SMTP (STARTTLS, AUTH, erros do servidor)                                             | `src/mail/smtp.ts`                                      | `test/unit/providers.test.ts`, `e2e/auth.spec.ts`                   |

## Capturas

| Tela                        | Desktop (1440)                                               | Celular (390)                                               |
| --------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| Pedido aguardando pagamento | ![Pagamento no desktop](docs/screenshots/pagamento-1440.png) | ![Pagamento no celular](docs/screenshots/pagamento-390.png) |
| Recibo                      | ![Recibo no desktop](docs/screenshots/recibo-1440.png)       | ![Recibo no celular](docs/screenshots/recibo-390.png)       |

`npm run screenshots` regenera todas, nas quatro larguras, em `capturas/` (fora do git).

## Requisitos

Node.js 22 ou 24 e npm 10+. Testado com Node 24, Wrangler 4 e Chromium do Playwright.

## Configuração

Copie `.dev.vars.example` para `.dev.vars` nas execuções locais; em produção use `wrangler secret put <NOME>` para segredos e o bloco `[vars]` do `wrangler.toml` para valores comuns.

| Variável                                                                | Tipo          | Padrão                           | O que é e onde obter                                                                                                                                                     |
| ----------------------------------------------------------------------- | ------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `APP_URL`                                                               | var           | nenhum (obrigatória)             | URL pública https do app, usada no link de redefinição de senha.                                                                                                         |
| `PAYMENT_PROVIDER`                                                      | var           | `asaas`                          | Deixe `asaas`. `stub` é recusado sem `ALLOW_TEST_DOUBLES=1`.                                                                                                             |
| `ASAAS_API_BASE`                                                        | var           | `https://api.asaas.com/v3`       | API de produção. Use `https://api-sandbox.asaas.com/v3` só de propósito, com chave do sandbox.                                                                           |
| `ASAAS_API_KEY`                                                         | segredo       | nenhum (obrigatória)             | Painel do Asaas, Integrações, chave de API do ambiente correspondente.                                                                                                   |
| `ASAAS_WEBHOOK_TOKEN`                                                   | segredo       | nenhum (obrigatória)             | Você escolhe (`openssl rand -hex 32`) e cola o mesmo valor no "token de autenticação" do webhook no Asaas. Sem ele o webhook responde 503.                               |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD` | segredo / var | porta `587`, `starttls`          | Do seu provedor de e-mail (`SMTP_SECURITY`: `starttls`, ou `tls` na 465). Sem `SMTP_HOST` e `MAIL_FROM` a recuperação de senha responde 503 em vez de fingir que enviou. |
| `MAIL_FROM`                                                             | var           | nenhum (obrigatória para e-mail) | Remetente, por exemplo `Quinvo <nao-responda@seu-dominio>`.                                                                                                              |
| `SUPPORT_EMAIL`                                                         | var           | nenhum (opcional)                | E-mail de atendimento nos pedidos e recibos. Vazio, o link de suporte não aparece.                                                                                       |
| `DEMO_MODE`, `ALLOW_TEST_DOUBLES`, `RATE_LIMIT_MULTIPLIER`              | var           | vazias                           | Só testes e demonstração local. Nunca em produção.                                                                                                                       |

## Deploy

```bash
npm ci
npx wrangler login
npx wrangler d1 create quinvo-db      # cole o database_id impresso no wrangler.toml
npx wrangler d1 migrations apply quinvo-db --remote
npx wrangler secret put ASAAS_API_KEY
npx wrangler secret put ASAAS_WEBHOOK_TOKEN
npx wrangler secret put SMTP_HOST
npx wrangler secret put SMTP_USER
npx wrangler secret put SMTP_PASSWORD
# inclua APP_URL e MAIL_FROM em [vars] no wrangler.toml e então:
npx wrangler deploy
```

Depois, no Asaas, cadastre um webhook em `https://<seu APP_URL>/api/webhooks/asaas` com os eventos `PAYMENT_CONFIRMED` e `PAYMENT_RECEIVED` e o mesmo token de `ASAAS_WEBHOOK_TOKEN`. O gatilho de cron (a cada minuto) expira cobranças vencidas e libera repasses. O `database_id` é um identificador, não um segredo, e pode ir para o git.

## Como testar

O mesmo comando do CI:

```bash
npm run check && npm run format:check && npm test && npm run test:e2e
```

- `npm test`: Vitest, unidade e integração com D1 em memória (Miniflare).
- `npm run test:e2e`: Playwright, fluxos completos nas larguras 390, 768, 1366 e 1440, com SMTP e provedor simulados (injetados por variável só no teste). Sem segredo e sem rede externa.
- `npm run screenshots`: grava `capturas/<tela>-<largura>.png`.

## Decisões

| Pasta          | O que tem                                                | Por que assim                                                        |
| -------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| `src/domain`   | Máquina de estados e plano de pagamento (funções puras)  | Regra de dinheiro testável sem banco                                 |
| `src/services` | Casos de uso (aceitar, pagar, expirar, liberar…)         | Rota só valida e responde; a regra mora aqui                         |
| `src/routes`   | Hono, uma rota por assunto                               | Convenção do Hono e do `workers-sdk`                                 |
| `src/payments` | `PaymentProvider`: Asaas (padrão) e simulado (só testes) | O dublê roda os testes e `dev:demo`; em produção só o Asaas          |
| `src/mail`     | Cliente SMTP sobre `cloudflare:sockets`                  | Workers não tem SMTP pronto; o protocolo é testado com conexão falsa |
| `public`       | HTML, CSS e JS puros (módulos ES)                        | Sem build, sem framework, sem CDN                                    |

Mais detalhes, incluindo o que foi medido, em [docs/decisions.md](docs/decisions.md).

## Roadmap

- [x] Ciclo completo com Pix integral, metade e cartão
- [x] Webhook idempotente, expiração e liberação por job
- [ ] Testar contra a conta real do Asaas (hoje o cliente é coberto por testes com Asaas simulado)
- [ ] Criação de subconta com os dados completos exigidos pelo Asaas (hoje só nome, e-mail, CPF e celular)
- [ ] Estorno automático de pagamento atrasado (hoje fica registrado para estorno manual)
- [ ] Painel de suporte para decidir disputas

## Contribuir

Veja [CONTRIBUTING.md](CONTRIBUTING.md). Vulnerabilidades: [SECURITY.md](SECURITY.md).

## Ecossistema

O Quinvo funciona de forma autônoma, sem depender de outros serviços além do Asaas e de um servidor SMTP. Em fluxos reais de operação, conecta-se naturalmente a:

- **Cobrança Pix e carteira contábil**: pedidos pagos e lançamentos da carteira podem alimentar sistemas de cobrança/conciliação.
- **CRM (Ostiva)**: leads qualificados que passam a abrir pedidos como clientes no Quinvo.
- **Webhooks assinados e idempotentes (Nuncia)**: recebimento, auditoria e reenvio seguro de eventos de pagamento.

## Crédito da fotografia

A fotografia exibida na landing ("Electrician at the Eletrotecnica Bene workshop, Sao Paulo") é de autoria de **Wilfredo Rodríguez (Wilfredor)**, publicada no [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Electrician_at_the_Eletrotecnica_Bene_workshop,_Sao_Paulo.jpg) sob licença **[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)**, recortada e tratada em dessaturação (detalhes em [public/img/FONTE-FOTO.md](public/img/FONTE-FOTO.md)).

## Licença

[MIT](LICENSE).

<p align="center">Feito por Edson Cantuaria · <a href="https://edsondev.com.br">edsondev.com.br</a> · <a href="#readme-top">voltar ao topo</a></p>
