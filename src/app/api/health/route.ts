import { connection, NextResponse } from "next/server";
import { getDb, withTimeout } from "@/lib/db/client";

/**
 * A quick check that the site is up and can reach its database, used by the deploy workflow after each release
 * (and handy for uptime monitors). Reveals nothing about the setup beyond "ok" or "error".
 */
export async function GET() {
  await connection();
  let database: "ok" | "error" = "ok";
  try {
    const db = await withTimeout(getDb(), 15_000);
    await withTimeout(db.get("SELECT 1 AS one"), 10_000);
  } catch {
    database = "error";
  }
  return NextResponse.json(
    { ok: database === "ok", database, release: process.env.LLG_RELEASE || null },
    { status: database === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
