import { NextResponse } from "next/server";
import { getSession, COOKIE_NAME } from "@/lib/auth";
import { cookies } from "next/headers";

// GET: returns the session token for Chrome Extension use
// The extension calls this with credentials: "include" (cookie is sent same-origin
// when the user opens the dashboard, or the extension can redirect to login first).
// Returns the token so the extension can store it and use as Bearer token.
export async function GET() {
  const user = await getSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ error: "No session token" }, { status: 401 });
  }
  return NextResponse.json({ token, user });
}
