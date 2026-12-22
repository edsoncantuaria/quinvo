<a id="readme-top"></a>

<div align="center">

<img src="public/img/favicon.svg" alt="Icono de Quinvo: apretón de manos en trazo blanco sobre sello azul acero" width="96">

# Quinvo

**Marketplace de servicios en el que el cobro Pix solo nace después de que un prestador acepta el pedido, con división (split) automática en Asaas.**

Para quien solicita un servicio, para quien lo realiza y para quien necesita ver este flujo funcionando de punta a punta.

[Inicio rápido](#inicio-rápido) · [Qué es](#qué-es) · [Qué valida](#qué-valida) · [Cómo probar](#cómo-probar) · [Decisiones](#decisiones) · [Licencia](#licencia)

[English](README.md) · [Português](README.pt-BR.md) · **Español**

</div>

> [!IMPORTANT]
> Quinvo cobra a través de **Asaas** (producción por defecto). Todo cobro real necesita una cuenta Asaas propia, el webhook configurado y SMTP; ver [Configuración](#configuración) y [Despliegue](#despliegue). Quinvo no guarda el dinero de nadie; la "cartera" es un registro contable y no sustituye una autorización regulatoria. La subcuenta del prestador en Asaas hoy se crea solo con nombre, correo, CPF y celular: la producción de Asaas puede exigir más datos (dirección, ingresos) y, en ese caso, rechaza la primera aceptación con un mensaje claro (ver [Hoja de ruta](#hoja-de-ruta)).

<p align="center"><img src="docs/screenshots/hero-1440.png" alt="Página de inicio de Quinvo: franja fina azul acero en la parte superior, titular junto al panel del acuerdo con estado del pedido, importes retenidos y liberados y el eje de seis etapas" width="760"></p>

## Qué es

Un acuerdo en seis etapas: pedido → aceptación → Pix → ejecución → confirmación → transferencia. Publicar un pedido no genera cobro. Solo después de que un prestador acepta nace el Pix, con vencimiento de 30 minutos. Si el plazo pasa sin pago, el cobro se elimina y el pedido vence sin nada que reembolsar.

Ciclo completo: registro → perfil público con foto → pedido → aceptación → cobro → pago → reprogramación (con aceptación de la otra parte) → finalización y confirmación → transferencia → recibo → calificación → exportación de datos en JSON.

- **Pix integral**, **mitad ahora** (la otra mitad solo se cobra cuando el cliente confirma el servicio) o **tarjeta en 2 a 12 cuotas** (factura alojada por Asaas).
- **Split** del 90% para el prestador y del 10% para la plataforma, enviado a Asaas junto con el cobro.
- **Webhook** de Asaas autenticado por el encabezado `asaas-access-token` (comparación en tiempo constante) e idempotente; un pago repetido no duplica nada y un pago atrasado se registra sin modificar el pedido.
- **Job** (cron de Workers) que vence los cobros expirados y libera la transferencia 48 h después de "hecho" sin disputa.
- **Reprogramación** de día y hora después de la aceptación, con propuesta de una parte y aceptación o rechazo de la otra.
- **Perfil público del prestador** con foto, oficio y presentación mostrados en el detalle del pedido.
- **Cartera** del prestador: retenido y liberado, con búsqueda y filtros clicables.
- **Recibo** con dirección, calificación, ID de la transacción y PDF; **exportación** de los datos de la cuenta en JSON.

## Qué no es

- No es un medio de pago ni guarda saldo: el dinero pasa por Asaas.
- No emite documentos fiscales.
- No resuelve disputas: abrir una disputa solo retiene la transferencia; la decisión es humana y queda fuera de esta versión.
- No genera el QR de Pix por sí solo: el QR viene de Asaas.

## Inicio rápido

Ejecución local con el proveedor simulado y el panel de demostración (opcional, nunca el valor por defecto):

```bash
npm ci
npm run db:migrate:local
npm run seed:demo      # opcional: imprime las cuentas de demostración en la terminal
npm run dev:demo
```

Abra http://127.0.0.1:18795. `dev:demo` define `PAYMENT_PROVIDER=stub`, `ALLOW_TEST_DOUBLES=1` y `DEMO_MODE=1`; `npm run dev` levanta la configuración real y lee `.dev.vars`. Con `DEMO_MODE=1`, el panel de un pedido simula lo que harían Asaas y el reloj (pago recibido, plazo vencido, 48 h sin disputa).

## Qué valida

Todas las reglas se ejecutan en el servidor (autoridad) y, cuando ayudan a quien escribe, también en el cliente.

| Regla                                                                                         | Dónde                                                    | Prueba                                                               |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| CPF con dígitos verificadores; celular con prefijo de área; correo normalizado               | `src/lib/validation.ts`, `src/lib/cpf.ts`                | `test/unit/validation.test.ts`, `test/unit/domain.test.ts`           |
| Contraseña: 10+ caracteres, con número, hasta 128                                             | `src/lib/validation.ts`                                  | `test/unit/validation.test.ts`                                       |
| Pedido: importe de R$ 20,00 a R$ 10.000,00 en centavos enteros; fecha futura; límites de texto | `src/lib/validation.ts`                                  | `test/unit/validation.test.ts`, `test/integration/access.test.ts`    |
| Cuotas solo de 2 a 12; campos extra rechazados                                                | `src/lib/validation.ts`, `src/domain/payment-plan.ts`    | `test/unit/validation.test.ts`, `test/integration/payments.test.ts`  |
| Transiciones del pedido (no cancela después de pagado, solo reabre si expiró)                 | `src/domain/order-state.ts`                              | `test/unit/domain.test.ts`                                           |
| La suma de las mitades y de las transferencias cierra con centavo impar                      | `src/domain/payment-plan.ts`                             | `test/unit/domain.test.ts`, `test/integration/payments.test.ts`      |
| Solo un prestador acepta el mismo pedido                                                      | `src/services/orders.ts`                                 | `test/integration/orders-flow.test.ts`                               |
| Webhook: token, repetición, evento irrelevante, cobro desconocido, pago atrasado              | `src/services/webhook.ts`, `src/services/settlement.ts`  | `test/integration/payments.test.ts`, `e2e/seguranca.spec.ts`         |
| Autorización por dueño (IDOR → 404), roles, dirección solo después del pago                   | `src/services/access.ts`                                 | `test/integration/access.test.ts`, `e2e/seguranca.spec.ts`           |
| Origen de la solicitud (CSRF)                                                                 | `src/auth/middleware.ts`                                 | `test/integration/auth.test.ts`, `e2e/seguranca.spec.ts`             |
| Límite de intentos en inicio de sesión, registro, recuperación y generación de cobro          | `src/auth/rate-limit.ts`                                 | `test/integration/auth.test.ts`                                      |
| Recuperación de contraseña: uso único, validez de 30 min, misma respuesta para cualquier correo | `src/auth/service.ts`                                   | `test/integration/auth.test.ts`, `e2e/auth.spec.ts`                  |
| Falla del proveedor al generar el Pix: el pedido vuelve a abrirse, no se cobra nada           | `src/services/orders.ts`                                 | `test/integration/gateway-failure.test.ts`                           |
| Cliente SMTP (STARTTLS, AUTH, errores del servidor)                                           | `src/mail/smtp.ts`                                       | `test/unit/providers.test.ts`, `e2e/auth.spec.ts`                    |

## Capturas

| Pantalla                   | Escritorio (1440)                                            | Celular (390)                                               |
| -------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| Pedido esperando pago      | ![Pago en escritorio](docs/screenshots/pagamento-1440.png)   | ![Pago en celular](docs/screenshots/pagamento-390.png)      |
| Recibo                     | ![Recibo en escritorio](docs/screenshots/recibo-1440.png)    | ![Recibo en celular](docs/screenshots/recibo-390.png)       |

`npm run screenshots` regenera todas, en los cuatro anchos, en `capturas/` (fuera de git).

## Requisitos

Node.js 22 o 24 y npm 10+. Probado con Node 24, Wrangler 4 y Chromium de Playwright.

## Configuración

Copie `.dev.vars.example` en `.dev.vars` para ejecuciones locales; en producción use `wrangler secret put <NOMBRE>` para secretos y el bloque `[vars]` de `wrangler.toml` para valores comunes.

| Variable                                                                | Tipo          | Valor por defecto                | Qué es y dónde obtenerlo                                                                                                                                                |
| ----------------------------------------------------------------------- | ------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_URL`                                                               | var           | ninguno (obligatoria)            | URL pública https de la app, usada en el enlace de restablecimiento de contraseña.                                                                                      |
| `PAYMENT_PROVIDER`                                                      | var           | `asaas`                          | Deje `asaas`. `stub` se rechaza sin `ALLOW_TEST_DOUBLES=1`.                                                                                                              |
| `ASAAS_API_BASE`                                                        | var           | `https://api.asaas.com/v3`       | API de producción. Use `https://api-sandbox.asaas.com/v3` solo a propósito, con clave del sandbox.                                                                       |
| `ASAAS_API_KEY`                                                         | secreto       | ninguno (obligatoria)           | Panel de Asaas, Integraciones, clave de API del entorno correspondiente.                                                                                                 |
| `ASAAS_WEBHOOK_TOKEN`                                                   | secreto       | ninguno (obligatoria)           | Usted lo elige (`openssl rand -hex 32`) y pega el mismo valor en el "token de autenticación" del webhook en Asaas. Sin él, el webhook responde 503.                       |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD` | secreto / var | puerto `587`, `starttls`         | De su proveedor de correo (`SMTP_SECURITY`: `starttls`, o `tls` en 465). Sin `SMTP_HOST` y `MAIL_FROM` la recuperación de contraseña responde 503 en vez de fingir que envía. |
| `MAIL_FROM`                                                             | var           | ninguno (obligatoria para correo) | Remitente, por ejemplo `Quinvo <no-responder@su-dominio>`.                                                                                                               |
| `SUPPORT_EMAIL`                                                         | var           | ninguno (opcional)              | Correo de atención mostrado en los pedidos y recibos. Vacío, el enlace de soporte no aparece.                                                                            |
| `DEMO_MODE`, `ALLOW_TEST_DOUBLES`, `RATE_LIMIT_MULTIPLIER`              | var           | vacías                           | Solo pruebas y demostración local. Nunca en producción.                                                                                                                  |

## Despliegue

```bash
npm ci
npx wrangler login
npx wrangler d1 create quinvo-db      # pegue el database_id impreso en wrangler.toml
npx wrangler d1 migrations apply quinvo-db --remote
npx wrangler secret put ASAAS_API_KEY
npx wrangler secret put ASAAS_WEBHOOK_TOKEN
npx wrangler secret put SMTP_HOST
npx wrangler secret put SMTP_USER
npx wrangler secret put SMTP_PASSWORD
# agregue APP_URL y MAIL_FROM a [vars] en wrangler.toml y luego:
npx wrangler deploy
```

Después, en Asaas, registre un webhook en `https://<su APP_URL>/api/webhooks/asaas` con los eventos `PAYMENT_CONFIRMED` y `PAYMENT_RECEIVED` y el mismo token de `ASAAS_WEBHOOK_TOKEN`. El disparador de cron (cada minuto) vence los cobros expirados y libera transferencias. El `database_id` es un identificador, no un secreto, y puede ir al git.

## Cómo probar

El mismo comando del CI:

```bash
npm run check && npm run format:check && npm test && npm run test:e2e
```

- `npm test`: Vitest, unidad e integración con D1 en memoria (Miniflare).
- `npm run test:e2e`: Playwright, flujos completos en los anchos 390, 768, 1366 y 1440, con SMTP y proveedor simulados (inyectados por variable solo en la prueba). Sin secretos y sin red externa.
- `npm run screenshots`: escribe `capturas/<pantalla>-<ancho>.png`.

## Decisiones

| Carpeta        | Qué contiene                                             | Por qué así                                                          |
| -------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| `src/domain`   | Máquina de estados y plan de pago (funciones puras)      | Regla de dinero probable sin base de datos                           |
| `src/services` | Casos de uso (aceptar, pagar, vencer, liberar…)          | La ruta solo valida y responde; la regla vive aquí                   |
| `src/routes`   | Hono, una ruta por asunto                                 | Convención de Hono y de `workers-sdk`                                |
| `src/payments` | `PaymentProvider`: Asaas (por defecto) y simulado (solo pruebas) | El doble ejecuta las pruebas y `dev:demo`; en producción solo Asaas |
| `src/mail`     | Cliente SMTP sobre `cloudflare:sockets`                  | Workers no tiene SMTP integrado; el protocolo se prueba con conexión falsa |
| `public`       | HTML, CSS y JS puros (módulos ES)                        | Sin build, sin framework, sin CDN                                    |

Más detalles, incluido lo que se midió, en [docs/decisions.md](docs/decisions.md).

## Tecnología

Cloudflare Workers, D1, Hono, Zod, Vitest, Playwright; front en HTML/CSS/JS puros (módulos ES, sin build, sin CDN). Notas de arquitectura en [docs/decisions.md](docs/decisions.md); tabla de validación en [Qué valida](#qué-valida).

## Hoja de ruta

- [x] Ciclo completo con Pix integral, mitad y tarjeta
- [x] Webhook idempotente, expiración y liberación por job
- [ ] Probar contra la cuenta real de Asaas (hoy el cliente está cubierto por pruebas con Asaas simulado)
- [ ] Creación de subcuenta con los datos completos exigidos por Asaas (hoy solo nombre, correo, CPF y celular)
- [ ] Reembolso automático de pago atrasado (hoy queda registrado para reembolso manual)
- [ ] Panel de soporte para decidir disputas

## Contribuir

Ver [CONTRIBUTING.md](CONTRIBUTING.md). Vulnerabilidades: [SECURITY.md](SECURITY.md).

## Ecosistema

Quinvo funciona de forma autónoma, sin depender de otros servicios además de Asaas y un servidor SMTP. En flujos reales de operación se conecta naturalmente con:

- **Cobro Pix y cartera contable**: pedidos pagados y movimientos de la cartera pueden alimentar sistemas de cobro/conciliación.
- **CRM (Ostiva)**: leads calificados que pasan a abrir pedidos como clientes en Quinvo.
- **Webhooks firmados e idempotentes (Nuncia)**: recepción, auditoría y reenvío seguro de eventos de pago.

## Licencia

[MIT](LICENSE).

<p align="center">Hecho por Edson Cantuaria · <a href="https://edsondev.com.br">edsondev.com.br</a> · <a href="#readme-top">volver arriba</a></p>
