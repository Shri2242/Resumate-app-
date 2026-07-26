import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// DELETE: remove a single cover letter owned by the current user.
export const DELETE = withAuth(async (user, _req, { params }) => {
  const { id } = await params;
  const result = await db.coverLetter.deleteMany({
    where: { id, userId: user.id },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
});
