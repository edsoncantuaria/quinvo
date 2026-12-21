<a id="readme-top"></a>

<div align="center">

<img src="public/img/favicon.svg" alt="Quinvo icon: handshake in white stroke on a steel-blue badge" width="96">

# Quinvo

**A services marketplace where the Pix charge is only created after a provider accepts the order, with automatic split on Asaas.**

For people who book a service, people who do it, and anyone who needs to see this flow work end to end.

[Quickstart](#quickstart) · [What it is](#what-it-is) · [How to test](#how-to-test) · [License](#license)

**English** · [Português](README.pt-BR.md)

</div>

> [!IMPORTANT]
> Quinvo charges through **Asaas** (production by default). Every real charge needs your own Asaas account, a configured webhook and SMTP; see [Configuration](#configuration) and [Deploy](#deploy). Quinvo never holds anyone's money; the "wallet" is an accounting ledger and does not replace regulatory authorization. Creating the provider's Asaas subaccount currently sends only name, email, CPF and phone: Asaas production may require more data (address, income) and then refuses the first accept with a clear error (see Roadmap in the Portuguese README).

<p align="center"><img src="docs/screenshots/hero-1440.png" alt="Quinvo landing page: thin steel-blue top bar, six-stage agreement axis on cool paper, and real craft photography" width="760"></p>

## What it is

An agreement in six stages: order → accept → Pix → execution → confirmation → payout. Publishing an order creates no charge. Only after a provider accepts is the Pix generated, due in 30 minutes. If the deadline passes unpaid, the charge is removed and the order expires with nothing to refund.

- Full cycle: sign up → public provider profile with photo → order → accept → charge → payment → rescheduling (with counterpart acceptance) → completion and confirmation → payout → receipt → rating → JSON data export.
- Payment options: full Pix, **half now** (the other half is charged only when the client confirms the service) or **card in 2 to 12 installments** (Asaas-hosted invoice).
- 90% to the provider and 10% to the platform, sent to Asaas with the charge (split).
- Idempotent Asaas webhook authenticated by the `asaas-access-token` header (constant-time comparison); a repeated notice changes nothing and a late payment is logged without touching the order.
- A scheduled job expires overdue charges and releases the payout 48 h after "done" when there is no dispute.
- Provider wallet ledger with search/filters, receipt with address, rating and PDF, plus self-service JSON export.

## What it is not

Not a payment institution (the money moves through Asaas), no tax receipts, no dispute resolution (a dispute only holds the payout), no QR generation of its own (the Pix QR comes from Asaas).

## Quickstart

Local run with the simulated provider and the demo panel (opt-in, never the default):

```bash
npm ci
npm run db:migrate:local
npm run seed:demo      # optional: prints the demo accounts in your terminal
npm run dev:demo
```

Open http://127.0.0.1:18795. `dev:demo` sets `PAYMENT_PROVIDER=stub`, `ALLOW_TEST_DOUBLES=1` and `DEMO_MODE=1`; `npm run dev` starts the real configuration and reads `.dev.vars`.

## How to test

The same command as CI:

```bash
npm run check && npm run format:check && npm test && npm run test:e2e
```

`npm test` runs Vitest (unit and integration on an in-memory D1). `npm run test:e2e` runs Playwright at 390, 768, 1366 and 1440 px with a fake SMTP server and the simulated provider: no secrets, no outside network. `npm run screenshots` writes `capturas/<screen>-<width>.png`.

## Configuration

Copy `.dev.vars.example` to `.dev.vars` for local runs; in production use `wrangler secret put <NAME>` for secrets and the `[vars]` block of `wrangler.toml` for plain values.

| Variable                                                                | Kind         | Default                    | What and where to get it                                                                                                                                                |
| ----------------------------------------------------------------------- | ------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_URL`                                                               | var          | none (required)            | Public https URL of the app, used in the password-reset link.                                                                                                           |
| `PAYMENT_PROVIDER`                                                      | var          | `asaas`                    | Leave as `asaas`. `stub` is rejected unless `ALLOW_TEST_DOUBLES=1`.                                                                                                     |
| `ASAAS_API_BASE`                                                        | var          | `https://api.asaas.com/v3` | Production API. Use `https://api-sandbox.asaas.com/v3` only on purpose, with a sandbox key.                                                                             |
| `ASAAS_API_KEY`                                                         | secret       | none (required)            | Asaas panel, Integrações, API key of the matching environment.                                                                                                          |
| `ASAAS_WEBHOOK_TOKEN`                                                   | secret       | none (required)            | You choose it (`openssl rand -hex 32`) and paste the same value in the Asaas webhook "authentication token". Without it the webhook answers 503.                        |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD` | secret / var | port `587`, `starttls`     | From your email provider (`SMTP_SECURITY`: `starttls`, `tls` for 465). Without `SMTP_HOST` and `MAIL_FROM` password recovery answers 503 instead of pretending to send. |
| `MAIL_FROM`                                                             | var          | none (required for email)  | Sender, for example `Quinvo <no-reply@your-domain>`.                                                                                                                    |
| `SUPPORT_EMAIL`                                                         | var          | none (optional)            | Support address shown on orders and receipts. When empty, the support link is hidden.                                                                                   |
| `DEMO_MODE`, `ALLOW_TEST_DOUBLES`, `RATE_LIMIT_MULTIPLIER`              | var          | unset                      | Test and local-demo only. Never set in production.                                                                                                                      |

## Deploy

```bash
npm ci
npx wrangler login
npx wrangler d1 create quinvo-db      # paste the printed database_id into wrangler.toml
npx wrangler d1 migrations apply quinvo-db --remote
npx wrangler secret put ASAAS_API_KEY
npx wrangler secret put ASAAS_WEBHOOK_TOKEN
npx wrangler secret put SMTP_HOST
npx wrangler secret put SMTP_USER
npx wrangler secret put SMTP_PASSWORD
# add APP_URL and MAIL_FROM to [vars] in wrangler.toml, then:
npx wrangler deploy
```

Then, in Asaas, register a webhook at `https://<your APP_URL>/api/webhooks/asaas` with the events `PAYMENT_CONFIRMED` and `PAYMENT_RECEIVED` and the same token as `ASAAS_WEBHOOK_TOKEN`. The cron trigger (every minute) expires overdue charges and releases payouts. The `database_id` is an identifier, not a secret, and may be committed.

## Stack

Cloudflare Workers, D1, Hono, Zod, Vitest, Playwright; plain HTML/CSS/JS front end (ES modules, no build, no CDN). Architecture notes in [docs/decisions.md](docs/decisions.md); validation table in the [Portuguese README](README.pt-BR.md#o-que-valida).

## Ecosystem

Quinvo runs standalone, requiring only Asaas and an SMTP server. In real operational workflows it connects naturally with:

- **Pix billing and accounting ledger**: paid orders and wallet entries can feed reconciliation workflows.
- **CRM (Ostiva)**: qualified leads converting into clients opening service orders in Quinvo.
- **Signed, idempotent webhooks (Nuncia)**: ingestion, audit trail, and safe delivery of payment events.

## Photo credit

The landing photograph ("Electrician at the Eletrotecnica Bene workshop, Sao Paulo") is by **Wilfredo Rodríguez (Wilfredor)**, from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Electrician_at_the_Eletrotecnica_Bene_workshop,_Sao_Paulo.jpg) under **[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)**, cropped and desaturated (provenance in [public/img/FONTE-FOTO.md](public/img/FONTE-FOTO.md)).

## License

[MIT](LICENSE). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md). Security: [SECURITY.md](SECURITY.md).

<p align="center">By Edson Cantuaria · <a href="https://edsondev.com.br">edsondev.com.br</a> · <a href="#readme-top">back to top</a></p>
