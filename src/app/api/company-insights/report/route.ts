import { NextRequest, NextResponse } from "next/server";
import { generateCompanyReportPdf } from "@/lib/company-report-pdf";
import type { CompanyIntelligenceResult } from "@/types";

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
    const ci: CompanyIntelligenceResult = body?.companyIntelligence || body;

    if (!ci || !ci.company?.name) {
      const res = NextResponse.json(
        { ok: false, error: "Company intelligence data is required." },
        { status: 400 }
      );
      return setCorsHeaders(res, origin);
    }

    const pdfBytes = generateCompanyReportPdf(ci);
    const safeCompanyName = (ci.company.name || "Company").replace(/[^a-zA-Z0-9_-]/g, "_");
    const fileName = `Company_Research_Report_${safeCompanyName}.pdf`;

    const res = new NextResponse(pdfBytes as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": pdfBytes.byteLength.toString(),
      },
    });
    return setCorsHeaders(res, origin);
  } catch (error: any) {
    console.error("[POST /api/company-insights/report] Error:", error);
    const res = NextResponse.json(
      { ok: false, error: error?.message || "Failed to generate report PDF." },
      { status: 500 }
    );
    return setCorsHeaders(res, origin);
  }
}
