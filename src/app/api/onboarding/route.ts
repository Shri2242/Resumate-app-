import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// POST: mark onboarding complete (or set step)
export const POST = withAuth(async (user, req) => {
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    // allow empty body
  }
  const { step, complete, name } = body as { step?: number; complete?: boolean; name?: string };
  const updated = await db.user.update({
    where: { id: user.id },
    data: {
      onboardingStep: step ?? user.onboardingStep,
      onboardingComplete: complete ?? user.onboardingComplete,
      ...(name !== undefined && name.trim() ? { name: name.trim() } : {}),
    },
    select: {
      id: true,
      email: true,
      name: true,
      onboardingComplete: true,
      onboardingStep: true,
    },
  });
  return NextResponse.json({ user: updated });
});
