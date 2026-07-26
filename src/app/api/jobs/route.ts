import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// GET: list all job analyses for the user (newest first)
export const GET = withAuth(async (user) => {
  const items = await db.jobAnalysis.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      jobTitle: true,
      company: true,
      location: true,
      jobType: true,
      experienceLevel: true,
      matchScore: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ items });
});
