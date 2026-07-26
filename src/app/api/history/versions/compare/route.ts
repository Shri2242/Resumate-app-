import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// GET: compare two resume versions side-by-side
// ?a=<id>&b=<id>
export const GET = withAuth(async (user, _req) => {
  const url = new URL(_req.url);
  const aId = url.searchParams.get("a");
  const bId = url.searchParams.get("b");
  if (!aId || !bId) {
    return NextResponse.json(
      { error: "Both 'a' and 'b' version ids are required" },
      { status: 400 }
    );
  }
  const [a, b] = await Promise.all([
    db.resumeVersion.findFirst({ where: { id: aId, userId: user.id } }),
    db.resumeVersion.findFirst({ where: { id: bId, userId: user.id } }),
  ]);
  if (!a || !b) {
    return NextResponse.json({ error: "Version not found" }, { status: 404 });
  }
  return NextResponse.json({
    a: {
      id: a.id,
      jobTitle: a.jobTitle,
      company: a.company,
      templateId: a.templateId,
      matchScore: a.matchScore,
      createdAt: a.createdAt.toISOString(),
      tailoredContent: JSON.parse(a.tailoredContent || "{}"),
    },
    b: {
      id: b.id,
      jobTitle: b.jobTitle,
      company: b.company,
      templateId: b.templateId,
      matchScore: b.matchScore,
      createdAt: b.createdAt.toISOString(),
      tailoredContent: JSON.parse(b.tailoredContent || "{}"),
    },
  });
});
