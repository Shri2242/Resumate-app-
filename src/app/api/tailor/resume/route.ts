import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser, ensureSettings } from "@/lib/profile";
import { tailorResume } from "@/lib/ai/orchestrator";
import { checkRateLimit } from "@/lib/rate-limit";
import { rateLimitError } from "@/lib/api-error";
import { parseBody, TailorResumeSchema } from "@/lib/validation";
import type { JobData, MatchAnalysis } from "@/types";

// Rate limit: 20 tailor calls per user per hour.
const RATE_LIMIT = { windowMs: 60 * 60 * 1000, max: 20 };

// POST: { jobAnalysisId }
// Generates a tailored resume from the user's master profile for the given job.
// Saves a ResumeVersion record.
export const POST = withAuth(async (user, req) => {
  const { allowed, resetAt } = checkRateLimit(`tailor:${user.id}`, RATE_LIMIT);
  if (!allowed) return rateLimitError(resetAt);

  const parsed = await parseBody(req, TailorResumeSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }
  const { jobAnalysisId } = parsed.data;

  const jobAnalysis = await db.jobAnalysis.findFirst({
    where: { id: jobAnalysisId, userId: user.id },
  });
  if (!jobAnalysis) {
    return NextResponse.json({ error: "Job analysis not found" }, { status: 404 });
  }
  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json({ error: "Create your master resume first" }, { status: 409 });
  }
  const settings = await ensureSettings(user.id);

  const job = JSON.parse(jobAnalysis.jobData || "{}") as JobData;
  const analysis = JSON.parse(jobAnalysis.matchAnalysis || "{}") as MatchAnalysis;

  let result;
  try {
    result = await tailorResume(
      profile,
      job,
      analysis,
      settings.aiAggressiveness as "conservative" | "balanced" | "aggressive"
    );
  } catch (e) {
    console.error("[tailor/resume] tailorResume failed:", e);
    return NextResponse.json(
      { error: "Tailoring failed. Please try again." },
      { status: 502 }
    );
  }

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

  return NextResponse.json({
    versionId: version.id,
    tailored: result.tailored,
    changes: result.changes,
    changeSummary: result.changeSummary,
  });
});
