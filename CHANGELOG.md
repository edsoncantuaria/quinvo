# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [Não publicado] — rodada de produção

### Alterado

- Rebrand: **Tandem → Combri** (nome, marca, domínio de cookie `combri_sid`; sessões antigas invalidadas).
- Trio de estados semântico novo: **pago** (verde-encaixe), **aguardando** (rosa-escuro), **expirada** (cinza-ultramar).
- Worker e D1 renomeados para **combri** / **combri-db** (ajuste pré-deploy; `wrangler.toml` atualizado).
- Padrão de produção: `PAYMENT_PROVIDER=asaas` e `ASAAS_API_BASE=https://api.asaas.com/v3`; o sandbox só entra por URL explícita.
- O provedor simulado só é aceito com `ALLOW_TEST_DOUBLES=1` (testes e `npm run dev:demo`); `DEMO_MODE` vem desligado.
- Recuperação de senha: se o SMTP não estiver configurado ou recusar o envio, a resposta é 503 com mensagem clara, nunca "ok".
- Webhook do Asaas: comparação do token por SHA-256 (tempo constante, mesmo com tamanhos diferentes); sem `ASAAS_WEBHOOK_TOKEN` configurado responde 503.
- Recibo (tela e PDF) e landing sem textos de demonstração; o rótulo do ambiente mostra "Asaas" ou "Asaas (ambiente de testes)" conforme a URL.
- Landing, rótulos e painel do modo de teste com texto comercial; a ilustração de QR só aparece no modo de teste.
- A página de fatura simulada foi removida: no modo de teste, o link da fatura volta ao pedido.
- "Falar com o suporte" usa `SUPPORT_EMAIL` e fica oculto quando a variável está vazia.
- `wrangler.toml` sem `database_id` inventado: o id vem de `wrangler d1 create` (README). `APP_URL` e `MAIL_FROM` passam a ser configuração obrigatória.
- README EN/pt-BR com tabela de variáveis e deploy; sem credencial de demonstração.

### Adicionado

- Testes: escolha de provedor por ambiente, recuperação de senha com SMTP dublê (envio, recusa, sem configuração), webhook sem token e fluxo do Asaas de ponta a ponta (Pix, metade agora e cartão 12x).
- `npm run dev:demo`.

## [1.0.0] — 2026-12-11

### Adicionado

- Pedidos de serviço com máquina de estados: aguardando prestador → aguardando pagamento → confirmado → concluído, mais expirado e cancelado.
- Cobrança só nasce no aceite do prestador, com vencimento de 30 minutos; pedido sem aceite nunca gera cobrança.
- Formas de pagamento: Pix integral, metade agora (a outra metade só quando o cliente confirma) e cartão em 2 a 12 parcelas.
- Split de 90% para o prestador e 10% para a plataforma, enviado ao Asaas junto com a cobrança.
- Webhook do Asaas com verificação de token e idempotência pelo estado da cobrança; pagamento fora do prazo fica registrado sem alterar o pedido.
- Expiração automática e liberação do repasse 48 h após o "feito" sem disputa (cron do Workers).
- Livro-caixa de carteira (reservado e liberado) para o prestador.
- Cadastro, entrada e recuperação de senha por e-mail (SMTP), com limite de tentativas.
- Recibo com endereço, avaliação, ID da transação e PDF; gaveta de detalhes técnicos.
- Modo demonstração (provedor simulado e botões de simulação), desligável por variável.
