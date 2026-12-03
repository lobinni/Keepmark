import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * Optional PostgreSQL binding.
 *
 * Keepmark does not store anything in a database: every page reads live
 * contract state. The pool is therefore created only when DATABASE_URL is
 * present, so a build and a deploy without any database variable succeed and
 * the health route can report the missing configuration instead of crashing the
 * build while Next.js collects page data.
 */

const databaseUrl = process.env.DATABASE_URL;

const globalForDb = globalThis as typeof globalThis & {
  __keepmarkPostgresqlPool?: Pool | undefined;
};

function createPool(): Pool | null {
  if (!databaseUrl) return null;
  return (
    globalForDb.__keepmarkPostgresqlPool ??
    new Pool({
      connectionString: databaseUrl,
    })
  );
}

export const pool: Pool | null = createPool();

if (pool && process.env.NODE_ENV !== "production") {
  globalForDb.__keepmarkPostgresqlPool = pool;
}

/** True when a database URL was supplied to this build. */
export const databaseConfigured = Boolean(databaseUrl);

/** Null when no database URL is configured; callers must handle that case. */
export const db = pool ? drizzle(pool) : null;
