import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// GET: export application statistics as CSV
export const GET = withAuth(async (user, req) => {
  const url = new URL(req.url);
  const rangeParam = parseInt(url.searchParams.get("range") || "30", 10);
  const days = [7, 30, 90].includes(rangeParam) ? rangeParam : 30;
  const rangeStart = new Date(Date.now() - days * 86400000);

  const applications = await db.application.findMany({
    where: {
      userId: user.id,
      createdAt: { gte: rangeStart },
    },
    orderBy: { createdAt: "desc" },
    select: {
      jobTitle: true,
      company: true,
      location: true,
      status: true,
      matchScore: true,
      createdAt: true,
      appliedAt: true,
      deadline: true,
      notes: true,
    },
  });

  const escape = (s: string | null | undefined) => {
    if (!s) return "";
    const str = String(s);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    "Date",
    "Job Title",
    "Company",
    "Location",
    "Status",
    "Match Score",
    "Applied Date",
    "Deadline",
    "Notes",
  ];

  const rows = applications.map((a) => [
    escape(a.createdAt.toISOString().slice(0, 10)),
    escape(a.jobTitle),
    escape(a.company),
    escape(a.location),
    escape(a.status),
    String(Math.round(a.matchScore || 0)),
    escape(a.appliedAt ? a.appliedAt.toISOString().slice(0, 10) : ""),
    escape(a.deadline ? a.deadline.toISOString().slice(0, 10) : ""),
    escape(a.notes),
  ].join(","));

  const csv = [headers.join(","), ...rows].join("\n");
  const fileName = `applications_${days}d_${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
});
