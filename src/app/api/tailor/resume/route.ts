import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser, ensureSettings } from "@/lib/profile";
import { tailorResume } from "@/lib/ai/orchestrator";
import type { JobData, MatchAnalysis } from "@/types";

// POST: { jobAnalysisId }
// Generates a tailored resume from the user's master profile for the given job.
// Saves a ResumeVersion record.
export const POST = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { jobAnalysisId } = body as { jobAnalysisId?: string };
  if (!jobAnalysisId) {
    return NextResponse.json({ error: "jobAnalysisId required" }, { status: 400 });
  }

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
