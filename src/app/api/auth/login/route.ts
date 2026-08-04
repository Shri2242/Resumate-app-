import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyPassword, setSessionCookie } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { rateLimitError } from "@/lib/api-error";
import { parseBody, LoginSchema } from "@/lib/validation";

// Rate limit: 5 attempts per IP per 15 minutes to prevent brute-force.
const RATE_LIMIT = { windowMs: 15 * 60 * 1000, max: 5 };

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const { allowed, resetAt } = checkRateLimit(`login:${ip}`, RATE_LIMIT);
  if (!allowed) return rateLimitError(resetAt);

  const parsed = await parseBody(req, LoginSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }
  const { email, password } = parsed.data;

  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 }
    );
  }
  if (!verifyPassword(password, user.passwordHash)) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 }
    );
  }
  await setSessionCookie(user.id);
  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    onboardingComplete: user.onboardingComplete,
    onboardingStep: user.onboardingStep,
  });
}
