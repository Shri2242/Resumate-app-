import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// PATCH: update starred / tags / notes on a resume version
export const PATCH = withAuth(async (user, req, { params }) => {
  const resolvedParams = await params;
  const id = Array.isArray(resolvedParams.id) ? resolvedParams.id[0] : resolvedParams.id;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { starred, tags, notes } = body as {
    starred?: boolean;
    tags?: string[];
    notes?: string;
  };
  const data: Record<string, unknown> = {};
  if (starred !== undefined) data.starred = starred;
  if (tags !== undefined) data.tags = JSON.stringify(tags);
  if (notes !== undefined) data.notes = notes;
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }
  const updated = await db.resumeVersion.updateMany({
    where: { id, userId: user.id },
    data,
  });
  if (updated.count === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
});
