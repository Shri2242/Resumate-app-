import { NextResponse } from "next/server";
import { getSession, COOKIE_NAME } from "@/lib/auth";
import { cookies } from "next/headers";

// GET: returns the session token (the HMAC aras_session token) for the Chrome Extension
export async function GET() {
  const user = await getSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ error: "No session token found" }, { status: 401 });
  }
  return NextResponse.json({ token, user });
}
