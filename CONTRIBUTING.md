# Como contribuir

Do clone ao pull request, sem perguntar a ninguém:

```bash
git clone <este repositório> && cd tandem
npm ci
npm run db:migrate:local   # cria o D1 local
npm run seed:demo          # contas e pedidos de demonstração (o comando imprime as credenciais)
npm run dev                # http://127.0.0.1:18795
```

## Antes de abrir o PR

```bash
npm run check          # typecheck + lint
npm run format:check   # Prettier
npm test               # Vitest: unidade e integração (D1 em memória)
npm run test:e2e       # Playwright nas larguras 390, 768, 1366 e 1440
```

O CI roda exatamente isso. Tudo precisa passar sem segredo e sem rede externa: o provedor de pagamento e o SMTP têm dublês.

## Padrões

- TypeScript estrito, sem `any` nem `@ts-ignore`; sem `console.log` em `src/`.
- Arquivo de produção até 300 linhas, função até 40; uma responsabilidade por arquivo. A regra de negócio fica em `src/domain` e `src/services`; rota só valida, chama e responde.
- Validação nova entra no servidor (`src/lib/validation.ts`) e, quando ajuda quem digita, no cliente (`public/js/forms.js`). Cada regra tem teste.
- Mudança de banco é uma migration nova em `migrations/`; não edite as já aplicadas.
- Ação destrutiva usa o modal do produto, nunca `alert`, `confirm` ou `prompt`.
- Commits pequenos, com mensagem que diz o que mudou e por quê.
