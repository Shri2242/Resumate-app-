import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

export const GET = withAuth(async (user, _req, { params }) => {
  const resolvedParams = await params;
  const id = Array.isArray(resolvedParams.id) ? resolvedParams.id[0] : resolvedParams.id;
  const item = await db.jobAnalysis.findFirst({
    where: { id, userId: user.id },
  });
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    id: item.id,
    jobTitle: item.jobTitle,
    company: item.company,
    location: item.location,
    jobType: item.jobType,
    experienceLevel: item.experienceLevel,
    platform: item.platform,
    url: item.url,
    description: item.description,
    jobData: JSON.parse(item.jobData || "{}"),
    matchAnalysis: JSON.parse(item.matchAnalysis || "{}"),
    matchScore: item.matchScore,
    createdAt: item.createdAt,
  });
});
