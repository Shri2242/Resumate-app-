import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// GET: list all resume versions
export const GET = withAuth(async (user) => {
  const versions = await db.resumeVersion.findMany({
    where: { userId: user.id },
    orderBy: [{ starred: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      jobTitle: true,
      company: true,
      templateId: true,
      matchScore: true,
      createdAt: true,
      jobAnalysisId: true,
      starred: true,
      tags: true,
      notes: true,
    },
  });
  return NextResponse.json({
    items: versions.map((v) => ({
      ...v,
      tags: JSON.parse(v.tags || "[]"),
      createdAt: v.createdAt.toISOString(),
    })),
  });
});
