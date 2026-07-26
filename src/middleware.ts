import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// CORS middleware — allows the Chrome Extension to call the API.
// The extension makes credentialed requests (credentials: "include")
// so it needs Access-Control-Allow-Credentials + a specific origin
// (not "*"). Chrome extensions have an origin like
// "chrome-extension://<extension-id>".

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin") || "";

  // Allow the Chrome Extension origin (any chrome-extension:// URL)
  const isExtension =
    origin.startsWith("chrome-extension://") ||
    origin.startsWith("moz-extension://");

  // Handle preflight OPTIONS
  if (req.method === "OPTIONS") {
    const res = new NextResponse(null, { status: 200 });
    if (isExtension) {
      res.headers.set("Access-Control-Allow-Origin", origin);
      res.headers.set("Access-Control-Allow-Credentials", "true");
      res.headers.set(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS"
      );
      res.headers.set(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, Cookie"
      );
      res.headers.set("Access-Control-Max-Age", "86400");
    }
    return res;
  }

  // For actual requests, add CORS headers to the response
  const res = NextResponse.next();
  if (isExtension) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Access-Control-Allow-Credentials", "true");
    res.headers.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );
    res.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, Cookie"
    );
  }
  return res;
}

export const config = {
  matcher: ["/api/:path*"],
};
