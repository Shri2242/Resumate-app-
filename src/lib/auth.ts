// Lightweight cookie-based session + password hashing.
// Uses Node crypto.scrypt (no external deps). HMAC-signed token in httpOnly cookie.

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createHmac,
  scryptSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { db } from "@/lib/db";
import type { SessionUser } from "@/types";

const COOKIE_NAME = "aras_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days (seconds)

// Security: require SESSION_SECRET in production — crash fast if missing.
if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
  throw new Error(
    "[auth] SESSION_SECRET environment variable must be set in production. " +
    "Generate one with: openssl rand -base64 32"
  );
}

// In development, fall back to a stable local secret if env not set.
// This fallback is intentionally NEVER reached in production (enforced above).
const SECRET =
  process.env.SESSION_SECRET ||
  "aras-dev-secret-change-in-production-9f3a7c1e2b8d4a6f";

function hmacSign(payload: string): string {
  return createHmac("sha256", SECRET).update(payload).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const hashBuf = Buffer.from(hash, "hex");
  const testBuf = scryptSync(password, salt, 64);
  if (hashBuf.length !== testBuf.length) return false;
  return timingSafeEqual(hashBuf, testBuf);
}

interface TokenPayload {
  uid: string;
  exp: number; // epoch ms
}

export function createSessionToken(userId: string): string {
  const exp = Date.now() + SESSION_MAX_AGE * 1000;
  const payload: TokenPayload = { uid: userId, exp };
  const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = hmacSign(payloadStr);
  return `${payloadStr}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const [payloadStr, sig] = token.split(".");
  if (!payloadStr || !sig) return null;
  const expectedSig = hmacSign(payloadStr);
  // Security: use constant-time comparison to prevent timing attacks.
  // String equality (===) leaks information about how many chars match.
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(payloadStr, "base64url").toString("utf8")
    ) as TokenPayload;
    if (!payload.uid || !payload.exp) return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  // 1. Try cookie-based auth (web dashboard)
  const store = await cookies();
  const cookieToken = store.get(COOKIE_NAME)?.value;
  if (cookieToken) {
    const payload = verifySessionToken(cookieToken);
    if (payload) {
      const user = await db.user.findUnique({
        where: { id: payload.uid },
        select: {
          id: true,
          email: true,
          name: true,
          onboardingComplete: true,
          onboardingStep: true,
        },
      });
      if (user) return user;
    }
  }

  // 2. Try Bearer token auth (Chrome Extension / API clients)
  // The Authorization header can carry the same session token or a Firebase ID token.
  try {
    const { headers } = await import("next/headers");
    const headerStore = await headers();
    const authHeader = headerStore.get("authorization") || "";
    if (authHeader.startsWith("Bearer ")) {
      const bearerToken = authHeader.slice(7);
      
      // (a) Backward compatibility: Verify if it's the old HMAC token
      const payload = verifySessionToken(bearerToken);
      if (payload) {
        const user = await db.user.findUnique({
          where: { id: payload.uid },
          select: {
            id: true,
            email: true,
            name: true,
            onboardingComplete: true,
            onboardingStep: true,
          },
        });
        if (user) return user;
      }

      // (b) Try verifying as a Firebase ID token using Admin SDK
      try {
        const { adminAuth } = await import("@/lib/firebase-admin");
        if (adminAuth) {
          const decoded = await adminAuth.verifyIdToken(bearerToken);
          if (decoded && decoded.email) {
            const user = await db.user.findFirst({
              where: {
                OR: [
                  { firebaseUid: decoded.uid },
                  { email: decoded.email }
                ]
              },
              select: {
                id: true,
                email: true,
                name: true,
                onboardingComplete: true,
                onboardingStep: true,
              },
            });
            if (user) {
              // Link firebaseUid if missing
              const fullUser = await db.user.findUnique({ where: { id: user.id } });
              if (fullUser && !fullUser.firebaseUid) {
                await db.user.update({
                  where: { id: user.id },
                  data: { firebaseUid: decoded.uid },
                });
              }
              return user;
            }
          }
        }
      } catch (fbErr) {
        // Token was not a valid Firebase ID token, or verification failed
      }
    }
  } catch {
    // headers() not available in this context — ignore
  }

  // 3. Dev-only fallback: auto-authenticate as the first user so local
  // development never requires manual login. Enabled ONLY if DEV_AUTO_LOGIN is true.
  if (process.env.NODE_ENV !== "production" && process.env.DEV_AUTO_LOGIN === "true") {
    try {
      const firstUser = await db.user.findFirst({
        select: {
          id: true,
          email: true,
          name: true,
          onboardingComplete: true,
          onboardingStep: true,
        },
      });
      if (firstUser) return firstUser;
    } catch {
      // DB not reachable — return null
    }
  }

  return null;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("UNAUTHORIZED");
    this.name = "UnauthorizedError";
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) throw new UnauthorizedError();
  return user;
}

// Higher-order wrapper for route handlers. Catches UnauthorizedError and
// returns a proper 401 JSON response instead of letting it surface as a 500.
type RouteCtx = { params: Promise<Record<string, string | string[]>> };
type RouteHandler = (req: Request, ctx: RouteCtx) => Promise<Response>;
type AuthedHandler = (user: SessionUser, req: Request, ctx: RouteCtx) => Promise<Response>;

export function withAuth(handler: AuthedHandler): RouteHandler {
  return async (req, ctx) => {
    try {
      const user = await requireUser();
      return await handler(user, req, ctx);
    } catch (e) {
      if (e instanceof UnauthorizedError) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      throw e;
    }
  };
}

export async function setSessionCookie(userId: string) {
  const token = createSessionToken(userId);
  const store = await cookies();
  return store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  return store.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export { COOKIE_NAME, SESSION_MAX_AGE };
