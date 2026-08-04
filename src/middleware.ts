import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// CORS middleware — allows the Chrome Extension to call the API.
// The extension makes credentialed requests (credentials: "include")
// so it needs Access-Control-Allow-Credentials + a specific origin
// (not "*"). Chrome extensions have an origin like
// "chrome-extension://<extension-id>".
//
// Security: set ALLOWED_EXTENSION_ORIGIN in your environment to lock
// CORS to your specific extension ID, e.g.:
//   ALLOWED_EXTENSION_ORIGIN=chrome-extension://abcdefghijklmnopqrstu
//
// If unset, any chrome-extension:// or moz-extension:// origin is
// allowed (backward-compatible for local development).

const ALLOWED_EXTENSION_ORIGIN = process.env.ALLOWED_EXTENSION_ORIGIN;

if (process.env.NODE_ENV === "production" && !ALLOWED_EXTENSION_ORIGIN) {
  console.warn(
    "[cors] ALLOWED_EXTENSION_ORIGIN is not set. " +
    "Any Chrome/Firefox extension can make credentialed API requests. " +
    "Set ALLOWED_EXTENSION_ORIGIN=chrome-extension://<your-extension-id> in production."
  );
}

function isAllowedExtensionOrigin(origin: string): boolean {
  if (!origin) return false;

  // If an explicit allowlist is configured, only that origin is allowed.
  if (ALLOWED_EXTENSION_ORIGIN) {
    return origin === ALLOWED_EXTENSION_ORIGIN;
  }

  // Fallback: allow any browser extension origin (dev/local).
  return (
    origin.startsWith("chrome-extension://") ||
    origin.startsWith("moz-extension://")
  );
}

const CORS_HEADERS = {
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Cookie",
  "Access-Control-Max-Age": "86400",
} as const;

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin") ?? "";
  const isExtension = isAllowedExtensionOrigin(origin);

  // Handle preflight OPTIONS
  if (req.method === "OPTIONS") {
    const res = new NextResponse(null, { status: 200 });
    if (isExtension) {
      res.headers.set("Access-Control-Allow-Origin", origin);
      res.headers.set("Access-Control-Allow-Credentials", "true");
      for (const [k, v] of Object.entries(CORS_HEADERS)) {
        res.headers.set(k, v);
      }
    }
    return res;
  }

  // For actual requests, attach CORS headers if the origin is allowed.
  const res = NextResponse.next();
  if (isExtension) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Access-Control-Allow-Credentials", "true");
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      res.headers.set(k, v);
    }
  }
  return res;
}

export const config = {
  matcher: ["/api/:path*"],
};
