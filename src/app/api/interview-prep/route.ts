import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser } from "@/lib/profile";
import { chatComplete, extractJson } from "@/lib/ai/orchestrator";

// Set headers for dynamic extensions or requests
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export const POST = withAuth(async (user, req) => {
  let body: { jobAnalysisId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: CORS_HEADERS });
  }

  const { jobAnalysisId } = body;
  if (!jobAnalysisId) {
    return NextResponse.json({ error: "jobAnalysisId is required" }, { status: 400, headers: CORS_HEADERS });
  }

  const analysis = await db.jobAnalysis.findFirst({
    where: { id: jobAnalysisId, userId: user.id },
  });

  if (!analysis) {
    return NextResponse.json({ error: "Job analysis not found" }, { status: 404, headers: CORS_HEADERS });
  }

  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json({ error: "Resume profile not found. Please upload a resume first." }, { status: 400, headers: CORS_HEADERS });
  }

  // Parse structured job data and match analysis
  const jobData = JSON.parse(analysis.jobData || "{}");
  const requirements = jobData.requirements || [];
  const matchedKeywords = JSON.parse(analysis.matchAnalysis || "{}").matchedKeywords || [];
  const missingKeywords = JSON.parse(analysis.matchAnalysis || "{}").missingKeywords || [];

  try {
    const system = `You are a world-class senior recruiter and interview coach. 
Given a candidate's resume profile and a target job analysis, produce a highly customized, rigorous interview preparation guide.
Ground the behavioral responses directly in the candidate's actual projects, achievements, and experiences listed in their resume.
Do NOT invent fake company names or fake accomplishments for their resume. Refine their actual experiences.
Return ONLY valid JSON matching the requested structure.`;

    const prompt = `Generate a customized interview prep guide for "${user.name || user.email}" applying for the role of "${analysis.jobTitle}" at "${analysis.company}".

Target Job Description:
---
${analysis.description}
---

Candidate Resume Profile:
- Summary: ${profile.summary || ""}
- Skills: ${JSON.stringify(profile.skills || {})}
- Experiences: ${JSON.stringify(profile.experiences || [])}
- Projects: ${JSON.stringify(profile.projects || [])}
- Education: ${JSON.stringify(profile.education || [])}

Job Requirements: ${JSON.stringify(requirements)}
Matched Candidate Keywords: ${JSON.stringify(matchedKeywords)}
Missing Candidate Keywords: ${JSON.stringify(missingKeywords)}

Generate exactly this JSON structure:
{
  "behavioral": [
    {
      "question": "STAR-based behavioral question (e.g. Tell me about a time you handled conflict, solved a tough bug, or delivered a project under tight deadline). Tailor this specifically to their PM/Dev domain.",
      "why": "Recruiter insight on why they ask this question.",
      "starApproach": "Short guidelines explaining how the candidate should structure the answer (Situation, Task, Action, Result).",
      "suggestedDraft": "A fully written, high-fidelity draft response tailored to their ACTUAL resume bullet points/projects. Do NOT hallucinate. Reference their real companies and projects."
    }
  ],
  "technical": [
    {
      "question": "Core technical question testing the required tech stack or domain skills (e.g. SQL joins, system design, payments logic, Haskell/Purescript paradigms, risk prioritization).",
      "why": "Recruiter perspective on what competencies this tests.",
      "expectedAnswer": "Detailed, complete correct technical response explaining the concept or standard implementation."
    }
  ],
  "caseStudy": [
    {
      "question": "A product case or situational engineering challenge (e.g., How would you design a rate limiter? How would you design a payment retry logic for JUSPAY?).",
      "scenario": "Short description of the case challenge context.",
      "structuredApproach": "Step-by-step recommended frameworks (e.g., Clarify requirements, discuss trade-offs, architecture, edge cases)."
    }
  ],
  "generalTips": [
    "Tip 1 tailored to the company context (e.g., JUSPAY values high scale concurrency; VectorShift values AI agent workflows).",
    "Tip 2 about what tone to use during the interview."
  ]
}

Ensure the response contains at least 3 behavioral questions, 3 technical questions, 2 case study questions, and at least 4 general tips.`;

    const raw = await chatComplete(system, prompt, { jsonMode: true });
    const data = extractJson(raw);

    return NextResponse.json({ ok: true, prep: data }, { headers: CORS_HEADERS });
  } catch (error: any) {
    console.error("[POST /api/interview-prep] Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to generate interview prep materials." },
      { status: 500, headers: CORS_HEADERS }
    );
  }
});
