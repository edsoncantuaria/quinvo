import type { AppDb } from '../db/client';
import { events } from '../db/schema';
import { now } from '../lib/time';

export interface EventInput {
  kind: string;
  orderId: number | null;
  title: string;
  note: string;
  /** Código curto mostrado ao lado do evento (200, 401, job…). */
  code: string;
}

export async function logEvent(db: AppDb, input: EventInput): Promise<void> {
  await db.insert(events).values({ at: now(), ...input });
}
