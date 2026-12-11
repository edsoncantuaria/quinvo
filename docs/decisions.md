# Decisões

## Referências de estrutura e código limpo

Não havia repositório de referência nomeado para esta issue; usei as convenções dos projetos grandes que o stack já tem.

| Referência                                        | O que espelhei                                                                                                                                    | Onde                                           | Divergência                                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `cloudflare/workers-sdk` e `cloudflare/templates` | Worker em `src/index.ts`, `wrangler.toml` com `assets` + `run_worker_first` só para `/api/*`, migrations numeradas em D1, `scheduled()` para cron | `src/index.ts`, `wrangler.toml`, `migrations/` | Migration escrita à mão, sem `drizzle-kit`: o schema é pequeno e o índice parcial de "uma cobrança aberta por pedido" não sai do gerador |
| Hono (guia de aplicações maiores)                 | Uma sub-aplicação por assunto, montada em `index.ts`; middlewares por rota; `onError` central                                                     | `src/routes/*`, `src/index.ts`                 | Ordem de montagem importa e está comentada: rotas que exigem sessão ficam por último                                                     |
| Estrutura do `sineta` (mesmo autor)               | Auth por cookie de sessão com hash no D1, PBKDF2, testes de integração com Miniflare, e2e com Playwright                                          | `src/auth`, `test/helpers/app.ts`, `e2e/`      | Sem Drizzle Kit; cliente SMTP próprio em vez de webhook para o n8n                                                                       |

## Decisões de produto e de engenharia

| Decisão                                                                                                                 | Por quê                                                                                                                                                                                         | Alternativa descartada                                               |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A cobrança é o árbitro das corridas (webhook × expiração × cancelamento): só quem a tira de `pending` segue             | D1 não tem transação interativa; um `UPDATE … WHERE status = 'pending' RETURNING` é atômico e basta                                                                                             | Travar o pedido com versão otimista: mais código para o mesmo efeito |
| Idempotência do webhook pelo estado da cobrança, sem tabela de eventos recebidos                                        | Um aviso repetido encontra a cobrança já paga e vira `duplicate`; a tabela só duplicaria a informação e abriria uma janela em que o aviso é marcado como visto mas o pagamento não foi aplicado | Tabela `webhook_receipts` (existiu no primeiro desenho; removida)    |
| Pedido e livro-caixa mudam numa `db.batch` (transação do D1); se falhar, a cobrança volta a `pending` e o Asaas reenvia | Nunca fica "pago" sem reserva nem reserva sem pedido confirmado                                                                                                                                 | Duas escritas soltas                                                 |
| Pagamento fora do prazo é registrado (`late`) e o pedido não muda                                                       | O dinheiro entrou, mas o pedido já expirou ou foi cancelado; confirmar escondido seria pior que estorno manual                                                                                  | Reabrir o pedido sozinho                                             |
| Troca de forma de pagamento cria a cobrança nova antes de remover a antiga no provedor                                  | Se o provedor falhar na nova, a antiga continua valendo                                                                                                                                         | Remover primeiro                                                     |
| Provedor de pagamento é uma interface com duas implementações (Asaas e simulado)                                        | O simulado roda testes, e2e e a demonstração sem segredo nem rede                                                                                                                               | Mock espalhado pelos testes                                          |
| Subconta do prestador criada sob demanda, no primeiro aceite                                                            | Evita pedir dados de KYC no cadastro; o erro do Asaas aparece com texto claro                                                                                                                   | Pedir a carteira no cadastro                                         |
| Cliente SMTP próprio sobre `cloudflare:sockets`                                                                         | O Workers não envia SMTP sozinho e o pedido era SMTP por variável de ambiente; o protocolo é testado com conexão falsa e, de ponta a ponta, contra um servidor SMTP de teste                    | Serviço HTTP de e-mail                                               |
| `RATE_LIMIT_MULTIPLIER`                                                                                                 | Os e2e criam dezenas de contas do mesmo IP; em produção a variável fica vazia                                                                                                                   | Desligar o limite nos testes                                         |
| Horário do serviço digitado em Brasília (UTC-3)                                                                         | O produto atende o Brasil; sem horário de verão desde 2019                                                                                                                                      | Fuso do navegador                                                    |
| Carteira é só registro contábil (reservado/liberado)                                                                    | O Tandem não guarda saldo de ninguém; o repasse real é o split do Asaas                                                                                                                         | Saldo guardado, que exigiria autorização regulatória                 |
| `public/` sem build, módulos ES e CSS puro                                                                              | Nenhuma dependência de front; o mockup aprovado virou o app                                                                                                                                     | Framework de front                                                   |

## O que ficou de fora (conscientemente)

- Teste contra o sandbox real do Asaas (a integração é verificada contra respostas simuladas).
- Estorno automático de pagamento atrasado e decisão de disputas.
- Dados completos de subconta exigidos pelo Asaas (endereço, renda, data de nascimento).
- A simulação de "falha ao gerar o Pix" do mockup virou teste de integração (`gateway-failure.test.ts`), não botão.

## Medição de código (antes/depois)

Primeira versão, sem refatoração anterior: o `app.js` do front chegou a 318 linhas e foi dividido em `app.js` (261) e `formularios.js` (57).

| Arquivo            | Linhas antes | Linhas depois | O que foi extraído                                  |
| ------------------ | ------------ | ------------- | --------------------------------------------------- |
| `public/js/app.js` | 318          | 261           | formulários e envio para `public/js/formularios.js` |

Estado final (`medir_codigo.py`, sem `.wrangler`): maior arquivo de produção `src/seed/demo.ts` com 289 linhas; nenhum acima de 300; zero `any`/`@ts-ignore`, zero `console.log` em `src/`, zero TODO.
