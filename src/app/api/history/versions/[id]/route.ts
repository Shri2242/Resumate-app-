import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

export const GET = withAuth(async (user, _req, { params }) => {
  const resolvedParams = await params;
  const id = Array.isArray(resolvedParams.id) ? resolvedParams.id[0] : resolvedParams.id;
  const v = await db.resumeVersion.findFirst({
    where: { id, userId: user.id },
  });
  if (!v) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    id: v.id,
    jobTitle: v.jobTitle,
    company: v.company,
    templateId: v.templateId,
    matchScore: v.matchScore,
    createdAt: v.createdAt,
    tailoredContent: JSON.parse(v.tailoredContent || "{}"),
    changeSummary: JSON.parse(v.changeSummary || "[]"),
    jobAnalysisId: v.jobAnalysisId,
  });
});

export const DELETE = withAuth(async (user, _req, { params }) => {
  const resolvedParams = await params;
  const id = Array.isArray(resolvedParams.id) ? resolvedParams.id[0] : resolvedParams.id;
  await db.resumeVersion.deleteMany({ where: { id, userId: user.id } });
  return NextResponse.json({ ok: true });
});
