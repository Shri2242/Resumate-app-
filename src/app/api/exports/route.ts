import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// GET: list all documents the user has exported (resumes + cover letters)
export const GET = withAuth(async (user) => {
  const exports = await db.exportRecord.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    items: exports.map((e) => ({
      ...e,
      createdAt: e.createdAt.toISOString(),
    })),
  });
});
