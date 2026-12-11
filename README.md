<a id="readme-top"></a>

<div align="center">

<img src="public/img/favicon.svg" alt="Tandem logo: two halves that fit together" width="120">

# Tandem

**A services marketplace where the Pix charge is only created after a provider accepts the order, with automatic split on Asaas.**

For people who book a service, people who do it, and anyone who needs to see this flow work end to end.

[Quickstart](#quickstart) · [What it is](#what-it-is) · [How to test](#how-to-test) · [License](#license)

**English** · [Português](README.pt-BR.md)

</div>

> [!IMPORTANT]
> This is a demo. The payment provider is **simulated** by default (no money, no card, the QR and copy-paste code are not payable). The Asaas integration is written and covered by tests with a fake HTTP layer, but it has **not been run against the real Asaas sandbox** in this version. Tandem never holds anyone's money; the "wallet" is an accounting ledger and does not replace regulatory authorization.

<p align="center"><img src="docs/screenshots/hero-1440.png" alt="Tandem on desktop: order list on the left and, on the right, an order waiting for payment with the two halves joined and the Pix open" width="760"></p>

## What it is

Two halves: who asks and who does. Apart, there is no charge. When a provider accepts, the halves snap together and only then is the Pix generated, due in 30 minutes. If the deadline passes unpaid, the charge is removed and the halves come apart, with nothing to refund.

- Full cycle: sign up → order → accept → charge → payment → confirmation → payout → receipt → rating.
- Payment options: full Pix, **half now** (the other half is charged only when the client confirms the service) or **card in 2 to 12 installments** (Asaas-hosted invoice).
- 90% to the provider and 10% to the platform, sent to Asaas with the charge (split).
- Idempotent Asaas webhook with token check; a repeated notice changes nothing and a late payment is logged without touching the order.
- A scheduled job expires overdue charges and releases the payout 48 h after "done" when there is no dispute.
- Provider wallet ledger, receipt with address, rating and PDF.

## What it is not

Not a payment institution (the money moves through Asaas), no tax receipts, no dispute resolution (a dispute only holds the payout), no real QR generation in simulated mode.

## Quickstart

```bash
npm ci
npm run db:migrate:local
npm run seed:demo
npm run dev
```

Expected `seed:demo` output:

```
Demonstração criada.
  cliente:   marina@exemplo.com
  prestador: rafael@exemplo.com
  senha:     Demo-Tandem-2026
```

Open http://127.0.0.1:18795 and sign in. The demo-mode panel on an order simulates what Asaas and the clock would do. These credentials exist only in the local seed.

## How to test

The same command as CI:

```bash
npm run check && npm run format:check && npm test && npm run test:e2e
```

`npm test` runs Vitest (unit and integration on an in-memory D1). `npm run test:e2e` runs Playwright at 390, 768, 1366 and 1440 px with a fake SMTP server and the simulated provider: no secrets, no outside network. `npm run screenshots` writes `capturas/<screen>-<width>.png`.

## Using the real Asaas

Set `PAYMENT_PROVIDER` to `asaas` in `wrangler.toml`, copy `.dev.vars.example` to `.dev.vars` and fill `ASAAS_API_KEY` and `ASAAS_WEBHOOK_TOKEN`. Register the webhook at `/api/webhooks/asaas` with the same token. For password-recovery email fill `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`.

## Stack

Cloudflare Workers, D1, Hono, Zod, Vitest, Playwright; plain HTML/CSS/JS front end (ES modules, no build, no CDN). Architecture notes in [docs/decisions.md](docs/decisions.md); validation table in the [Portuguese README](README.pt-BR.md#o-que-valida).

## License

[MIT](LICENSE). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md). Security: [SECURITY.md](SECURITY.md).

<p align="center">By Edson Cantuaria · <a href="https://edsondev.com.br">edsondev.com.br</a> · <a href="#readme-top">back to top</a></p>
