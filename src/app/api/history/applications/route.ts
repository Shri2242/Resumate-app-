import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import type { ApplicationStatus } from "@/types";

// GET: list applications
export const GET = withAuth(async (user) => {
  const items = await db.application.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    items: items.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      appliedAt: a.appliedAt ? a.appliedAt.toISOString() : null,
      deadline: a.deadline ? a.deadline.toISOString() : null,
    })),
  });
});

// PUT: update status / notes for an application
export const PUT = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { id, status, notes, appliedAt, deadline } = body as {
    id?: string;
    status?: ApplicationStatus;
    notes?: string;
    appliedAt?: string | null;
    deadline?: string | null;
  };
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const updated = await db.application.updateMany({
    where: { id, userId: user.id },
    data: {
      ...(status ? { status } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(appliedAt !== undefined
        ? { appliedAt: appliedAt ? new Date(appliedAt) : null }
        : {}),
      ...(deadline !== undefined
        ? { deadline: deadline ? new Date(deadline) : null }
        : {}),
    },
  });
  if (updated.count === 0)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
});

export const DELETE = withAuth(async (user, req) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await db.application.deleteMany({ where: { id, userId: user.id } });
  return NextResponse.json({ ok: true });
});
