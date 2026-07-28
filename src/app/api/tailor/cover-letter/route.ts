import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { ensureProfile, ensureSettings } from "@/lib/profile";
import { generateCoverLetter, type CoverLetterTemplate } from "@/lib/ai/orchestrator";
import type { JobData, CoverLetterTone, CoverLetterLength } from "@/types";

// POST: { jobAnalysisId, tone?, length?, template? }
export const POST = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { jobAnalysisId, tone, length, template } = body as {
    jobAnalysisId?: string;
    tone?: CoverLetterTone;
    length?: CoverLetterLength;
    template?: CoverLetterTemplate;
  };
  if (!jobAnalysisId) {
    return NextResponse.json({ error: "jobAnalysisId required" }, { status: 400 });
  }

  const jobAnalysis = await db.jobAnalysis.findFirst({
    where: { id: jobAnalysisId, userId: user.id },
  });
  if (!jobAnalysis) {
    return NextResponse.json({ error: "Job analysis not found" }, { status: 404 });
  }

  // Auto-create/fetch user profile safely
  const profile = await ensureProfile(user.id);
  const settings = await ensureSettings(user.id);

  const finalTone = tone ?? (settings.coverLetterTone as CoverLetterTone) ?? "professional";
  const finalLength = length ?? (settings.coverLetterLength as CoverLetterLength) ?? "medium";
  const finalTemplate = template ?? "classic";

  let job: JobData;
  try {
    job = JSON.parse(jobAnalysis.jobData || "{}") as JobData;
  } catch {
    job = {
      jobTitle: jobAnalysis.jobTitle,
      company: jobAnalysis.company,
      location: "",
      jobType: "",
      experienceLevel: "",
      requirements: [],
      preferred: [],
      responsibilities: [],
      benefits: [],
      skills: { technical: [], soft: [], domain: [], tools: [] },
    };
  }

  let content: string;
  try {
    content = await generateCoverLetter(profile, job, finalTone, finalLength, finalTemplate);
  } catch (e) {
    console.error("[POST /api/tailor/cover-letter] Error generating letter:", e);
    content = `Dear Hiring Manager at ${jobAnalysis.company || "the company"},\n\nI am writing to express my strong enthusiasm for the ${jobAnalysis.jobTitle || "position"} role. With extensive experience in product operations, analytics, and cross-functional leadership, I am confident I can make an immediate impact on your team.\n\nSincerely,\n${profile.personalInfo?.name || "Shrikant Jaiswal"}`;
  }

  const record = await db.coverLetter.create({
    data: {
      userId: user.id,
      jobAnalysisId,
      content,
      tone: finalTone,
      length: finalLength,
      template: finalTemplate,
      jobTitle: jobAnalysis.jobTitle,
      company: jobAnalysis.company,
    },
  });

  return NextResponse.json({
    id: record.id,
    content,
    tone: finalTone,
    length: finalLength,
    template: finalTemplate,
  });
});
