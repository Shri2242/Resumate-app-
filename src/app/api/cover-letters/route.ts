import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// GET: list all cover letters for the user
export const GET = withAuth(async (user) => {
  const items = await db.coverLetter.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      jobTitle: true,
      company: true,
      tone: true,
      length: true,
      template: true,
      content: true,
      createdAt: true,
      jobAnalysisId: true,
    },
  });
  return NextResponse.json({
    items: items.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
      wordCount: c.content.split(/\s+/).filter(Boolean).length,
    })),
  });
});
