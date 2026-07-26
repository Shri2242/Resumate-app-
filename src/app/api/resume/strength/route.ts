import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser } from "@/lib/profile";
import { analyzeStrength } from "@/lib/ai/orchestrator";
import type { StrengthReport } from "@/types";

// GET: latest cached strength report (does not recompute)
export const GET = withAuth(async (user) => {
  const latest = await db.strengthReport.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  if (!latest) return NextResponse.json({ report: null });
  return NextResponse.json({
    report: JSON.parse(latest.report) as StrengthReport,
  });
});

// POST: recompute strength report from the current master resume
export const POST = withAuth(async (user) => {
  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json(
      { error: "Create your master resume first." },
      { status: 409 }
    );
  }
  let report: StrengthReport;
  try {
    report = await analyzeStrength(profile);
  } catch (e) {
    return NextResponse.json(
      { error: "Failed to analyze resume strength. Please try again." },
      { status: 502 }
    );
  }
  await db.strengthReport.create({
    data: {
      userId: user.id,
      report: JSON.stringify(report),
      overall: Math.round(report.overall),
      grade: report.grade,
    },
  });
  // keep only the latest 5 reports per user
  const all = await db.strengthReport.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (all.length > 5) {
    await db.strengthReport.deleteMany({
      where: {
        userId: user.id,
        id: { in: all.slice(5).map((r) => r.id) },
      },
    });
  }
  return NextResponse.json({ report });
});
