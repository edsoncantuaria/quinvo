# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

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
