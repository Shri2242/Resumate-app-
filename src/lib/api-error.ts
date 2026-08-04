/**
 * Standardized API error responses.
 *
 * Rules:
 * - Client errors (4xx): include a user-friendly `error` message.
 * - Server errors (5xx): NEVER expose internal details to clients.
 *   Log internally, return a generic message.
 */
import { NextResponse } from "next/server";

/** Return a structured 4xx error with a user-facing message. */
export function apiError(
  message: string,
  status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429
): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Return a generic 5xx error.
 * Log the real cause server-side; never expose it to the client.
 */
export function internalError(
  cause?: unknown,
  label = "API"
): NextResponse {
  if (cause !== undefined) {
    console.error(`[${label}] Internal error:`, cause);
  }
  return NextResponse.json(
    { error: "An unexpected error occurred. Please try again." },
    { status: 500 }
  );
}

/** Return a 429 Too Many Requests response with a Retry-After header. */
export function rateLimitError(resetAt: number): NextResponse {
  const retryAfterSeconds = Math.ceil((resetAt - Date.now()) / 1000);
  return NextResponse.json(
    { error: "Too many requests. Please slow down and try again later." },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, retryAfterSeconds)),
        "X-RateLimit-Reset": String(resetAt),
      },
    }
  );
}
