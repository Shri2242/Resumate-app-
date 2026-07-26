import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

const now = () => new Date();

// GET: aggregate statistics for dashboard charts
// Query param: range=7|30|90 (days, default 30)
// Returns: application timeline, score trend over time,
// status distribution, match score distribution, top companies
export const GET = withAuth(async (user, req) => {
  const url = new URL(req.url);
  const rangeParam = parseInt(url.searchParams.get("range") || "30", 10);
  const days = [7, 30, 90].includes(rangeParam) ? rangeParam : 30;

  const rangeStart = new Date(now().getTime() - days * 86400000);

  const [applications, jobAnalyses, versions] = await Promise.all([
    db.application.findMany({
      where: {
        userId: user.id,
        createdAt: { gte: rangeStart },
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        status: true,
        matchScore: true,
        createdAt: true,
        company: true,
        jobTitle: true,
      },
    }),
    db.jobAnalysis.findMany({
      where: {
        userId: user.id,
        createdAt: { gte: rangeStart },
      },
      orderBy: { createdAt: "asc" },
      select: { id: true, matchScore: true, createdAt: true, company: true },
    }),
    db.resumeVersion.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, matchScore: true, createdAt: true },
    }),
  ]);

  // Timeline: applications per day for the selected range
  const nowDate = now();
  const timeline: { date: string; count: number; score: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(nowDate.getTime() - i * 86400000);
    const dayStr = day.toISOString().slice(0, 10);
    const dayApps = applications.filter(
      (a) => a.createdAt.toISOString().slice(0, 10) === dayStr
    );
    const avgScore =
      dayApps.length > 0
        ? Math.round(
            dayApps.reduce((s, a) => s + (a.matchScore || 0), 0) /
              dayApps.length
          )
        : 0;
    timeline.push({ date: dayStr, count: dayApps.length, score: avgScore });
  }

  // Status distribution
  const statusMap = new Map<string, number>();
  for (const a of applications) {
    statusMap.set(a.status, (statusMap.get(a.status) ?? 0) + 1);
  }
  const statusDistribution = Array.from(statusMap.entries()).map(
    ([status, count]) => ({ status, count })
  );

  // Score trend: match scores over time (from job analyses)
  const scoreTrend = jobAnalyses.map((j) => ({
    date: j.createdAt.toISOString(),
    score: Math.round(j.matchScore || 0),
    company: j.company,
  }));

  // Match score distribution buckets: <30, 30-49, 50-69, 70-84, 85+
  const buckets = [
    { label: "<30", range: [0, 30], count: 0, color: "#ef4444" },
    { label: "30-49", range: [30, 50], count: 0, color: "#f97316" },
    { label: "50-69", range: [50, 70], count: 0, color: "#eab308" },
    { label: "70-84", range: [70, 85], count: 0, color: "#22c55e" },
    { label: "85+", range: [85, 101], count: 0, color: "#10b981" },
  ];
  for (const a of applications) {
    const s = a.matchScore || 0;
    for (const b of buckets) {
      if (s >= b.range[0] && s < b.range[1]) {
        b.count++;
        break;
      }
    }
  }
  const scoreDistribution = buckets.map((b) => ({
    label: b.label,
    count: b.count,
    color: b.color,
  }));

  // Top companies by application count
  const companyMap = new Map<string, number>();
  for (const a of applications) {
    if (a.company) {
      companyMap.set(a.company, (companyMap.get(a.company) ?? 0) + 1);
    }
  }
  const topCompanies = Array.from(companyMap.entries())
    .map(([company, count]) => ({ company, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Summary metrics
  const avgScore =
    jobAnalyses.length > 0
      ? Math.round(
          jobAnalyses.reduce((s, j) => s + (j.matchScore || 0), 0) /
            jobAnalyses.length
        )
      : 0;
  const bestScore =
    jobAnalyses.length > 0
      ? Math.round(Math.max(...jobAnalyses.map((j) => j.matchScore || 0)))
      : 0;
  const responseRate = applications.length
    ? Math.round(
        (applications.filter((a) =>
          ["interviewing", "offer"].includes(a.status)
        ).length /
          applications.length) *
          100
      )
    : 0;

  return NextResponse.json({
    timeline,
    statusDistribution,
    scoreTrend,
    scoreDistribution,
    topCompanies,
    summary: {
      totalApplications: applications.length,
      totalVersions: versions.length,
      avgScore,
      bestScore,
      responseRate,
    },
  });
});
