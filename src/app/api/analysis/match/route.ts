import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser } from "@/lib/profile";
import { extractJob, analyzeMatch } from "@/lib/ai/orchestrator";
import { checkRateLimit } from "@/lib/rate-limit";
import { rateLimitError, internalError } from "@/lib/api-error";
import { parseBody, AnalysisMatchSchema } from "@/lib/validation";
import type { JobData } from "@/types";

// Rate limit: 20 analyses per user per hour (AI calls are expensive).
const RATE_LIMIT = { windowMs: 60 * 60 * 1000, max: 20 };

// POST: { description, jobTitle?, company?, location?, url? }
// Extracts structured job data, runs ATS match against the user's profile,
// creates a JobAnalysis record, and also creates an Application record.
export const POST = withAuth(async (user, req) => {
  const { allowed, resetAt } = checkRateLimit(`analysis:${user.id}`, RATE_LIMIT);
  if (!allowed) return rateLimitError(resetAt);

  const parsed = await parseBody(req, AnalysisMatchSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }
  const { description, jobTitle, company, location, url } = parsed.data;

  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json(
      { error: "Please create your master resume first." },
      { status: 409 }
    );
  }

  // Extract structured job
  let job: JobData;
  try {
    job = await extractJob(description, { jobTitle, company, location, url });
  } catch (e) {
    console.error("[analysis/match] extractJob failed:", e);
    return NextResponse.json(
      { error: "Failed to analyze this job description. Please try again." },
      { status: 502 }
    );
  }

  // ATS match analysis
  let analysis;
  try {
    analysis = await analyzeMatch(profile, job);
  } catch (e) {
    console.error("[analysis/match] analyzeMatch failed:", e);
    return NextResponse.json(
      { error: "Failed to compute ATS match. Please try again." },
      { status: 502 }
    );
  }

  // Persist JobAnalysis
  const record = await db.jobAnalysis.create({
    data: {
      userId: user.id,
      jobTitle: job.jobTitle || jobTitle || "",
      company: job.company || company || "",
      location: job.location || location || "",
      jobType: job.jobType,
      experienceLevel: job.experienceLevel,
      platform: "manual",
      url: url ?? "",
      description,
      jobData: JSON.stringify(job),
      matchAnalysis: JSON.stringify(analysis),
      matchScore: analysis.overall,
    },
  });

  // Auto-log an Application (status: processed)
  await db.application.upsert({
    where: { jobAnalysisId: record.id },
    create: {
      userId: user.id,
      jobAnalysisId: record.id,
      jobTitle: record.jobTitle,
      company: record.company,
      location: record.location,
      status: "processed",
      matchScore: analysis.overall,
    },
    update: {
      matchScore: analysis.overall,
    },
  });

  return NextResponse.json({
    id: record.id,
    job,
    analysis,
    matchScore: analysis.overall,
  });
});
