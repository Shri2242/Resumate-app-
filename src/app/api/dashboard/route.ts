import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";

// GET: dashboard stats + upcoming deadlines
export const GET = withAuth(async (user) => {
  const [
    applications,
    versions,
    jobAnalyses,
    coverLetters,
    exports,
    upcomingDeadlines,
  ] = await Promise.all([
    db.application.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.resumeVersion.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.jobAnalysis.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, jobTitle: true, company: true, matchScore: true, createdAt: true },
    }),
    db.coverLetter.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, jobTitle: true, company: true, createdAt: true },
    }),
    db.exportRecord.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    // Upcoming deadlines: future deadlines not yet passed, nearest first
    db.application.findMany({
      where: {
        userId: user.id,
        deadline: { gte: new Date() },
        status: { notIn: ["rejected", "offer"] },
      },
      orderBy: { deadline: "asc" },
      take: 5,
      select: {
        id: true,
        jobTitle: true,
        company: true,
        deadline: true,
        status: true,
        jobAnalysisId: true,
      },
    }),
  ]);

  const avgScore =
    jobAnalyses.length > 0
      ? Math.round(
          jobAnalyses.reduce((s, j) => s + (j.matchScore || 0), 0) /
            jobAnalyses.length
        )
      : 0;

  const totalApplications = await db.application.count({
    where: { userId: user.id },
  });
  const totalVersions = await db.resumeVersion.count({
    where: { userId: user.id },
  });
  const statusCounts = await db.application.groupBy({
    by: ["status"],
    where: { userId: user.id },
    _count: true,
  });

  return NextResponse.json({
    stats: {
      totalApplications,
      totalVersions,
      totalCoverLetters: coverLetters.length,
      avgScore,
      totalExports: exports.length,
      statusCounts: statusCounts.map((s) => ({
        status: s.status,
        count: s._count,
      })),
    },
    recent: {
      applications: applications.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
        appliedAt: a.appliedAt ? a.appliedAt.toISOString() : null,
        deadline: a.deadline ? a.deadline.toISOString() : null,
      })),
      versions: versions.map((v) => ({
        ...v,
        createdAt: v.createdAt.toISOString(),
      })),
      analyses: jobAnalyses.map((j) => ({
        ...j,
        createdAt: j.createdAt.toISOString(),
      })),
      coverLetters: coverLetters.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      })),
    },
    upcomingDeadlines: upcomingDeadlines.map((d) => ({
      ...d,
      deadline: d.deadline ? d.deadline.toISOString() : null,
    })),
  });
});
