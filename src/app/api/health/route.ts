import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * GET /api/health
 *
 * Returns 200 {"status":"ok"} when the server and database are reachable.
 * Returns 503 {"status":"degraded","reason":"..."} when the DB is unavailable.
 *
 * Use this endpoint for:
 * - Container/cloud readiness probes (Kubernetes, Railway, Fly.io)
 * - Uptime monitoring (Uptime Robot, Better Uptime, etc.)
 * - Load balancer health checks
 */
export async function GET() {
  try {
    // Minimal DB reachability check — does not read or write user data.
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok", ts: Date.now() },
      {
        status: 200,
        headers: {
          // Prevent caching so monitoring tools always get a fresh check.
          "Cache-Control": "no-store, no-cache",
        },
      }
    );
  } catch (err) {
    console.error("[health] Database unreachable:", err);
    return NextResponse.json(
      { status: "degraded", reason: "Database unavailable" },
      { status: 503 }
    );
  }
}
