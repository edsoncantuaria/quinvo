<a id="readme-top"></a>

<div align="center">

<img src="public/img/favicon.svg" alt="Logo do Tandem: duas metades que se encaixam" width="120">

# Tandem

**Marketplace de serviços em que a cobrança Pix só nasce depois que um prestador aceita o pedido, com divisão (split) automática no Asaas.**

Para quem pede um serviço, para quem o faz e para quem precisa ver esse fluxo funcionando de ponta a ponta.

[Início rápido](#início-rápido) · [O que é](#o-que-é) · [O que valida](#o-que-valida) · [Testes](#como-testar) · [Decisões](#decisões) · [Licença](#licença)

[English](README.md) · **Português**

</div>

> [!IMPORTANT]
> É uma demonstração. Por padrão o provedor de pagamento é **simulado** (nenhum dinheiro, nenhum cartão, QR e copia-e-cola não são pagáveis). A integração com o Asaas está escrita e coberta por testes com dublê, mas **não foi testada contra o sandbox real** nesta versão. O Tandem não guarda dinheiro de ninguém; a "carteira" é um registro contábil e não substitui autorização regulatória.

<p align="center"><img src="docs/screenshots/hero-1440.png" alt="Tandem no desktop: lista de pedidos à esquerda e, à direita, um pedido aguardando pagamento com as duas metades encaixadas e o Pix aberto" width="760"></p>

## O que é

Duas metades: quem pede e quem faz. Separadas, não existe cobrança. Quando um prestador aceita, as metades se encaixam e só então o Pix é gerado, com vencimento de 30 minutos. Se o prazo passa sem pagamento, a cobrança é removida e as metades se soltam, sem nada a estornar.

Ciclo completo: cadastro → pedido → aceite → cobrança → pagamento → confirmação → repasse → recibo → avaliação.

- **Pix integral**, **metade agora** (a outra metade só é cobrada quando o cliente confirma o serviço) ou **cartão em 2 a 12 parcelas** (fatura hospedada pelo Asaas).
- **Split** de 90% para o prestador e 10% para a plataforma, enviado ao Asaas junto com a cobrança.
- **Webhook** do Asaas com token e idempotência; pagamento repetido não duplica nada, pagamento atrasado é registrado e não muda o pedido.
- **Job** (cron do Workers) que expira cobranças vencidas e libera o repasse 48 h após o "feito" sem disputa.
- **Carteira** do prestador: reservado e liberado, com busca.
- **Recibo** com endereço, avaliação, ID da transação e PDF.

## O que não é

- Não é um meio de pagamento nem guarda saldo: o dinheiro passa pelo Asaas.
- Não emite nota fiscal.
- Não resolve disputas: abrir uma disputa apenas retém o repasse; a decisão é humana e fica fora desta versão.
- Não gera QR de Pix sozinho: no modo simulado o QR é ilustrativo; no modo Asaas vem do provedor.

## Início rápido

```bash
npm ci
npm run db:migrate:local
npm run seed:demo
npm run dev
```

Saída esperada do `seed:demo`:

```
Demonstração criada.
  cliente:   marina@exemplo.com
  prestador: rafael@exemplo.com
  senha:     Demo-Tandem-2026
```

Abra http://127.0.0.1:18795, entre como `marina@exemplo.com` e veja o pedido 1039 (Pix aberto). Em outra janela anônima, entre como `rafael@exemplo.com`. No pedido da Marina, o painel **Modo demonstração** simula o que o Asaas e o relógio fariam (pagamento recebido, prazo vencido, 48 h sem disputa). Essas credenciais existem só no seed local.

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

## Rodar a partir do código

```bash
npm ci
npm run db:migrate:local
npm run seed:demo      # opcional
npm run dev            # Workers local com D1 local, porta 18795
```

Para falar com o Asaas de verdade, troque `PAYMENT_PROVIDER` para `asaas` em `wrangler.toml` e crie `.dev.vars` a partir de `.dev.vars.example` (`ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`). Cadastre o webhook do Asaas apontando para `/api/webhooks/asaas` com o mesmo token. Para o e-mail de recuperação, preencha `SMTP_HOST`, `SMTP_USER` e `SMTP_PASSWORD`.

## Como testar

O mesmo comando do CI:

```bash
npm run check && npm run format:check && npm test && npm run test:e2e
```

- `npm test`: Vitest, unidade e integração com D1 em memória (Miniflare).
- `npm run test:e2e`: Playwright, fluxos completos nas larguras 390, 768, 1366 e 1440, com SMTP e provedor simulados. Sem segredo e sem rede externa.
- `npm run screenshots`: grava `capturas/<tela>-<largura>.png`.

## Decisões

| Pasta          | O que tem                                               | Por que assim                                                        |
| -------------- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| `src/domain`   | Máquina de estados e plano de pagamento (funções puras) | Regra de dinheiro testável sem banco                                 |
| `src/services` | Casos de uso (aceitar, pagar, expirar, liberar…)        | Rota só valida e responde; a regra mora aqui                         |
| `src/routes`   | Hono, uma rota por assunto                              | Convenção do Hono e do `workers-sdk`                                 |
| `src/payments` | `PaymentProvider`: Asaas e simulado                     | Dois de verdade: o dublê roda os testes e a demonstração             |
| `src/mail`     | Cliente SMTP sobre `cloudflare:sockets`                 | Workers não tem SMTP pronto; o protocolo é testado com conexão falsa |
| `public`       | HTML, CSS e JS puros (módulos ES)                       | Sem build, sem framework, sem CDN                                    |

Mais detalhes, incluindo o que foi medido, em [docs/decisions.md](docs/decisions.md).

## Roadmap

- [x] Ciclo completo com Pix integral, metade e cartão
- [x] Webhook idempotente, expiração e liberação por job
- [ ] Testar contra o sandbox real do Asaas
- [ ] Criação de subconta com os dados completos exigidos pelo Asaas (hoje só nome, e-mail, CPF e celular)
- [ ] Estorno automático de pagamento atrasado (hoje fica registrado para estorno manual)
- [ ] Painel de suporte para decidir disputas

## Contribuir

Veja [CONTRIBUTING.md](CONTRIBUTING.md). Vulnerabilidades: [SECURITY.md](SECURITY.md).

## Licença

[MIT](LICENSE).

<p align="center">Feito por Edson Cantuaria · <a href="https://edsondev.com.br">edsondev.com.br</a> · <a href="#readme-top">voltar ao topo</a></p>
