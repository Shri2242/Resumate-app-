import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser, ensureSettings } from "@/lib/profile";
import { tailorResume } from "@/lib/ai/orchestrator";
import { checkRateLimit } from "@/lib/rate-limit";
import { rateLimitError } from "@/lib/api-error";
import { parseBody, BulkTailorSchema } from "@/lib/validation";
import type { JobData, MatchAnalysis } from "@/types";

// How many jobs to tailor in parallel. Balances throughput vs AI quota usage.
const CONCURRENCY = 3;

// Rate limit: 10 bulk operations per user per hour.
const RATE_LIMIT = { windowMs: 60 * 60 * 1000, max: 10 };

type BulkResult = {
  jobAnalysisId: string;
  jobTitle: string;
  company: string;
  success: boolean;
  error?: string;
  versionId?: string;
  matchScore: number;
};

// POST: { jobAnalysisIds: string[] }
// Generates tailored resumes for multiple job analyses in parallel batches.
// Each job is processed independently; failures are captured per-job without
// short-circuiting the rest. Capped at 10 jobs per request.
export const POST = withAuth(async (user, req) => {
  const { allowed, resetAt } = checkRateLimit(`bulk-tailor:${user.id}`, RATE_LIMIT);
  if (!allowed) return rateLimitError(resetAt);

  const parsed = await parseBody(req, BulkTailorSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }
  const { jobAnalysisIds } = parsed.data;

  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json(
      { error: "Create your master resume first" },
      { status: 409 }
    );
  }
  const settings = await ensureSettings(user.id);
  const aggressiveness = settings.aiAggressiveness as "conservative" | "balanced" | "aggressive";

  /**
   * Process a single job analysis — returns a BulkResult regardless of success/failure.
   * Never throws; captures errors into the result object.
   */
  async function processJob(jobAnalysisId: string): Promise<BulkResult> {
    const jobAnalysis = await db.jobAnalysis.findFirst({
      where: { id: jobAnalysisId, userId: user.id },
    });
    if (!jobAnalysis) {
      return { jobAnalysisId, jobTitle: "", company: "", success: false, error: "Not found", matchScore: 0 };
    }
    try {
      const job = JSON.parse(jobAnalysis.jobData || "{}") as JobData;
      const analysis = JSON.parse(jobAnalysis.matchAnalysis || "{}") as MatchAnalysis;
      const result = await tailorResume(profile as any, job, analysis, aggressiveness);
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
      return {
        jobAnalysisId,
        jobTitle: jobAnalysis.jobTitle,
        company: jobAnalysis.company,
        success: true,
        versionId: version.id,
        matchScore: jobAnalysis.matchScore,
      };
    } catch (e) {
      console.error(`[tailor/bulk] Failed for job ${jobAnalysisId}:`, e);
      return {
        jobAnalysisId,
        jobTitle: jobAnalysis.jobTitle,
        company: jobAnalysis.company,
        success: false,
        error: "Tailoring failed",
        matchScore: jobAnalysis.matchScore,
      };
    }
  }

  // Process in concurrent batches of CONCURRENCY instead of sequentially.
  // With CONCURRENCY=3 and 10 jobs, worst case is ceil(10/3)=4 batches.
  const results: BulkResult[] = [];
  for (let i = 0; i < jobAnalysisIds.length; i += CONCURRENCY) {
    const batch = jobAnalysisIds.slice(i, i + CONCURRENCY);
    const settled = await Promise.allSettled(batch.map(processJob));
    for (const outcome of settled) {
      if (outcome.status === "fulfilled") {
        results.push(outcome.value);
      } else {
        // processJob should never reject, but handle defensively
        results.push({
          jobAnalysisId: batch[settled.indexOf(outcome)],
          jobTitle: "",
          company: "",
          success: false,
          error: "Unexpected error",
          matchScore: 0,
        });
      }
    }
  }

  return NextResponse.json({ results });
});
