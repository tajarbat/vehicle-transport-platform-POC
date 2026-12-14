import { Prisma, PrismaClient } from '../generated/client';

export * from '../generated/client';

type SequenceClient = Pick<PrismaClient, '$queryRaw'> | Prisma.TransactionClient;

/**
 * Atomically increments and returns the next value of a named counter.
 * Safe under concurrency (single UPSERT statement), shared by the API and worker.
 */
export async function nextSequence(client: SequenceClient, key: string): Promise<number> {
  const rows = await client.$queryRaw<Array<{ value: number }>>`
    INSERT INTO "Sequence" ("key", "value") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "Sequence"."value" + 1
    RETURNING "value"`;
  const row = rows[0];
  if (!row) throw new Error(`Failed to allocate sequence value for "${key}"`);
  return Number(row.value);
}

export function formatDocumentNumber(prefix: string, value: number, year = new Date().getFullYear(), width = 4): string {
  return `${prefix}-${year}-${String(value).padStart(width, '0')}`;
}
