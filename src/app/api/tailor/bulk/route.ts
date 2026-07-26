import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser, ensureSettings } from "@/lib/profile";
import { tailorResume } from "@/lib/ai/orchestrator";
import type { JobData, MatchAnalysis } from "@/types";

// POST: { jobAnalysisIds: string[] }
// Generates tailored resumes for multiple job analyses in a single batch.
// Processes each job sequentially, captures per-job success/failure, and
// returns a structured results array (never short-circuits on a single error).
// Capped at 10 jobs per request to bound AI cost + request duration.
export const POST = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { jobAnalysisIds } = body as { jobAnalysisIds?: string[] };
  if (
    !jobAnalysisIds ||
    !Array.isArray(jobAnalysisIds) ||
    jobAnalysisIds.length === 0
  ) {
    return NextResponse.json(
      { error: "jobAnalysisIds required" },
      { status: 400 }
    );
  }
  if (jobAnalysisIds.length > 10) {
    return NextResponse.json(
      { error: "Maximum 10 jobs per bulk operation" },
      { status: 400 }
    );
  }

  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json(
      { error: "Create your master resume first" },
      { status: 409 }
    );
  }
  const settings = await ensureSettings(user.id);

  const results: Array<{
    jobAnalysisId: string;
    jobTitle: string;
    company: string;
    success: boolean;
    error?: string;
    versionId?: string;
    matchScore: number;
  }> = [];

  for (const jobAnalysisId of jobAnalysisIds) {
    const jobAnalysis = await db.jobAnalysis.findFirst({
      where: { id: jobAnalysisId, userId: user.id },
    });
    if (!jobAnalysis) {
      results.push({
        jobAnalysisId,
        jobTitle: "",
        company: "",
        success: false,
        error: "Not found",
        matchScore: 0,
      });
      continue;
    }
    try {
      const job = JSON.parse(jobAnalysis.jobData || "{}") as JobData;
      const analysis = JSON.parse(
        jobAnalysis.matchAnalysis || "{}"
      ) as MatchAnalysis;
      const result = await tailorResume(
        profile,
        job,
        analysis,
        settings.aiAggressiveness as "conservative" | "balanced" | "aggressive"
      );
      const version = await db.resumeVersion.create({
        data: {
          userId: user.id,
          jobAnalysisId,
          tailoredContent: JSON.stringify(result.tailored),
          changeSummary: JSON.stringify(result.changes),
          templateId: settings.defaultTemplate,
          matchScore: jobAnalysis.matchScore,
          jobTitle: jobAnalysis.jobTitle,
          company: jobAnalysis.company,
        },
      });
      results.push({
        jobAnalysisId,
        jobTitle: jobAnalysis.jobTitle,
        company: jobAnalysis.company,
        success: true,
        versionId: version.id,
        matchScore: jobAnalysis.matchScore,
      });
    } catch {
      results.push({
        jobAnalysisId,
        jobTitle: jobAnalysis.jobTitle,
        company: jobAnalysis.company,
        success: false,
        error: "Tailoring failed",
        matchScore: jobAnalysis.matchScore,
      });
    }
  }

  return NextResponse.json({ results });
});
