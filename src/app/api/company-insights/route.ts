import { NextRequest, NextResponse } from "next/server";
import { generateCompanyIntelligence } from "@/lib/ai/company-intelligence";

function setCorsHeaders(res: NextResponse, origin: string) {
  if (origin.startsWith("chrome-extension://") || origin.startsWith("moz-extension://")) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Access-Control-Allow-Credentials", "true");
    res.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, Cookie");
  } else {
    res.headers.set("Access-Control-Allow-Origin", "*");
    res.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  return res;
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get("origin") || "";
  const res = new NextResponse(null, { status: 200 });
  return setCorsHeaders(res, origin);
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin") || "";
  try {
    const body = await req.json();
    const { company, jobTitle, jobDescription } = body || {};

    if (!company || typeof company !== "string" || !company.trim()) {
      const res = NextResponse.json(
        { ok: false, error: "Company name is required." },
        { status: 400 }
      );
      return setCorsHeaders(res, origin);
    }

    const result = await generateCompanyIntelligence(
      company.trim(),
      jobTitle || "Open Role",
      jobDescription || ""
    );

    const res = NextResponse.json({ ok: true, data: result });
    return setCorsHeaders(res, origin);
  } catch (error: any) {
    console.error("[POST /api/company-insights] Error:", error);
    const res = NextResponse.json(
      { ok: false, error: error?.message || "Failed to generate company insights." },
      { status: 500 }
    );
    return setCorsHeaders(res, origin);
  }
}
