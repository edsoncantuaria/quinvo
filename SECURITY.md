# Segurança

## Como reportar

Abra um aviso de segurança privado no GitHub (Security → Report a vulnerability) ou escreva pelo contato em https://edsondev.com.br. Não publique detalhes antes de uma correção. A resposta inicial sai em até 7 dias.

## Modelo de ameaça (curto)

| Ameaça                                       | Defesa                                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ler ou alterar pedido de outra pessoa (IDOR) | Toda leitura e ação passa por `loadVisibleOrder`; quem não participa recebe 404, nunca 403. Testado em `test/integration/access.test.ts`.         |
| Webhook falso                                | Cabeçalho `asaas-access-token` comparado em tempo constante; sem token válido nada é alterado (401) e a tentativa é registrada.                   |
| Aviso de pagamento repetido ou atrasado      | A cobrança é o árbitro: só quem a tira de `pending` segue. Repetição vira `duplicate`; pagamento depois do prazo vira `late` e não muda o pedido. |
| CSRF                                         | Cookie `SameSite=Lax`, `HttpOnly`; todo POST exige `Origin` do mesmo host ou corpo JSON.                                                          |
| Força bruta e abuso                          | Limite por janela (D1) em login, cadastro, recuperação e geração de cobrança.                                                                     |
| Enumeração de contas                         | Login e recuperação respondem igual para e-mail existente e inexistente; hash falso mantém o tempo de resposta.                                   |
| Token de recuperação                         | Aleatório (256 bits), guardado só como hash, vale 30 minutos e um uso; trocar a senha derruba as sessões.                                         |
| Segredos                                     | Só em variáveis de ambiente (`.dev.vars`, `wrangler secret`). O repositório não contém nenhum.                                                    |
| XSS                                          | Texto do usuário é escapado no cliente; CSP restritiva em `public/_headers` (sem inline, sem origem externa).                                     |

## Fora do escopo desta versão

O Tandem não guarda dinheiro de ninguém. O livro-caixa de carteira é um registro contábil: guardar saldo de cliente exige autorização regulatória. Os dados de cartão são digitados na fatura hospedada pelo Asaas e nunca passam por aqui.
