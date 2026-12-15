import { databaseConfigured, db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * Reports whether the optional backing database answers.
 *
 * A build without DATABASE_URL is a supported configuration: the route answers
 * 200 with an explicit reason rather than failing page data collection during
 * `next build`.
 */
export async function GET() {
  if (!databaseConfigured || !db) {
    return Response.json({
      ok: false,
      database: "not-configured",
      reason: "database-not-configured",
      message:
        "DATABASE_URL is not set. The application does not require a database; contract state is read live.",
    });
  }

  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: "connected" });
  } catch {
    return Response.json(
      {
        ok: false,
        database: "unreachable",
        reason: "database-unreachable",
      },
      { status: 503 },
    );
  }
}
