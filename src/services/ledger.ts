import { and, desc, eq, like, or, sql } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { ledger } from '../db/schema';
import { now } from '../lib/time';

type Entry = typeof ledger.$inferInsert;

export const addLedgerEntry = (db: AppDb, entry: Omit<Entry, 'createdAt' | 'id'>) =>
  db.insert(ledger).values({ ...entry, createdAt: now() });

export interface WalletView {
  releasedCents: number;
  reservedCents: number;
  entries: {
    id: number;
    kind: 'reserve' | 'release';
    title: string;
    note: string;
    amountCents: number;
    at: number;
  }[];
}

export async function walletOf(db: AppDb, userId: string, query: string): Promise<WalletView> {
  const [totals] = await db
    .select({
      reserved: sql<number>`coalesce(sum(case when ${ledger.kind} = 'reserve' then ${ledger.amountCents} else 0 end), 0)`,
      released: sql<number>`coalesce(sum(case when ${ledger.kind} = 'release' then ${ledger.amountCents} else 0 end), 0)`,
    })
    .from(ledger)
    .where(eq(ledger.userId, userId));
  const term = `%${query.replace(/[%_]/g, '')}%`;
  const rows = await db
    .select()
    .from(ledger)
    .where(
      and(
        eq(ledger.userId, userId),
        query
          ? or(like(ledger.note, term), like(sql`'pedido ' || ${ledger.orderId}`, term))
          : undefined,
      ),
    )
    .orderBy(desc(ledger.id))
    .limit(100);
  return {
    releasedCents: totals?.released ?? 0,
    reservedCents: (totals?.reserved ?? 0) - (totals?.released ?? 0),
    entries: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: `${row.kind === 'reserve' ? 'Reserva' : 'Liberação'} · pedido ${row.orderId}`,
      note: row.note,
      amountCents: row.amountCents,
      at: row.createdAt,
    })),
  };
}
