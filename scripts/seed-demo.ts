import { getPlatformProxy } from 'wrangler';
import { getDb } from '../src/db/client';
import { DEMO_PASSWORD, seedDemo } from '../src/seed/demo';

/** Popula o D1 local (o mesmo que `wrangler dev --local` usa) com as contas e pedidos de demonstração. */
const persist = process.env.TANDEM_PERSIST_TO ? { path: process.env.TANDEM_PERSIST_TO } : true;
const proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath: 'wrangler.toml', persist });
try {
  const created = await seedDemo(getDb(proxy.env.DB));
  process.stdout.write(
    created
      ? `Demonstração criada.\n  cliente:   marina@exemplo.com\n  prestador: rafael@exemplo.com\n  senha:     ${DEMO_PASSWORD}\n`
      : 'Já existem contas neste banco; nada foi criado.\n',
  );
} finally {
  await proxy.dispose();
}
