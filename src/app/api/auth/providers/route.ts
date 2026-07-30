import { NextResponse } from "next/server";

// GET: returns which auth providers are configured
export async function GET() {
  return NextResponse.json({
    google: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    credentials: true, // email/password always available
    deepseek: !!process.env.DEEPSEEK_API_KEY,
    supabase: !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    firebase: !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  });
}
