<a id="readme-top"></a>

<div align="center">

<img src="public/img/favicon.svg" alt="Quinvo icon: handshake in white stroke on a steel-blue badge" width="96">

# Quinvo

**A services marketplace where the Pix charge is only created after a provider accepts the order, with automatic split on Asaas.**

For people who book a service, people who do it, and anyone who needs to see this flow work end to end.

[Quickstart](#quickstart) · [What it is](#what-it-is) · [What it validates](#what-it-validates) · [How to test](#how-to-test) · [Decisions](#decisions) · [License](#license)

**[English](README.md)** · [Português](README.pt-BR.md) · [Español](README.es.md)

</div>

> [!IMPORTANT]
> Quinvo charges through **Asaas** (production by default). Every real charge needs your own Asaas account, a configured webhook and SMTP; see [Configuration](#configuration) and [Deploy](#deploy). Quinvo never holds anyone's money; the "wallet" is an accounting ledger and does not replace regulatory authorization. Creating the provider's Asaas subaccount currently sends only name, email, CPF and phone: Asaas production may require more data (address, income) and then refuses the first accept with a clear error (see [Roadmap](#roadmap)).

<p align="center"><img src="docs/screenshots/hero-1440.png" alt="Quinvo landing page: thin steel-blue top bar, headline beside the agreement panel with order status, held and released amounts, and the six-stage axis" width="760"></p>

## What it is

An agreement in six stages: order → accept → Pix → execution → confirmation → payout. Publishing an order creates no charge. Only after a provider accepts is the Pix generated, due in 30 minutes. If the deadline passes unpaid, the charge is removed and the order expires with nothing to refund.

Full cycle: sign up → public provider profile with photo → order → accept → charge → payment → rescheduling (with counterpart acceptance) → completion and confirmation → payout → receipt → rating → JSON data export.

- **Full Pix**, **half now** (the other half is charged only when the client confirms the service) or **card in 2 to 12 installments** (Asaas-hosted invoice).
- **Split** of 90% to the provider and 10% to the platform, sent to Asaas with the charge.
- **Webhook** from Asaas authenticated by the `asaas-access-token` header (constant-time comparison) and idempotent; a repeated payment duplicates nothing and a late payment is logged without changing the order.
- **Job** (Workers cron) that expires overdue charges and releases the payout 48 h after "done" with no dispute.
- **Rescheduling** of date and time after acceptance, with a proposal from one party and acceptance or refusal from the other.
- **Public provider profile** with photo, trade and presentation shown on the order detail.
- **Provider wallet**: held and released amounts, with search and clickable filters.
- **Receipt** with address, rating, transaction ID and PDF; **export** of account data in JSON.

## What it is not

- Not a payment institution and holds no balance: the money moves through Asaas.
- Does not issue tax receipts.
- Does not resolve disputes: opening a dispute only holds the payout; the decision is human and outside this version.
- Does not generate its own Pix QR code: the QR comes from Asaas.

## Quickstart

Local run with the simulated provider and the demo panel (opt-in, never the default):

```bash
npm ci
npm run db:migrate:local
npm run seed:demo      # optional: prints the demo accounts in your terminal
npm run dev:demo
```

Open http://127.0.0.1:18795. `dev:demo` sets `PAYMENT_PROVIDER=stub`, `ALLOW_TEST_DOUBLES=1` and `DEMO_MODE=1`; `npm run dev` starts the real configuration and reads `.dev.vars`. With `DEMO_MODE=1`, the order panel simulates what Asaas and the clock would do (payment received, deadline expired, 48 h without dispute).

## What it validates

Every rule runs on the server (authority) and, when it helps the person typing, on the client too.

| Rule                                                                                          | Where                                                    | Test                                                                |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------- |
| CPF with check digits; mobile phone with area code; normalized e-mail                        | `src/lib/validation.ts`, `src/lib/cpf.ts`                | `test/unit/validation.test.ts`, `test/unit/domain.test.ts`          |
| Password: 10+ characters, with a number, up to 128                                            | `src/lib/validation.ts`                                  | `test/unit/validation.test.ts`                                      |
| Order: amount from R$ 20.00 to R$ 10,000.00 in whole cents; future date; text limits          | `src/lib/validation.ts`                                  | `test/unit/validation.test.ts`, `test/integration/access.test.ts`   |
| Installments only from 2 to 12; extra fields rejected                                         | `src/lib/validation.ts`, `src/domain/payment-plan.ts`    | `test/unit/validation.test.ts`, `test/integration/payments.test.ts` |
| Order transitions (cannot cancel after paid, only reopens if expired)                         | `src/domain/order-state.ts`                              | `test/unit/domain.test.ts`                                          |
| Sum of halves and payouts closes to the odd cent                                              | `src/domain/payment-plan.ts`                             | `test/unit/domain.test.ts`, `test/integration/payments.test.ts`     |
| Only one provider accepts the same order                                                      | `src/services/orders.ts`                                 | `test/integration/orders-flow.test.ts`                              |
| Webhook: token, repetition, irrelevant event, unknown charge, late payment                    | `src/services/webhook.ts`, `src/services/settlement.ts`  | `test/integration/payments.test.ts`, `e2e/seguranca.spec.ts`        |
| Ownership authorization (IDOR → 404), roles, address only after payment                       | `src/services/access.ts`                                 | `test/integration/access.test.ts`, `e2e/seguranca.spec.ts`          |
| Request origin (CSRF)                                                                         | `src/auth/middleware.ts`                                 | `test/integration/auth.test.ts`, `e2e/seguranca.spec.ts`            |
| Attempt limit on login, signup, recovery and charge generation                                | `src/auth/rate-limit.ts`                                 | `test/integration/auth.test.ts`                                     |
| Password recovery: single use, 30 min validity, same response for any e-mail                   | `src/auth/service.ts`                                    | `test/integration/auth.test.ts`, `e2e/auth.spec.ts`                 |
| Provider failure when generating the Pix: order returns to open, nothing is charged           | `src/services/orders.ts`                                 | `test/integration/gateway-failure.test.ts`                          |
| SMTP client (STARTTLS, AUTH, server errors)                                                   | `src/mail/smtp.ts`                                       | `test/unit/providers.test.ts`, `e2e/auth.spec.ts`                   |

## Screenshots

| Screen                   | Desktop (1440)                                               | Mobile (390)                                               |
| ------------------------ | ------------------------------------------------------------ | ---------------------------------------------------------- |
| Order awaiting payment   | ![Payment on desktop](docs/screenshots/pagamento-1440.png)   | ![Payment on mobile](docs/screenshots/pagamento-390.png)   |
| Receipt                  | ![Receipt on desktop](docs/screenshots/recibo-1440.png)      | ![Receipt on mobile](docs/screenshots/recibo-390.png)      |

`npm run screenshots` regenerates all of them, at the four widths, in `capturas/` (outside git).

## Requirements

Node.js 22 or 24 and npm 10+. Tested with Node 24, Wrangler 4 and Playwright Chromium.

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

## How to test

The same command as CI:

```bash
npm run check && npm run format:check && npm test && npm run test:e2e
```

- `npm test`: Vitest, unit and integration with an in-memory D1 (Miniflare).
- `npm run test:e2e`: Playwright, full flows at 390, 768, 1366 and 1440 px, with SMTP and simulated provider (injected by variable only in the test). No secrets, no outside network.
- `npm run screenshots`: writes `capturas/<screen>-<width>.png`.

## Decisions

| Folder         | What it holds                                             | Why this way                                                          |
| -------------- | --------------------------------------------------------- | --------------------------------------------------------------------- |
| `src/domain`   | State machine and payment plan (pure functions)           | Money rules testable without a database                               |
| `src/services` | Use cases (accept, pay, expire, release…)                 | Route only validates and responds; the rule lives here                |
| `src/routes`   | Hono, one route per subject                               | Hono and `workers-sdk` convention                                     |
| `src/payments` | `PaymentProvider`: Asaas (default) and simulated (tests)  | The double runs tests and `dev:demo`; in production only Asaas        |
| `src/mail`     | SMTP client over `cloudflare:sockets`                     | Workers has no built-in SMTP; the protocol is tested with a fake connection |
| `public`       | Plain HTML, CSS and JS (ES modules)                       | No build, no framework, no CDN                                        |

More details, including what was measured, in [docs/decisions.md](docs/decisions.md).

## Stack

Cloudflare Workers, D1, Hono, Zod, Vitest, Playwright; plain HTML/CSS/JS front end (ES modules, no build, no CDN). Architecture notes in [docs/decisions.md](docs/decisions.md); validation table in [What it validates](#what-it-validates).

## Roadmap

- [x] Full cycle with full Pix, half and card
- [x] Idempotent webhook, expiry and release by job
- [ ] Test against the real Asaas account (today the client is covered by tests with a simulated Asaas)
- [ ] Subaccount creation with the complete data required by Asaas (today only name, e-mail, CPF and mobile)
- [ ] Automatic refund of a late payment (today it is logged for manual refund)
- [ ] Support panel to decide disputes

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Vulnerabilities: [SECURITY.md](SECURITY.md).

## Ecosystem

Quinvo runs standalone, requiring only Asaas and an SMTP server. In real operational workflows it connects naturally with:

- **Pix billing and accounting ledger**: paid orders and wallet entries can feed reconciliation workflows.
- **CRM (Ostiva)**: qualified leads converting into clients opening service orders in Quinvo.
- **Signed, idempotent webhooks (Nuncia)**: ingestion, audit trail, and safe delivery of payment events.

## License

[MIT](LICENSE).

<p align="center">By Edson Cantuaria · <a href="https://edsondev.com.br">edsondev.com.br</a> · <a href="#readme-top">back to top</a></p>
