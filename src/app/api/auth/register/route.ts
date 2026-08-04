import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { rateLimitError } from "@/lib/api-error";
import { parseBody, RegisterSchema } from "@/lib/validation";

// Rate limit: 5 registrations per IP per 15 minutes.
const RATE_LIMIT = { windowMs: 15 * 60 * 1000, max: 5 };

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const { allowed, resetAt } = checkRateLimit(`register:${ip}`, RATE_LIMIT);
  if (!allowed) return rateLimitError(resetAt);

  const parsed = await parseBody(req, RegisterSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }
  const { name, email, password } = parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "Account already exists. Try logging in." },
      { status: 409 }
    );
  }
  const user = await db.user.create({
    data: {
      email,
      name,
      passwordHash: hashPassword(password),
      onboardingComplete: false,
      onboardingStep: 0,
    },
  });
  await setSessionCookie(user.id);
  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    onboardingComplete: user.onboardingComplete,
    onboardingStep: user.onboardingStep,
  });
}
