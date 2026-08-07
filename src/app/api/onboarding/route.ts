import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { parseBody, OnboardingSchema } from "@/lib/validation";

// POST: mark onboarding complete (or set step)
export const POST = withAuth(async (user, req) => {
  const parsed = await parseBody(req, OnboardingSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }
  const { step, complete, name } = parsed.data;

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
