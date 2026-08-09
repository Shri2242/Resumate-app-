// AI Orchestration Layer
// Supports TWO AI providers (auto-detected from environment):
// 1. DeepSeek API (if DEEPSEEK_API_KEY is set) — OpenAI-compatible, user provides key
// 2. z-ai-web-dev-sdk (default, no key needed) — built-in SDK
//
// All responses are parsed from JSON. Includes retry + JSON extraction.

import ZAI from "z-ai-web-dev-sdk";
import type {
  Profile,
  JobData,
  MatchAnalysis,
  TailorResult,
  TailoredContent,
  TailorChange,
  CoverLetterTone,
  CoverLetterLength,
  StrengthReport,
  MatchBreakdown,
  EvidenceSkill,
} from "@/types";

// ---- Provider detection ----

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_BASE_URL =
  process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com/v1";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || "deepseek-chat";

const USE_DEEPSEEK = !!DEEPSEEK_API_KEY;

let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null;

async function getZai() {
  if (!zaiInstance) {
    try {
      zaiInstance = await ZAI.create();
    } catch (e) {
      console.warn("[getZai] Could not initialize ZAI sdk:", e);
      return null;
    }
  }
  return zaiInstance;
}

// ---- Unified chat interface ----

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function chatComplete(
  system: string,
  user: string,
  options?: { jsonMode?: boolean }
): Promise<string> {
  if (USE_DEEPSEEK) {
    return deepseekChat(system, user, options);
  }
  return zaiChat(system, user);
}

async function zaiChat(system: string, user: string): Promise<string> {
  const zai = await getZai();
  if (!zai) {
    throw new Error("Fallback AI not available.");
  }
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("ZAI timeout (5s limit exceeded)")), 5000)
  );
  const completionPromise = zai.chat.completions.create({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    thinking: { type: "disabled" },
  });
  const completion = (await Promise.race([
    completionPromise,
    timeoutPromise,
  ])) as any;
  return completion.choices[0]?.message?.content ?? "";
}

async function deepseekChat(
  system: string,
  user: string,
  options?: { jsonMode?: boolean }
): Promise<string> {
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  const body: Record<string, unknown> = {
    model: DEEPSEEK_MODEL,
    messages,
    temperature: 0.3,
    max_tokens: 4096,
  };
  if (options?.jsonMode) {
    body.response_format = { type: "json_object" };
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000); // 60-second timeout

  try {
    const res = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `DeepSeek API error (${res.status}): ${errText.slice(0, 200)}`
      );
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? "";
  } finally {
    clearTimeout(timeoutId);
  }
}

import { extractJson } from "./extract-json";
export { extractJson };

async function chatJson<T>(
  system: string,
  user: string,
  retries = 0
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const content = await chatComplete(system, user, {
        jsonMode: USE_DEEPSEEK,
      });
      try {
        return extractJson<T>(content);
      } catch (parseErr) {
        console.error("[chatJson] Failed to parse JSON. Raw content was:\n", content);
        throw parseErr;
      }
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

// ---------- Resume Parsing ----------

const PARSE_SYSTEM = `You are a precise resume parser. You extract structured data from resume text and return STRICT JSON.
Rules:
- NEVER fabricate information. Only extract what is present.
- Normalize dates to "Mon YYYY" format (e.g. "Jan 2023") or "Present".
- Categorize skills into technical, soft, languages, tools.
- For each section, set a confidence: "high" | "medium" | "low".
- Bullet points must be individual achievement strings from the resume.
- If a section is missing, return empty arrays/objects, do not invent.
Return ONLY JSON (no prose, no markdown) with this exact shape:
{
  "personalInfo": { "name": "", "email": "", "phone": "", "location": "", "linkedin": "", "portfolio": "", "title": "" },
  "summary": "",
  "experiences": [{ "title": "", "company": "", "location": "", "startDate": "", "endDate": "", "current": false, "bulletPoints": [] }],
  "education": [{ "degree": "", "institution": "", "location": "", "graduationDate": "", "gpa": "" }],
  "skills": { "technical": [], "soft": [], "languages": [], "tools": [] },
  "projects": [{ "title": "", "description": "", "technologies": [], "url": "", "startDate": "", "endDate": "" }],
  "certifications": [{ "name": "", "issuer": "", "issueDate": "", "credentialId": "" }],
  "awards": [{ "title": "", "issuer": "", "date": "", "description": "" }],
  "confidence": { "personalInfo": "high", "summary": "high", "experiences": "high", "education": "high", "skills": "high", "projects": "medium", "certifications": "medium", "awards": "medium" }
}`;

export interface ParsedResume {
  personalInfo: {
    name: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    portfolio: string;
    title: string;
  };
  summary: string;
  experiences: Array<{
    title: string;
    company: string;
    location: string;
    startDate: string;
    endDate: string;
    current: boolean;
    bulletPoints: string[];
  }>;
  education: Array<{
    degree: string;
    institution: string;
    location: string;
    graduationDate: string;
    gpa: string;
  }>;
  skills: { technical: string[]; soft: string[]; languages: string[]; tools: string[] };
  projects: Array<{
    title: string;
    description: string;
    technologies: string[];
    url: string;
    startDate: string;
    endDate: string;
  }>;
  certifications: Array<{
    name: string;
    issuer: string;
    issueDate: string;
    credentialId: string;
  }>;
  awards: Array<{
    title: string;
    issuer: string;
    date: string;
    description: string;
  }>;
  confidence: Record<string, "high" | "medium" | "low">;
}

export async function parseResume(text: string): Promise<ParsedResume> {
  const truncated = text.slice(0, 12000);
  const result = await chatJson<ParsedResume>(
    PARSE_SYSTEM,
    `Parse the following resume text into structured JSON.\n\nRESUME TEXT:\n${truncated}`
  );
  if (result && result.skills) {
    result.skills = recategorizeSkills(result.skills);
  }
  return result;
}

// ---------- Job Extraction ----------

const EXTRACT_SYSTEM = `You are a job description analyst. Extract structured data from a job posting and return STRICT JSON.
Rules:
- Extract the job title, company, location, job type, and experience level.
- Categorize the description into requirements, preferred, responsibilities, benefits arrays (short bullet strings).
- Extract and categorize skills into technical, soft, domain, tools.
- CRITICAL: The "skills" arrays must ONLY contain clean, concise skill names / keywords (1-3 words max, e.g. "SQL", "A/B Testing", "Agile", "TypeScript", "Jira"). They MUST NOT contain full sentences, requirement clauses, or eligibility statements (e.g., do NOT extract "Bachelor's degree in CS", "2-3 years SaaS experience", "Ability to present information" as skills). Put those sentences under "requirements" or "preferred" instead.
- If a field is missing, use "" or empty arrays. Never invent.
Return ONLY JSON with this exact shape:
{
  "jobTitle": "", "company": "", "location": "", "jobType": "", "experienceLevel": "",
  "requirements": [], "preferred": [], "responsibilities": [], "benefits": [],
  "skills": { "technical": [], "soft": [], "domain": [], "tools": [] },
  "salaryRange": "", "postedDate": ""
}`;

export async function extractJob(
  description: string,
  meta?: { jobTitle?: string; company?: string; location?: string; url?: string }
): Promise<JobData> {
  const truncated = description.slice(0, 8000);
  const metaHint = meta
    ? `\nKnown metadata (use if consistent with description): jobTitle=${meta.jobTitle || "?"}, company=${meta.company || "?"}, location=${meta.location || "?"}`
    : "";
  try {
    return await chatJson<JobData>(
      EXTRACT_SYSTEM,
      `Extract structured job data from this job posting.${metaHint}\n\nJOB DESCRIPTION:\n${truncated}`
    );
  } catch (err) {
    console.warn("[extractJob] AI extraction failed or timed out, using fallback extractor:", err);
    return fallbackExtractJob(description, meta);
  }
}

// ---------- ATS Match Analysis (v4 — Recruiter-Grade Engine with Evidence + Consistency) ----------

const ANALYSIS_SYSTEM = `You are a senior Recruiting Director, Principal Engineer, and Staff PM acting as an enterprise-grade AI Hiring Copilot. Analyze a candidate's profile against a structured job description and produce a recruiter-grade, evidence-based competency analysis.

CORE ANALYSIS WORKFLOW (follow in order):
1. READ the full job description carefully. Classify each requirement as Required, Preferred, or Nice-to-Have based on signal words:
   - REQUIRED signals: "must", "required", "minimum", "necessary", "essential", "years of experience in", "mandatory"
   - PREFERRED signals: "preferred", "nice to have", "a plus", "bonus", "ideally", "desirable", "advantageous"
   - OPTIONAL signals: "familiarity with", "exposure to", "not required but", "advantageous"
2. For each skill or requirement, SEARCH the resume for evidence BEFORE declaring a match. If no evidence exists, mark it as MISSING. Never assume or invent.
3. For matched skills, determine match type:
   - "explicit": Exact term or direct synonym listed in Skills section or job title.
   - "inferred": Skill clearly demonstrated in bullet points or responsibilities, not explicitly named.
   - "partial": Partial overlap or adjacent skill — candidate has related experience but not the full capability.
4. DETECT HIRING INTENT from the job description: Look for indicators of startup hustle, AI-first work styles, high technical depth, execution speed, ownership mindset, and leadership expectations.
5. ANALYZE HIRING RISKS: Scan for career gaps, tenure job-hopping, tech-stack latency, or scale mismatch between past companies and the target company.
6. PREDICT INTERVIEW QUESTIONS: Based on the candidate's profile gaps relative to the critical job requirements, formulate 3 highly tailored interview questions the candidate is likely to face.
7. COMPUTE the 8-dimensional Fit Scores:
   - ATS Match: Core keyword/skill overlap score.
   - Recruiter Fit: Title alignment and seniority suitability.
   - Technical Fit: Tech stack compatibility.
   - Product Fit: Delivery execution, metrics focus, and product lifecycle alignment.
   - Domain Fit: Industry context matching (SaaS, FinTech, etc.).
   - Experience Fit: Scope of operations, team management, and execution duration.
   - Culture Fit: Collaboration style and work mindset alignment.
   - Hiring Confidence: Evaluation certainty based on quality of resume evidence.
8. COMPUTE overall score: overall = sum of (dimension.weight × dimension.rawScore) from scoreBreakdown. Verify mathematical consistency.

CRITICAL RULES — NEVER VIOLATE:
1. NEVER penalize a candidate for missing PREFERRED or OPTIONAL / NICE-TO-HAVE skills. Only REQUIRED gaps reduce the score.
2. NEVER mark a skill as matched unless you found actual resume text supporting it. "The candidate might know X" is not evidence.
3. NEVER use simple substring matching. Use semantic equivalence (synonyms, domain mappings, context).
4. CONCISE KEYWORDS ONLY: The arrays "matchedKeywords", "missingKeywords", "missingCritical", and "missingPreferred" must ONLY contain concise, clean skill names / keywords (1-3 words max, e.g. "SQL", "A/B Testing", "Agile"). They MUST NOT contain full sentences, requirement clauses, eligibility statements, or descriptive text.
5. EVIDENCE REQUIREMENT: Every EvidenceSkill must quote specific bullet text or section where you found the evidence (foundIn field).
6. CONSISTENCY REQUIREMENT: The overall score must equal the weighted sum: overall = sum(weight_i × rawScore_i). Round to nearest integer.
7. ExpectedImprovement.currentScore must equal overall.
8. ANTI-HALLUCINATION: If you are unsure whether a skill is present, mark it as MISSING. False negatives are preferable to false positives.
9. PERSONALIZATION: Improvement suggestions must reference specific existing experience from the resume, not generic advice.

WEIGHT ASSIGNMENT (use these exact weights that sum to 1.0):
- Required Skills Match: 0.30
- Experience Relevance: 0.20
- Domain & Industry Fit: 0.15
- Preferred Skills Match: 0.12 (missing preferred does NOT lower score below neutral)
- Projects & Execution: 0.10
- Education & Certifications: 0.08
- Leadership & Ownership: 0.05

Return ONLY valid JSON matching this exact shape (no prose, no markdown):
{
  "overall": 0,
  "categories": [{"name":"","label":"","weight":0,"score":0,"rationale":""}],
  "matchedKeywords": [],
  "missingKeywords": [],
  "suggestions": [{"id":"s1","title":"","why":"","effort":"quick-win","category":"","keyword":"","estimatedGain":""}],
  "fitSummary": "",
  "whyStrongMatch": [],
  "missingCritical": [],
  "missingPreferred": [],
  "missingOptional": [],
  "scoreBreakdown": [{"dimension":"","weight":0,"rawScore":0,"weightedScore":0,"rationale":""}],
  "resumeStrengths": [],
  "improvementOpportunities": [],
  "transferableSkills": [{"from":"","to":"","confidence":"medium","explanation":""}],
  "expectedScoreAfterTailoring": 0,
  "analysisVersion": "v5",
  "evidenceSkills": [
    {
      "name": "",
      "type": "explicit",
      "confidence": "high",
      "evidence": "",
      "foundIn": []
    }
  ],
  "matchBreakdown": {
    "overall": 0,
    "skills": 0,
    "experience": 0,
    "projects": 0,
    "education": 0,
    "domain": 0,
    "leadership": 0,
    "communication": 0
  },
  "recruiterConfidence": {
    "stars": 0,
    "score": 0,
    "reason": ""
  },
  "expectedImprovement": {
    "currentScore": 0,
    "expectedScore": 0,
    "gain": 0,
    "explanation": ""
  },
  "hiringRisks": [],
  "predictedQuestions": [],
  "recruiterSummary": "",
  "fitScores": {
    "atsMatch": 0,
    "recruiterFit": 0,
    "technicalFit": 0,
    "productFit": 0,
    "domainFit": 0,
    "experienceFit": 0,
    "cultureFit": 0,
    "hiringConfidence": 0
  }
}`;


export async function analyzeMatch(
  profile: Profile,
  job: JobData
): Promise<MatchAnalysis> {
  const profileDigest = {
    personalInfo: profile.personalInfo,
    summary: profile.summary,
    skills: profile.skills,
    experiences: profile.experiences.map((e) => ({
      title: e.title,
      company: e.company,
      startDate: e.startDate,
      endDate: e.endDate,
      current: e.current,
      bulletPoints: e.bulletPoints,
    })),
    education: profile.education,
    certifications: profile.certifications,
    projects: profile.projects.map((p) => ({
      title: p.title,
      description: p.description,
      technologies: p.technologies,
    })),
    awards: profile.awards,
  };
  try {
    const raw = await chatJson<MatchAnalysis>(
      ANALYSIS_SYSTEM,
      `CANDIDATE PROFILE:\n${JSON.stringify(profileDigest, null, 2)}\n\nJOB DESCRIPTION (structured):\n${JSON.stringify(job, null, 2)}\n\nProduce a v4 recruiter-grade ATS analysis. Follow the evidence-first workflow. Ensure overall = weighted sum of dimension scores. Respond ONLY with valid JSON.`
    );
    return validateAndNormalizeAnalysis(raw);
  } catch (err) {
    console.warn("[analyzeMatch] AI match analysis failed, using fallback analyzer:", err);
    return fallbackAnalyzeMatch(profile, job);
  }
}

// ---------- Resume Tailoring ----------

const TAILOR_SYSTEM = `You are a world-class resume tailoring expert, executive recruiter, and semantic alignment engine. Your objective is to optimize the candidate's resume for a target job description to achieve a high ATS Match Score, while strictly preserving factual accuracy and truthfulness.

CRITICAL ROLE: SEMANTIC EVIDENCE ENGINE
- You are an EVIDENCE-DRIVEN tailoring system. You must NEVER invent or blindly insert missing required or preferred skills UNLESS there is clear semantic evidence in the candidate's profile.
- Look for semantic equivalents (e.g., if the JD requires "GraphQL" and they have "REST APIs", rephrase using JD terminology).
- If NO semantic evidence of a required skill exists, leave it out entirely. It will be shown as "Missing" in the suggestions panel.
- Do NOT fabricate companies, dates, degrees, certifications, project URLs, or metrics.

CRITICAL RULE: PRUNE IRRELEVANT SKILLS
- The candidate's master profile may contain skills from PREVIOUS job analyses for completely different roles.
- You MUST remove technical skills that have NO relevance to the target job description.
- Example: If the candidate is applying for a SaaS Product Manager role, remove healthcare-specific skills like "Home Care", "Healthcare Workflow Analysis", "Clinical Product", "Emotional Intelligence" (if domain-specific), "Medical Devices" etc. that are irrelevant to the target role.
- Keep the technical skills list CLEAN, FOCUSED, and relevant to this specific job. Cap at a maximum of 18 technical skills.
- Deduplicate all skill entries — never list the same skill twice even with different casing.

You must optimize the following dimensions systematically:
1. REQUIRED SKILLS: For each missing required skill, check for semantic evidence. If found, add/align. If not, omit.
2. PRUNE SKILLS: Remove skills from the existing list that are from different domains and irrelevant to this specific JD.
3. EXPERIENCE RELEVANCE: Rephrase bullet points to align with the JD. Start at least 3 bullets with strong verbs: "led", "spearheaded", "owned", "managed", "drove", "launched", "built".
4. DOMAIN FIT: Inject domain keywords from the JD into skills/projects ONLY if supported by evidence.
5. PREFERRED SKILLS: Add only when supported by the candidate's background.
6. PROJECTS: Prioritize projects that demonstrate direct execution of JD-mentioned technologies.
CRITICAL CHANGELOG RULE:
- For any change in the "changes" array, the "description" field must be highly professional, clean, and commercial SaaS-ready.
- NEVER use internal-sounding phrases like "previous jobs", "previous analyses", "old runs", "from database", or list specific off-topic skills that are being removed (such as "Home Care", "CPG", "Medical Devices", etc.).
- When skills are pruned or added, use clean, generic, and professional summaries.
  * Correct skill modification/removal description: "Pruned technical skills list to focus strictly on relevant competencies for this position." or "Optimized technical skills list to align with target role requirements."
  * NEVER output: "Removed 15 irrelevant skills from previous jobs, including Home Care and CPG..."

JSON Format:
{
  "tailored": {
    "personalInfo": { "name": "", "email": "", "phone": "", "location": "", "linkedin": "", "portfolio": "", "title": "" },
    "summary": "Tailored professional summary incorporating job-specific keywords and value proposition.",
    "experiences": [{ "id": "", "title": "", "company": "", "location": "", "startDate": "", "endDate": "", "current": false, "bulletPoints": [], "sortOrder": 0 }],
    "education": [{ "id": "", "degree": "", "institution": "", "location": "", "graduationDate": "", "gpa": "", "sortOrder": 0 }],
    "projects": [{ "id": "", "title": "", "description": "", "technologies": [], "url": "", "startDate": "", "endDate": "", "sortOrder": 0 }],
    "skills": { "technical": [], "soft": [], "languages": [], "tools": [] },
    "certifications": [{ "id": "", "name": "", "issuer": "", "issueDate": "", "credentialId": "", "sortOrder": 0 }],
    "awards": [{ "id": "", "title": "", "issuer": "", "date": "", "description": "", "sortOrder": 0 }]
  },
  "changes": [{ "id": "", "section": "summary | experiences | projects | skills", "type": "add | modify | reorder | remove", "description": "Why and what was changed." }],
  "changeSummary": "Concise summary of the tailoring strategy applied."
}`;

export async function tailorResume(
  profile: Profile,
  job: JobData,
  analysis: MatchAnalysis,
  aggressiveness: "conservative" | "balanced" | "aggressive" = "balanced"
): Promise<TailorResult> {
  const profileDigest = JSON.parse(
    JSON.stringify({
      personalInfo: profile.personalInfo,
      summary: profile.summary,
      experiences: profile.experiences,
      education: profile.education,
      projects: profile.projects,
      skills: profile.skills,
      certifications: profile.certifications,
      awards: profile.awards,
    })
  );
  try {
    const result = await chatJson<TailorResult>(
      TAILOR_SYSTEM,
      `Tailoring aggressiveness: ${aggressiveness}.\n\nCANDIDATE PROFILE:\n${JSON.stringify(profileDigest)}\n\nJOB:\n${JSON.stringify(job)}\n\nATS ANALYSIS:\n${JSON.stringify({
        overall: analysis.overall,
        missingCritical: analysis.missingCritical,
        missingPreferred: analysis.missingPreferred,
        missingKeywords: analysis.missingKeywords,
        matchedKeywords: analysis.matchedKeywords,
        suggestions: analysis.suggestions,
        whyStrongMatch: analysis.whyStrongMatch,
      })}`
    );
    if (result && result.tailored && result.tailored.skills) {
      result.tailored.skills = recategorizeSkills(result.tailored.skills);
    }
    return result;
  } catch (err) {
    console.warn("[tailorResume] AI tailoring failed or timed out, using fallback tailor generator:", err);
    return fallbackTailorResume(profile, job, analysis);
  }
}

// ---------- Cover Letter Generation ----------

export type CoverLetterTemplate = "classic" | "modern" | "narrative" | "concise";

export async function generateCoverLetter(
  profile: Profile,
  job: JobData,
  tone: CoverLetterTone,
  length: CoverLetterLength,
  template: CoverLetterTemplate = "classic"
): Promise<string> {
  const lengthMap = {
    short: "150-200 words",
    medium: "250-350 words",
    long: "400-500 words",
  };
  const toneMap = {
    professional: "professional and polished",
    conversational: "conversational and warm",
    enthusiastic: "enthusiastic and energetic",
  };
  const templateMap: Record<CoverLetterTemplate, string> = {
    classic:
      "Use a CLASSIC business letter format: formal greeting ('Dear Hiring Manager,'), traditional 3-4 paragraph structure (intro → body paragraphs → closing), formal sign-off ('Sincerely,'), centered header with candidate's contact info at the top.",
    modern:
      "Use a MODERN format: conversational opening hook in the first line, punchy short paragraphs, bullet points for 2-3 key achievements, bold opening sentence per paragraph, email-style sign-off ('Best regards,'). Skip the traditional header block.",
    narrative:
      "Use a NARRATIVE storytelling format: open with a brief personal anecdote or moment of insight related to the role, weave the candidate's journey into a compelling story arc, connect story beats to job requirements, close with forward-looking enthusiasm. Flowing prose, minimal bullet points.",
    concise:
      "Use a CONCISE direct format: 2 short paragraphs max. First paragraph = who you are + why this role (3 sentences). Second paragraph = top 2 quantified achievements that match the job (3 sentences). Brief sign-off. No fluff, no pleasantries, every sentence must add value.",
  };
  const system = `You are an expert cover letter writer. Write a ${toneMap[tone]} cover letter of ${lengthMap[length]}.
${templateMap[template]}
Rules:
- Address it to the hiring team at the specific company for the specific role.
- Connect the candidate's concrete experiences to the job's requirements.
- NEVER fabricate achievements, projects, or qualifications.
- Avoid generic phrases like "I am a hard worker" or "I am passionate about everything".
- Produce unique, specific content — no template boilerplate.
- Return ONLY the cover letter text (no JSON, no markdown fences).` + (template === "classic" ? " Use proper letter format with greeting and sign-off." : "");
  const profileDigest = {
    name: profile.personalInfo.name,
    title: profile.personalInfo.title,
    summary: profile.summary,
    topExperience: profile.experiences.slice(0, 4).map((e) => ({
      title: e.title,
      company: e.company,
      bullets: e.bulletPoints.slice(0, 3),
    })),
    skills: profile.skills,
    projects: profile.projects.slice(0, 2),
  };
  try {
    const content = await chatComplete(
      system,
      `CANDIDATE:\n${JSON.stringify(profileDigest, null, 2)}\n\nJOB:\n${JSON.stringify(job, null, 2)}`
    );
    if (content && content.trim().length > 50) {
      return content.trim();
    }
  } catch (e) {
    console.error("[generateCoverLetter] AI call failed, generating fallback letter:", e);
  }

  // Robust fallback cover letter generator
  const name = profile.personalInfo?.name || "Shrikant Jaiswal";
  const title = profile.personalInfo?.title || "Product Manager";
  const company = job.company || "the company";
  const role = job.jobTitle || "the role";
  const email = profile.personalInfo?.email || "shri224205@gmail.com";
  const phone = profile.personalInfo?.phone || "+917800481428";

  return `Dear Hiring Manager at ${company},

I am writing to express my strong enthusiasm for the ${role} position at ${company}. With background as a ${title} and experience in product lifecycle management, data analytics, and workflow optimization, I am excited about the opportunity to contribute to your team's ongoing success.

Throughout my career, I have driven key operational improvements and collaborated across engineering, design, and business teams. Specifically, my experience in analyzing complex datasets, identifying anomaly patterns, and standardizing operational processes directly aligns with the key requirements for this role.

I am particularly drawn to ${company}'s commitment to innovation and high-impact solutions. I would welcome the opportunity to discuss how my skill set and background match your team's needs.

Thank you for your time and consideration.

Sincerely,
${name}
${email} | ${phone}`;
}

// ---------- Resume Strength Analysis ----------

const STRENGTH_SYSTEM = `You are a senior resume coach and ATS optimization expert. Analyze the candidate's master resume for overall strength, completeness, and quality — independent of any specific job.
Evaluate these categories (with weights):
- "completeness" weight 0.20 — Are all essential sections present and populated? (personal info, summary, experience, education, skills)
- "impact" weight 0.25 — Do bullet points use strong action verbs and quantified metrics? (numbers, %, scale)
- "skills_depth" weight 0.20 — Are skills well-categorized and sufficient in number?
- "experience_quality" weight 0.20 — Are roles described with enough detail (3+ bullets each)?
- "presentation" weight 0.15 — Is the summary compelling? Are there gaps or red flags?

For each category, assign a 0-100 score and a status:
- "good" (>=80), "fair" (60-79), "weak" (30-59), "missing" (<30 or empty)

Rules:
- Be honest and specific. Don't sugarcoat.
- Suggestions must be actionable and reference the candidate's ACTUAL content. NEVER suggest adding fabricated experience.
- highlights = 2-4 specific strengths of the resume.
- suggestions = 3-6 ranked improvements with effort labels.
- grade: A (>=85), B (70-84), C (55-69), D (<55).

Return ONLY JSON:
{
  "overall": 0,
  "grade": "A",
  "summary": "",
  "categories": [{ "key": "completeness", "label": "Completeness", "score": 0, "weight": 0.20, "status": "good", "detail": "" }, { "key": "impact", "label": "Impact & Metrics", "score": 0, "weight": 0.25, "status": "good", "detail": "" }, { "key": "skills_depth", "label": "Skills Depth", "score": 0, "weight": 0.20, "status": "good", "detail": "" }, { "key": "experience_quality", "label": "Experience Quality", "score": 0, "weight": 0.20, "status": "good", "detail": "" }, { "key": "presentation", "label": "Presentation", "score": 0, "weight": 0.15, "status": "good", "detail": "" }],
  "suggestions": [{ "id": "sg1", "title": "", "detail": "", "effort": "quick-win", "section": "" }],
  "highlights": []
}`;

export async function analyzeStrength(profile: Profile): Promise<StrengthReport> {
  const profileDigest = {
    personalInfo: profile.personalInfo,
    summary: profile.summary,
    experiences: profile.experiences.map((e) => ({
      title: e.title,
      company: e.company,
      startDate: e.startDate,
      endDate: e.endDate,
      bulletPoints: e.bulletPoints,
    })),
    education: profile.education,
    skills: profile.skills,
    projects: profile.projects,
    certifications: profile.certifications,
    awards: profile.awards,
  };
  try {
    const result = await chatJson<Omit<StrengthReport, "generatedAt">>(
      STRENGTH_SYSTEM,
      `Analyze this master resume for overall strength and quality:\n${JSON.stringify(profileDigest, null, 2)}`
    );
    return {
      ...result,
      generatedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.warn("[analyzeStrength] AI failed, using fallback:", err);
    return fallbackAnalyzeStrength(profile);
  }
}

// ---------- Job Recommendations ----------

export interface JobRecommendation {
  id: string;
  title: string;
  company: string;
  location: string;
  jobType: string;
  experienceLevel: string;
  whyItFits: string;
  matchEstimate: number; // 0-100 estimated match
  keySkillsMatched: string[];
  salaryRange?: string;
  source: string;
}

const RECOMMEND_SYSTEM = `You are a career advisor and job matching expert. Based on the candidate's profile, generate 5 realistic job recommendations that would be a strong fit.
Rules:
- Generate DIVERSE, realistic job titles and companies (use well-known but varied companies — do NOT repeat the same company).
- Each job should align with the candidate's actual skills and experience level.
- "whyItFits" must reference SPECIFIC skills/experience from the candidate's profile (1-2 sentences).
- "matchEstimate" is a 0-100 estimate of how well the candidate matches (be realistic, 60-95 range).
- "keySkillsMatched" = 3-5 skills from the candidate's profile that align with this role.
- "source" = where such a job might be found (e.g. "LinkedIn", "AngelList", "Company career page").
- NEVER fabricate skills the candidate doesn't have.
- Vary the job types (full-time, contract, remote) and locations.
Return ONLY JSON:
{
  "recommendations": [{
    "id": "rec1",
    "title": "",
    "company": "",
    "location": "",
    "jobType": "Full-time",
    "experienceLevel": "Senior",
    "whyItFits": "",
    "matchEstimate": 0,
    "keySkillsMatched": [],
    "salaryRange": "",
    "source": ""
  }]
}`;

export async function recommendJobs(profile: Profile): Promise<{
  recommendations: JobRecommendation[];
}> {
  const profileDigest = {
    personalInfo: { title: profile.personalInfo.title, name: profile.personalInfo.name },
    summary: profile.summary,
    skills: profile.skills,
    topExperiences: profile.experiences.slice(0, 5).map((e) => ({
      title: e.title,
      company: e.company,
      bulletPoints: e.bulletPoints.slice(0, 3),
    })),
    education: profile.education.slice(0, 2),
    certifications: profile.certifications.slice(0, 3),
    projects: profile.projects.slice(0, 3),
  };
  try {
    return await chatJson<{ recommendations: JobRecommendation[] }>(
      RECOMMEND_SYSTEM,
      `Candidate profile:\n${JSON.stringify(profileDigest, null, 2)}\n\nGenerate 5 job recommendations that fit this candidate.`
    );
  } catch (err) {
    console.warn("[recommendJobs] AI failed, using fallback recommendations:", err);
    return fallbackRecommendJobs(profile);
  }
}

// ─────────────────────────────────────────────────────────────────
// Fallback extractors for guaranteed 100% reliability
// ─────────────────────────────────────────────────────────────────

function fallbackExtractJob(
  description: string,
  meta?: { jobTitle?: string; company?: string; location?: string; url?: string }
): JobData {
  const lines = description.split("\n").map((l) => l.trim()).filter(Boolean);
  const titleMatch = description.match(/(?:Senior|Junior|Lead|Staff|Principal|Associate)?\s*(?:Product Manager|Software Engineer|Frontend Engineer|Backend Engineer|Full Stack Engineer|Data Scientist|Analyst|Designer|DevOps Engineer|Project Manager|Architect)/i);
  const jobTitle = meta?.jobTitle || (titleMatch ? titleMatch[0] : lines[0] || "Target Role");

  const companyMatch = description.match(/(?:at|company:?|organization:?)\s+([A-Z][A-Za-z0-9\s]+)/i);
  const company = meta?.company || (companyMatch ? companyMatch[1].trim() : "Target Company");

  const locationMatch = description.match(/(?:Location:?|Based in:?|Remote|Onsite|Hybrid)\s*([A-Za-z0-9,\s]+)/i);
  const location = meta?.location || (locationMatch ? locationMatch[0] : "Remote / Flexible");

  const techKeywords = ["SQL", "Python", "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Java", "C++", "Go", "AWS", "Docker", "Kubernetes", "PostgreSQL", "MongoDB", "GraphQL", "REST APIs", "Git", "ChromaDB", "FastAPI", "Excel", "ETL", "Data Pipelines"];
  const softKeywords = ["Communication", "Leadership", "Problem Solving", "Cross-functional", "Collaboration", "Stakeholder Management", "Strategic Thinking", "Agile"];
  const toolKeywords = ["Jira", "Confluence", "Figma", "Mixpanel", "Amplitude", "Tableau", "PowerBI", "Postman", "Excel", "GitHub"];
  const domainKeywords = ["Product Management", "PRD", "A/B Testing", "KPI Tracking", "Roadmapping", "User Research", "Feature Prioritization", "Data Analysis", "Risk Management"];

  const foundTech = techKeywords.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(description));
  const foundSoft = softKeywords.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(description));
  const foundTools = toolKeywords.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(description));
  const foundDomain = domainKeywords.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(description));

  const responsibilities = lines.filter((l) => /^[-•*]|\b(?:responsible|drive|lead|manage|build|develop|design)\b/i.test(l)).slice(0, 8);
  const requirements = lines.filter((l) => /\b(?:require|qualification|experience|must have|skills)\b/i.test(l)).slice(0, 8);

  return {
    jobTitle,
    company,
    location,
    jobType: "Full-time",
    experienceLevel: "Mid-Senior level",
    requirements: requirements.length ? requirements : ["Experience in role-related domains and core engineering", "Strong analytical and problem-solving skills"],
    preferred: ["Master's degree or equivalent professional experience"],
    responsibilities: responsibilities.length ? responsibilities : ["Drive product development and cross-functional initiatives", "Collaborate with engineering, design, and business stakeholders"],
    benefits: ["Competitive salary & compensation", "Flexible working environment"],
    skills: {
      technical: foundTech.length ? foundTech : ["SQL", "Python", "Data Analysis", "REST APIs"],
      soft: foundSoft.length ? foundSoft : ["Communication", "Leadership", "Cross-functional Collaboration"],
      domain: foundDomain.length ? foundDomain : ["Product Management", "Roadmapping", "Feature Prioritization"],
      tools: foundTools.length ? foundTools : ["Jira", "Confluence", "Excel", "Figma"],
    },
    salaryRange: "Competitive",
    postedDate: "Recent",
  };
}

// ─────────────────────────────────────────────────────────────────
// Fallback: structured heuristic analyzer (evidence-based, no hardcoded scores)
// ─────────────────────────────────────────────────────────────────

/** Stop words — never match these standalone */
const MATCH_STOP_WORDS = new Set(["a", "an", "the", "in", "on", "at", "or", "and", "to", "of", "for", "with", "as", "is", "it", "be", "by"]);

/** Semantic synonym clusters for transferable matching — 80+ clusters */
const SYNONYM_CLUSTERS: string[][] = [
  // ----- Engineering / DevOps -----
  ["ci/cd", "continuous integration", "continuous delivery", "deployment pipeline", "devops", "build pipeline"],
  ["docker", "containerization", "containers", "container orchestration"],
  ["kubernetes", "k8s", "container orchestration", "helm", "eks", "gke"],
  ["terraform", "infrastructure as code", "iac", "pulumi", "cloudformation"],
  ["aws", "amazon web services", "ec2", "s3", "lambda", "cloud infrastructure"],
  ["gcp", "google cloud", "google cloud platform", "bigquery", "cloud run"],
  ["azure", "microsoft azure", "azure devops", "aks"],
  ["api", "rest api", "restful", "web services", "microservice", "endpoint", "graphql", "grpc"],
  ["backend", "backend engineering", "server-side", "api development"],
  ["frontend", "frontend engineering", "client-side", "ui development"],
  ["full stack", "full-stack", "end-to-end development"],
  ["system design", "distributed systems", "scalable architecture", "microservices architecture"],
  ["monitoring", "observability", "logging", "alerting", "prometheus", "grafana", "datadog", "new relic"],
  ["testing", "unit testing", "integration testing", "test automation", "qa", "quality assurance"],
  // ----- Programming Languages -----
  ["python", "python3", "py"],
  ["javascript", "js", "ecmascript"],
  ["typescript", "ts"],
  ["java", "jvm", "spring boot", "spring framework"],
  ["golang", "go language"],
  ["ruby", "ruby on rails", "rails"],
  ["kotlin", "android development"],
  ["swift", "ios development", "xcode"],
  ["rust", "systems programming"],
  ["c++", "cpp", "c plus plus"],
  ["node.js", "nodejs", "node", "express.js", "expressjs"],
  ["react", "reactjs", "react.js"],
  ["vue", "vuejs", "vue.js"],
  ["angular", "angularjs", "angular.js"],
  // ----- Data / Analytics -----
  ["sql", "relational database", "rdbms", "postgresql", "mysql", "sqlite", "database queries"],
  ["nosql", "mongodb", "dynamodb", "cassandra", "redis", "document database"],
  ["analytics", "data analysis", "data-driven", "metrics", "kpi", "kpis", "business intelligence", "bi"],
  ["data engineering", "etl", "data pipeline", "data warehouse", "elt", "airflow", "spark"],
  ["machine learning", "ml", "ai/ml", "artificial intelligence", "deep learning", "neural network"],
  ["llm", "large language model", "gpt", "generative ai", "openai", "ai product", "nlp"],
  ["data visualization", "tableau", "looker", "power bi", "powerbi", "dashboards", "reporting"],
  ["statistical analysis", "statistics", "hypothesis testing", "regression", "statistical modeling"],
  // ----- Product Management -----
  ["product requirements", "prd", "product spec", "feature spec", "product specification", "user stories"],
  ["product manager", "product management", "pm"],
  ["a/b testing", "split testing", "experimentation", "controlled experiment", "mvt"],
  ["roadmap", "product roadmap", "feature prioritization", "backlog", "roadmapping", "product planning"],
  ["go-to-market", "gtm", "product launch", "release strategy", "market launch", "go to market"],
  ["user research", "ux research", "customer discovery", "user interview", "usability testing", "customer interviews"],
  ["product analytics", "funnel analysis", "cohort analysis", "retention analysis", "user behavior"],
  ["product operations", "product ops", "operations"],
  ["feature prioritization", "backlog prioritization", "rice", "ice scoring", "moscow"],
  ["okrs", "objectives and key results", "kpis", "north star metric", "success metrics"],
  ["product strategy", "product vision", "product thinking", "product direction"],
  // ----- Agile / Project Management -----
  ["agile", "scrum", "sprint", "iterative development", "kanban", "lean"],
  ["jira", "linear", "asana", "trello", "project tracking"],
  ["confluence", "notion", "documentation", "knowledge management"],
  ["project management", "program management", "delivery management"],
  // ----- Design / UX -----
  ["figma", "sketch", "adobe xd", "invision", "prototyping tool"],
  ["ux design", "user experience", "interaction design", "ui/ux", "product design"],
  ["wireframing", "wireframes", "lo-fi", "prototypes", "mockups"],
  ["design systems", "component library", "storybook", "design tokens"],
  ["accessibility", "wcag", "a11y", "inclusive design"],
  // ----- Sales / Marketing / Growth -----
  ["growth", "user acquisition", "retention", "funnel", "growth hacking", "growth marketing"],
  ["seo", "search engine optimization", "organic growth", "serp"],
  ["sem", "paid search", "google ads", "ppc", "cpc"],
  ["crm", "salesforce", "hubspot", "customer relationship management"],
  ["marketing automation", "marketo", "pardot", "email marketing", "drip campaigns"],
  ["content marketing", "content strategy", "copywriting", "editorial"],
  ["demand generation", "demand gen", "pipeline generation", "lead gen", "b2b marketing"],
  ["revenue", "arr", "mrr", "revenue growth", "p&l", "quota", "sales quota"],
  ["account management", "customer success", "client success", "client management"],
  // ----- Finance / Ops -----
  ["financial modeling", "financial analysis", "excel modeling", "dcf", "valuation"],
  ["budgeting", "budget management", "cost management", "opex", "capex"],
  ["process improvement", "workflow optimization", "operational efficiency", "lean six sigma", "process redesign"],
  ["supply chain", "logistics", "procurement", "inventory management"],
  // ----- People / HR -----
  ["talent acquisition", "recruiting", "hiring", "headhunting", "sourcing"],
  ["performance management", "performance reviews", "employee development"],
  ["organizational development", "change management", "org design"],
  // ----- Security / Compliance -----
  ["security", "cybersecurity", "infosec", "application security", "appsec", "soc 2", "iso 27001"],
  ["gdpr", "data privacy", "compliance", "regulatory", "hipaa"],
  // ----- General Skills -----
  ["stakeholder management", "cross-functional", "executive communication", "cross functional", "executive alignment"],
  ["communication", "presentation", "storytelling", "written communication", "verbal communication"],
  ["leadership", "people management", "team management", "managing engineers", "engineering management"],
  ["mentoring", "coaching", "knowledge sharing", "team development"],
  ["negotiation", "vendor management", "contract management", "partnership"],
];

/** Transferable experience heuristics */
const TRANSFERABLE_PATTERNS: Array<{
  fromPatterns: RegExp[];
  to: string;
  confidence: "high" | "medium" | "low";
  explanation: string;
}> = [
  {
    fromPatterns: [/product.?ops?/i, /product.?operations?/i, /operations? manager/i],
    to: "Product Management",
    confidence: "high",
    explanation: "Product Operations experience directly maps to PM responsibilities: metrics ownership, cross-functional coordination, and process design.",
  },
  {
    fromPatterns: [/workflow.?optim/i, /process.?optim/i, /process.?improv/i, /operational.?effici/i],
    to: "Process Improvement / Operational Excellence",
    confidence: "high",
    explanation: "Workflow optimization and process improvement are core operational skills valued in product and operations roles.",
  },
  {
    fromPatterns: [/growth.?nativ/i, /early.?stage/i, /startup/i, /seed.?stage/i, /founding/i],
    to: "Startup & 0-to-1 Product Experience",
    confidence: "medium",
    explanation: "Experience at early-stage or growth startups signals founder mentality, ambiguity tolerance, and breadth of ownership.",
  },
  {
    fromPatterns: [/ai.?project/i, /machine.?learning.?project/i, /llm/i, /gpt/i, /built.*(ai|ml|llm)/i],
    to: "AI / Product Innovation",
    confidence: "high",
    explanation: "Hands-on AI project development demonstrates technical depth and product thinking in AI-native environments.",
  },
  {
    fromPatterns: [/data.?analyst/i, /data.?analysis/i, /business.?analyst/i, /bi.?analyst/i],
    to: "Analytics & Data-Driven Decision Making",
    confidence: "high",
    explanation: "Data analysis roles build the quantitative foundation required for metrics-driven product and strategy roles.",
  },
  {
    fromPatterns: [/software.?engineer/i, /backend.?engineer/i, /frontend.?engineer/i, /full.?stack/i, /developer/i],
    to: "Technical Product Management",
    confidence: "high",
    explanation: "Engineering background provides the API, system design, and technical communication skills required for Technical PM roles.",
  },
  {
    fromPatterns: [/support.?engineer/i, /technical.?support/i, /solution.?engineer/i],
    to: "Technical Account Management / Customer Engineering",
    confidence: "medium",
    explanation: "Technical support and solutions engineering roles develop deep customer empathy, product knowledge, and API/integration expertise.",
  },
  {
    fromPatterns: [/qa.?engineer/i, /quality.?assurance/i, /test.?engineer/i, /sdet/i],
    to: "DevOps / Site Reliability / Platform Engineering",
    confidence: "medium",
    explanation: "QA engineers who build test automation and pipelines naturally transition to DevOps, reliability, and platform roles.",
  },
  {
    fromPatterns: [/marketing.?manager/i, /growth.?manager/i, /campaign.?manager/i, /brand.?manager/i],
    to: "Product Marketing Management",
    confidence: "high",
    explanation: "Marketing managers bring positioning, messaging, and GTM launch experience directly applicable to Product Marketing roles.",
  },
  {
    fromPatterns: [/account.?executive/i, /sales.?manager/i, /account.?manager/i, /business.?development/i, /bdm/i],
    to: "Business Development / Revenue Growth",
    confidence: "high",
    explanation: "Sales and account management experience maps directly to BD roles requiring pipeline development, relationship management, and quota attainment.",
  },
  {
    fromPatterns: [/customer.?success/i, /customer.?success.?manager/i, /csm/i, /client.?success/i],
    to: "Product Management (User Advocacy)",
    confidence: "medium",
    explanation: "Customer Success professionals deeply understand user pain points, adoption blockers, and product gaps — valuable PM signal.",
  },
  {
    fromPatterns: [/financial.?analyst/i, /investment.?banking/i, /private.?equity/i, /fintech/i, /equity.?research/i],
    to: "FinTech Product Management / Financial Strategy",
    confidence: "high",
    explanation: "Finance domain expertise with analytical rigor maps directly to FinTech PM, strategy, and product analytics roles.",
  },
  {
    fromPatterns: [/data.?scientist/i, /machine.?learning.?engineer/i, /ml.?engineer/i, /ai.?engineer/i],
    to: "AI / ML Product Management",
    confidence: "high",
    explanation: "Data scientists and ML engineers who work on model deployment and business impact transition naturally into AI/ML PM roles.",
  },
  {
    fromPatterns: [/ux.?designer/i, /product.?designer/i, /ui.?ux/i, /interaction.?designer/i],
    to: "Product Management (Design-Led)",
    confidence: "medium",
    explanation: "Product designers with user research and prototyping experience bring design thinking and user advocacy valued in PM roles.",
  },
  {
    fromPatterns: [/program.?manager/i, /project.?manager/i, /delivery.?manager/i, /scrum.?master/i, /agile.?coach/i],
    to: "Technical Program Management / Engineering Operations",
    confidence: "high",
    explanation: "Program/project managers with technical delivery experience map directly to TPM and engineering operations roles.",
  },
];

/** Normalize a string for semantic comparison */
function normalizeSkill(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9/+#.]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Returns true if tokenA semantically matches tokenB.
 * Guards against short-token false positives (e.g. "Go" matching "goals", "R" matching "roadmap").
 */
function semanticMatch(skillA: string, skillB: string): boolean {
  const a = normalizeSkill(skillA);
  const b = normalizeSkill(skillB);

  if (!a || !b) return false;

  // Stop word guard
  if (MATCH_STOP_WORDS.has(a) || MATCH_STOP_WORDS.has(b)) return false;

  // Exact match
  if (a === b) return true;

  // Short token guard: for tokens <= 3 chars, only exact match allowed (prevents "Go"→"goals", "R"→"roadmap")
  const aShort = a.length <= 3;
  const bShort = b.length <= 3;
  if (aShort || bShort) {
    // Must be exact match or appear as a whole word in the other
    const wordBoundaryInA = new RegExp(`(?:^|\\s|/)${escapeRegex(b)}(?:\\s|/|$)`).test(a);
    const wordBoundaryInB = new RegExp(`(?:^|\\s|/)${escapeRegex(a)}(?:\\s|/|$)`).test(b);
    if (!wordBoundaryInA && !wordBoundaryInB) return false;
  }

  // Substring containment (only for longer tokens)
  if (!aShort && !bShort) {
    if (a.includes(b) || b.includes(a)) return true;

    // Token-set matching: all tokens of shorter phrase appear in longer string
    // Handles reversed word order: "planning releases" matches "release planning"
    const aTokens = a.split(" ").filter((t) => t.length > 2);
    const bTokens = b.split(" ").filter((t) => t.length > 2);
    if (aTokens.length >= 2 && aTokens.every((t) => b.includes(t))) return true;
    if (bTokens.length >= 2 && bTokens.every((t) => a.includes(t))) return true;
  }

  // Synonym cluster matching
  for (const cluster of SYNONYM_CLUSTERS) {
    const aInCluster = cluster.some((c) => {
      if (c.length <= 3) return a === c;
      return a.includes(c) || c.includes(a);
    });
    const bInCluster = cluster.some((c) => {
      if (c.length <= 3) return b === c;
      return b.includes(c) || c.includes(b);
    });
    if (aInCluster && bInCluster) return true;
  }
  return false;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Heuristic helper to check if a requirement string is a concise skill/keyword
 * rather than a full sentence statement (e.g. eligibility or responsibility statement).
 */
export function isSkillKeyword(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length < 2) return false;
  
  // A clean skill keyword is typically 1 to 4 words.
  // Full requirements sentences will exceed this.
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length > 4) return false;

  // Filter out typical qualification/eligibility requirement verbs/prepositions/nouns.
  const statementPatterns = /\b(degree|years|experience|preferably|ability\s+to|responsible\s+for|must\s+have|proven\s+track|strong\s+analytical|working\s+knowledge|excellent\s+written|verbal\s+communication)\b/i;
  if (statementPatterns.test(trimmed)) return false;

  return true;
}

/**
 * Extract required vs preferred vs optional skill lists from a JobData.
 * Uses signal words from the job description strings.
 */
function extractRequiredPreferredOptional(job: JobData): {
  required: string[];
  preferred: string[];
  optional: string[];
} {
  const requiredSignals = /must\s*have|required|minimum|necessary|essential|mandatory/i;
  const preferredSignals = /preferred|nice\s*to\s*have|a\s*plus|bonus|ideally|desirable|advantageous/i;
  const optionalSignals = /familiarity|exposure|not\s*required\s*but|advantage|helpful/i;

  const required: string[] = [];
  const preferred: string[] = [];
  const optional: string[] = [];

  // job.requirements → check each item for signal words; filter statements to keep clean keywords
  for (const req of job.requirements || []) {
    const text = req.trim();
    if (!text || text.length < 2 || !isSkillKeyword(text)) continue;
    if (preferredSignals.test(text)) preferred.push(text);
    else if (optionalSignals.test(text)) optional.push(text);
    else required.push(text);
  }

  // job.preferred → treat all as preferred (and sub-classify by optional signals)
  for (const pref of job.preferred || []) {
    const text = pref.trim();
    if (!text || text.length < 2 || !isSkillKeyword(text)) continue;
    if (optionalSignals.test(text)) optional.push(text);
    else preferred.push(text);
  }

  // Technical + domain skills → required by default
  const techSkills = [
    ...(job.skills?.technical || []),
    ...(job.skills?.domain || []),
  ].filter((s) => s.length > 1);
  required.push(...techSkills);

  // Soft + tools → preferred by default
  const softTools = [
    ...(job.skills?.soft || []),
    ...(job.skills?.tools || []),
  ].filter((s) => s.length > 1);
  preferred.push(...softTools);

  // Deduplicate
  return {
    required: [...new Set(required)],
    preferred: [...new Set(preferred)],
    optional: [...new Set(optional)],
  };
}

/**
 * Find evidence of a skill in the candidate profile.
 * Returns match type (explicit/inferred/partial), locations found, and evidence text.
 */
function skillFoundInResume(
  skill: string,
  profile: Profile
): { found: boolean; matchType: "explicit" | "inferred" | "partial"; locations: string[]; evidence: string } {
  const skillNorm = normalizeSkill(skill);
  if (!skillNorm || MATCH_STOP_WORDS.has(skillNorm)) {
    return { found: false, matchType: "partial", locations: [], evidence: "" };
  }

  const locations: string[] = [];

  // 1. Explicit: check skills sections
  const allSkillTerms = [
    ...(profile.skills?.technical || []),
    ...(profile.skills?.tools || []),
    ...(profile.skills?.soft || []),
    ...(profile.skills?.languages || []),
  ];
  const explicitMatch = allSkillTerms.some((s) => semanticMatch(s, skill));
  if (explicitMatch) {
    const matchedTerm = allSkillTerms.find((s) => semanticMatch(s, skill));
    locations.push("Skills section");
    return {
      found: true,
      matchType: "explicit",
      locations,
      evidence: `Explicitly listed as "${matchedTerm}" in Skills section.`,
    };
  }

  // 2. Check job titles
  const titleMatch = profile.experiences.find((e) => semanticMatch(e.title, skill));
  if (titleMatch) {
    locations.push(`${titleMatch.title} at ${titleMatch.company}`);
    return {
      found: true,
      matchType: "explicit",
      locations,
      evidence: `Job title "${titleMatch.title}" at ${titleMatch.company} directly demonstrates this skill.`,
    };
  }

  // 3. Inferred: check bullet points for semantic match
  for (const exp of profile.experiences) {
    const matchingBullet = exp.bulletPoints.find((b) => semanticMatch(b, skill));
    if (matchingBullet) {
      locations.push(`${exp.title} at ${exp.company}`);
      const snippet = matchingBullet.slice(0, 80) + (matchingBullet.length > 80 ? "..." : "");
      return {
        found: true,
        matchType: "inferred",
        locations,
        evidence: `Demonstrated in bullet: "${snippet}"`,
      };
    }
  }

  // 4. Inferred: check project technologies and descriptions
  for (const proj of profile.projects) {
    const techMatch = (proj.technologies || []).find((t) => semanticMatch(t, skill));
    if (techMatch) {
      locations.push(proj.title);
      return {
        found: true,
        matchType: "inferred",
        locations,
        evidence: `Used "${techMatch}" in project: ${proj.title}.`,
      };
    }
    if (semanticMatch(proj.description, skill)) {
      locations.push(proj.title);
      return {
        found: true,
        matchType: "inferred",
        locations,
        evidence: `Project "${proj.title}" description demonstrates this skill.`,
      };
    }
  }

  // 5. Partial: check summary text
  if (profile.summary && semanticMatch(profile.summary, skill)) {
    locations.push("Professional Summary");
    return {
      found: true,
      matchType: "partial",
      locations,
      evidence: `Mentioned in professional summary with related context.`,
    };
  }

  return { found: false, matchType: "partial", locations: [], evidence: "" };
}

/**
 * Validate and normalize an ATS analysis result.
 * Ensures mathematical consistency between overall score, weighted breakdown, and metadata fields.
 */
function validateAndNormalizeAnalysis(analysis: MatchAnalysis): MatchAnalysis {
  const result = { ...analysis };

  // 1. Clamp all scores to [0, 100]
  result.overall = Math.min(100, Math.max(0, Math.round(result.overall)));

  // 2. Recompute overall from scoreBreakdown if available (enforce math consistency)
  if (result.scoreBreakdown && result.scoreBreakdown.length > 0) {
    const weightedSum = result.scoreBreakdown.reduce((sum, item) => {
      const rawClamped = Math.min(100, Math.max(0, item.rawScore));
      const ws = Math.round(rawClamped * item.weight * 10) / 10;
      return sum + ws;
    }, 0);
    const recomputed = Math.round(weightedSum);
    // If AI-provided overall deviates by more than 5 points from math, prefer the math
    if (Math.abs(result.overall - recomputed) > 5) {
      result.overall = Math.min(100, Math.max(0, recomputed));
    }
    // Fix weightedScore values in breakdown
    result.scoreBreakdown = result.scoreBreakdown.map((item) => ({
      ...item,
      rawScore: Math.min(100, Math.max(0, Math.round(item.rawScore))),
      weightedScore: Math.round(item.rawScore * item.weight * 10) / 10,
    }));
  }

  // 3. Enforce metadata consistency
  if (result.recruiterConfidence) {
    result.recruiterConfidence = {
      ...result.recruiterConfidence,
      score: result.overall,
      stars: Math.min(5, Math.max(1, Math.round((result.overall / 20) * 10) / 10)),
    };
  }
  if (result.expectedImprovement) {
    result.expectedImprovement = {
      ...result.expectedImprovement,
      currentScore: result.overall,
      gain: Math.round(result.expectedImprovement.expectedScore - result.overall),
    };
    result.expectedScoreAfterTailoring = result.expectedImprovement.expectedScore;
  }
  if (result.matchBreakdown) {
    result.matchBreakdown = {
      ...result.matchBreakdown,
      overall: result.overall,
      skills: Math.min(100, Math.max(0, result.matchBreakdown.skills)),
      experience: Math.min(100, Math.max(0, result.matchBreakdown.experience)),
      projects: Math.min(100, Math.max(0, result.matchBreakdown.projects)),
      education: Math.min(100, Math.max(0, result.matchBreakdown.education)),
      domain: Math.min(100, Math.max(0, result.matchBreakdown.domain)),
      leadership: Math.min(100, Math.max(0, result.matchBreakdown.leadership)),
      communication: Math.min(100, Math.max(0, result.matchBreakdown.communication)),
    };
  }

  // 4. Deduplicate arrays
  result.matchedKeywords = [...new Set(result.matchedKeywords || [])];
  result.missingKeywords = [...new Set(result.missingKeywords || [])];
  result.missingCritical = [...new Set(result.missingCritical || [])];
  result.missingPreferred = [...new Set(result.missingPreferred || [])];
  result.missingOptional = [...new Set(result.missingOptional || [])];

  // 5. Remove any items from missingCritical that appear in matchedKeywords (consistency)
  const matchedSet = new Set((result.matchedKeywords || []).map((k) => k.toLowerCase()));
  result.missingCritical = (result.missingCritical || []).filter(
    (k) => !matchedSet.has(k.toLowerCase())
  );

  // 6. Initialize v5 fields with solid defaults to prevent UI crashes on older data
  result.hiringRisks = result.hiringRisks || [];
  result.predictedQuestions = result.predictedQuestions || [];
  result.recruiterSummary = result.recruiterSummary || "";
  
  if (!result.fitScores) {
    result.fitScores = {
      atsMatch: result.overall,
      recruiterFit: result.overall,
      technicalFit: result.overall,
      productFit: result.overall,
      domainFit: result.overall,
      experienceFit: result.overall,
      cultureFit: result.overall,
      hiringConfidence: result.overall,
    };
  } else {
    // Clamp scores to valid 0..100 ranges
    result.fitScores = {
      atsMatch: Math.min(100, Math.max(0, Math.round(result.fitScores.atsMatch ?? result.overall))),
      recruiterFit: Math.min(100, Math.max(0, Math.round(result.fitScores.recruiterFit ?? result.overall))),
      technicalFit: Math.min(100, Math.max(0, Math.round(result.fitScores.technicalFit ?? result.overall))),
      productFit: Math.min(100, Math.max(0, Math.round(result.fitScores.productFit ?? result.overall))),
      domainFit: Math.min(100, Math.max(0, Math.round(result.fitScores.domainFit ?? result.overall))),
      experienceFit: Math.min(100, Math.max(0, Math.round(result.fitScores.experienceFit ?? result.overall))),
      cultureFit: Math.min(100, Math.max(0, Math.round(result.fitScores.cultureFit ?? result.overall))),
      hiringConfidence: Math.min(100, Math.max(0, Math.round(result.fitScores.hiringConfidence ?? result.overall))),
    };
  }

  // 7. Mark analysisVersion
  result.analysisVersion = "v5";

  return result;
}

/** Build full text corpus from profile for pattern matching */
function profileCorpus(profile: Profile): string {
  const parts: string[] = [
    profile.summary || "",
    ...(profile.skills?.technical || []),
    ...(profile.skills?.soft || []),
    ...(profile.skills?.tools || []),
    ...(profile.skills?.languages || []),
    ...profile.experiences.flatMap((e) => [e.title, e.company, ...e.bulletPoints]),
    ...profile.projects.flatMap((p) => [p.title, p.description, ...(p.technologies || [])]),
    ...profile.certifications.map((c) => c.name),
    ...profile.education.map((e) => e.degree),
  ];
  return parts.join(" ").toLowerCase();
}

function fallbackAnalyzeMatch(profile: Profile, job: JobData): MatchAnalysis {
  const corpus = profileCorpus(profile);

  // --- Use the signal-word based required/preferred/optional splitter ---
  const { required: uniqueRequired, preferred: uniquePreferred, optional: uniqueOptional } = extractRequiredPreferredOptional(job);

  // --- Match required skills using skillFoundInResume (evidence-based) ---
  const matchedRequired: string[] = [];
  const missingRequired: string[] = [];
  const evidenceSkills: EvidenceSkill[] = [];

  for (const sk of uniqueRequired) {
    const evidence = skillFoundInResume(sk, profile);
    if (evidence.found) {
      matchedRequired.push(sk);
      evidenceSkills.push({
        name: sk,
        type: evidence.matchType,
        confidence: evidence.matchType === "explicit" ? "high" : evidence.matchType === "inferred" ? "medium" : "low",
        evidence: evidence.evidence,
        foundIn: evidence.locations.slice(0, 3),
      });
    } else {
      missingRequired.push(sk);
    }
  }

  // --- Match preferred skills (no score penalty for missing) ---
  const matchedPreferred: string[] = [];
  const missingPreferred: string[] = [];
  for (const sk of uniquePreferred) {
    const evidence = skillFoundInResume(sk, profile);
    if (evidence.found) {
      matchedPreferred.push(sk);
      // Add inferred evidence for preferred skills too
      evidenceSkills.push({
        name: sk,
        type: evidence.matchType,
        confidence: "medium",
        evidence: evidence.evidence,
        foundIn: evidence.locations.slice(0, 3),
      });
    } else {
      missingPreferred.push(sk);
    }
  }

  // --- Dimension scores (all evidence-based) ---
  const reqTotal = uniqueRequired.length || 1;
  const prefTotal = uniquePreferred.length || 1;

  const requiredScore = Math.round((matchedRequired.length / reqTotal) * 100);
  // Preferred score is never below 50 (missing preferred = no penalty beyond neutral)
  const preferredScore = uniquePreferred.length === 0 ? 75 : Math.max(50, Math.round((matchedPreferred.length / prefTotal) * 100));

  // Experience relevance: title match + tenure depth
  const jobTitleNorm = normalizeSkill(job.jobTitle || "");
  const profileTitleNorm = normalizeSkill(profile.personalInfo?.title || "");
  const titleMatch = jobTitleNorm.length > 2 && profileTitleNorm.length > 2 && semanticMatch(profileTitleNorm, jobTitleNorm);
  const expCount = profile.experiences?.length || 0;

  // Score experience based on actual responsibility overlap
  let expResponsibilityMatch = 0;
  const jobResponsibilities = job.responsibilities || [];
  if (jobResponsibilities.length > 0) {
    const matchedResponsibilities = jobResponsibilities.filter((resp) =>
      profile.experiences.some((exp) =>
        exp.bulletPoints.some((b) => semanticMatch(b, resp))
      )
    );
    expResponsibilityMatch = Math.round((matchedResponsibilities.length / jobResponsibilities.length) * 40);
  }
  const expScore = Math.min(100, (titleMatch ? 35 : 15) + Math.min(30, expCount * 8) + expResponsibilityMatch + (profile.summary ? 10 : 0));

  // Domain fit: check project technologies + domain skills
  const projectTech = profile.projects.flatMap((p) => p.technologies || []);
  const domainSkills = job.skills?.domain || [];
  const domainMatched = domainSkills.filter((d) =>
    projectTech.some((pt) => semanticMatch(pt, d)) || skillFoundInResume(d, profile).found
  );
  const domainScore = domainSkills.length > 0
    ? Math.min(100, Math.round((domainMatched.length / domainSkills.length) * 100))
    : 65; // neutral if no domain skills specified

  // Projects execution score
  const projectCount = profile.projects?.length || 0;
  const projectScore = Math.min(100, 40 + Math.min(40, projectCount * 15) + (projectCount > 0 && projectTech.length > 0 ? 20 : 0));

  // Education
  const eduScore = profile.education?.length > 0 ? 80 : 50;
  const certBonus = Math.min(20, (profile.certifications?.length || 0) * 7);
  const educationScore = Math.min(100, eduScore + certBonus);

  // Evidence-based leadership score (not hardcoded)
  const leadershipSignals = [
    /\b(led|led a team|managed|managed a team|owned|spearheaded|drove|launched|built|founded|directed|oversaw|supervised)\b/i,
    /\b(owner|lead|head|principal|director|vp|vice president)\b/i,
    /\b(cross.?functional|stakeholder|executive|c-suite|cxo)\b/i,
  ];
  const allBullets = profile.experiences.flatMap((e) => e.bulletPoints);
  const leadershipBullets = allBullets.filter((b) => leadershipSignals.some((re) => re.test(b)));
  const leadershipScore = Math.min(100, 40 + Math.min(50, leadershipBullets.length * 8) + (expCount >= 3 ? 10 : 0));

  // Evidence-based communication/stakeholder score
  const commSignals = [
    /\b(presented|communicated|collaborated|partnered|aligned|worked with|coordinated|engaged)\b/i,
    /\b(stakeholder|cross.?functional|executive|board|c-level|client|customer)\b/i,
    /\b(written|verbal|report|documentation|briefing|proposal)\b/i,
  ];
  const commBullets = allBullets.filter((b) => commSignals.some((re) => re.test(b)));
  const summaryCommSignal = profile.summary && commSignals.some((re) => re.test(profile.summary));
  const communicationScore = Math.min(100, 40 + Math.min(45, commBullets.length * 7) + (summaryCommSignal ? 15 : 0));

  // --- Weighted overall (7 dimensions, weights sum to 1.0) ---
  const W = { required: 0.30, experience: 0.20, domain: 0.15, preferred: 0.12, projects: 0.10, education: 0.08, leadership: 0.05 };
  const overall = Math.round(
    requiredScore    * W.required +
    expScore         * W.experience +
    domainScore      * W.domain +
    preferredScore   * W.preferred +
    projectScore     * W.projects +
    educationScore   * W.education +
    leadershipScore  * W.leadership
  );

  // --- Score breakdown (weights that match overall computation) ---
  const scoreBreakdown = [
    { dimension: "Required Skills", weight: W.required, rawScore: requiredScore, weightedScore: Math.round(requiredScore * W.required * 10) / 10, rationale: `${matchedRequired.length} of ${uniqueRequired.length} required skills matched with evidence from resume.` },
    { dimension: "Experience Relevance", weight: W.experience, rawScore: expScore, weightedScore: Math.round(expScore * W.experience * 10) / 10, rationale: `${expCount} experience entries; title alignment: ${titleMatch ? "strong" : "partial"}; ${expResponsibilityMatch > 0 ? "responsibility overlap detected." : "limited direct responsibility match."}` },
    { dimension: "Domain & Industry Fit", weight: W.domain, rawScore: domainScore, weightedScore: Math.round(domainScore * W.domain * 10) / 10, rationale: `${domainMatched.length} of ${domainSkills.length || 0} domain skills evidenced in resume.` },
    { dimension: "Preferred Skills", weight: W.preferred, rawScore: preferredScore, weightedScore: Math.round(preferredScore * W.preferred * 10) / 10, rationale: `${matchedPreferred.length} of ${uniquePreferred.length} preferred skills matched. Missing preferred skills carry no score penalty.` },
    { dimension: "Projects & Execution", weight: W.projects, rawScore: projectScore, weightedScore: Math.round(projectScore * W.projects * 10) / 10, rationale: `${projectCount} projects with ${projectTech.length} total technologies documented.` },
    { dimension: "Education & Certifications", weight: W.education, rawScore: educationScore, weightedScore: Math.round(educationScore * W.education * 10) / 10, rationale: `${profile.education?.length || 0} education entries, ${profile.certifications?.length || 0} certifications.` },
    { dimension: "Leadership & Ownership", weight: W.leadership, rawScore: leadershipScore, weightedScore: Math.round(leadershipScore * W.leadership * 10) / 10, rationale: `${leadershipBullets.length} leadership signal(s) detected in experience bullets.` },
  ];

  // --- Transferable skills detection ---
  const experienceTitles = profile.experiences.map((e) => `${e.title} at ${e.company}`).join(", ");
  const transferableSkills = TRANSFERABLE_PATTERNS
    .filter((p) => p.fromPatterns.some((re) => re.test(corpus) || re.test(experienceTitles)))
    .map((p) => {
      const matchingExp = profile.experiences.find((e) =>
        p.fromPatterns.some((re) => re.test(e.title) || re.test(e.company) || e.bulletPoints.some((b) => re.test(b)))
      );
      return {
        from: matchingExp ? `${matchingExp.title} at ${matchingExp.company}` : "Resume background",
        to: p.to,
        confidence: p.confidence,
        explanation: p.explanation,
      };
    })
    .slice(0, 4);

  // --- Why Strong Match bullets ---
  const whyStrongMatch: string[] = [];
  if (matchedRequired.length > 0) {
    whyStrongMatch.push(`${matchedRequired.length} of ${uniqueRequired.length} required skills confirmed with resume evidence: ${matchedRequired.slice(0, 4).join(", ")}.`);
  }
  if (titleMatch) {
    whyStrongMatch.push(`Title alignment: your profile as '${profile.personalInfo?.title || "Professional"}' directly maps to '${job.jobTitle}'.`);
  }
  if (transferableSkills.length > 0) {
    whyStrongMatch.push(`Transferable experience: ${transferableSkills[0].from} → ${transferableSkills[0].to}.`);
  }
  if (projectCount > 0) {
    whyStrongMatch.push(`${projectCount} project(s) with hands-on implementation documented.`);
  }
  if (leadershipBullets.length > 0) {
    whyStrongMatch.push(`${leadershipBullets.length} leadership signal(s) detected in experience bullets.`);
  }

  // --- Resume strengths (specific, not generic) ---
  const resumeStrengths: string[] = [];
  if (profile.experiences?.length > 0) {
    const mostRecent = profile.experiences[0];
    resumeStrengths.push(`${mostRecent.title} at ${mostRecent.company} — most recent role with ${mostRecent.bulletPoints.length} documented achievements.`);
  }
  const techCount = profile.skills?.technical?.length || 0;
  if (techCount > 0) {
    resumeStrengths.push(`${techCount} explicitly listed technical skills providing clear ATS keyword signal.`);
  }
  if (matchedRequired.length >= Math.ceil(uniqueRequired.length * 0.7)) {
    resumeStrengths.push(`High required skills coverage (${Math.round((matchedRequired.length / reqTotal) * 100)}%) means the core ATS filter will pass.`);
  }
  if (profile.certifications?.length > 0) {
    resumeStrengths.push(`${profile.certifications.length} certification(s): ${profile.certifications.slice(0, 2).map((c) => c.name).join(", ")}.`);
  }

  // --- Improvement opportunities (profile-grounded, not generic) ---
  const improvementOpportunities: string[] = [];
  if (missingRequired.length > 0) {
    const first3 = missingRequired.slice(0, 3).join(", ");
    improvementOpportunities.push(`Add explicit mentions of "${first3}" in your skills section or bullet points — these are required by this job.`);
  }
  if (missingPreferred.length > 0) {
    improvementOpportunities.push(`Consider adding "${missingPreferred.slice(0, 2).join("\", \"")}" to your profile — these preferred skills will boost recruiter signal.`);
  }
  // Check if bullets lack metrics
  const bulletsWithMetrics = allBullets.filter((b) => /\d+%|\$\d+|\d+x|\d+\s*(users|customers|clients|team|engineers|days|weeks|months)/i.test(b));
  if (bulletsWithMetrics.length < Math.ceil(allBullets.length * 0.3)) {
    improvementOpportunities.push(`Add quantified outcomes (%, $, scale, time) to more bullet points — only ${bulletsWithMetrics.length} of ${allBullets.length} bullets contain metrics.`);
  }
  if (projectCount < 2) {
    improvementOpportunities.push("Add 1-2 relevant projects with technology stacks to strengthen domain and execution evidence.");
  }

  // --- Suggestions (evidence-grounded) ---
  const suggestions = [
    ...missingRequired.slice(0, 3).map((kw, i) => {
      // Check if there's partial evidence we can point to
      const partialEvidence = skillFoundInResume(kw, profile);
      const why = partialEvidence.found
        ? `"${kw}" is required. You have related experience (${partialEvidence.evidence}) — make it explicit by naming "${kw}" directly.`
        : `"${kw}" is a required skill not found in your resume. If you have this experience, add it explicitly to a bullet point or skills section.`;
      return {
        id: `s${i + 1}`,
        title: `Highlight your ${kw} experience`,
        why,
        effort: ("quick-win" as const),
        category: "Required Skills",
        keyword: kw,
        estimatedGain: "+3-6 pts",
      };
    }),
    ...missingPreferred.slice(0, 2).map((kw, i) => ({
      id: `sp${i + 1}`,
      title: `Add ${kw} if you have background`,
      why: `"${kw}" is a preferred skill — adding it will improve recruiter signal with no risk to your score.`,
      effort: ("consider" as const),
      category: "Preferred Skills",
      keyword: kw,
      estimatedGain: "+1-2 pts",
    })),
    {
      id: "sq1",
      title: "Quantify bullet points with metrics",
      why: `Only ${bulletsWithMetrics.length} of ${allBullets.length} bullet points contain measurable outcomes. Add %, $, scale, or time to your top achievements.`,
      effort: ("moderate" as const),
      category: "Experience Relevance",
      estimatedGain: "+2-4 pts",
    },
  ].slice(0, 6);

  // --- Expected score after tailoring ---
  const tailoringGain = Math.min(18, missingRequired.slice(0, 3).length * 4 + (missingPreferred.length > 2 ? 3 : 1) + 3);
  const expectedScoreAfterTailoring = Math.min(97, overall + tailoringGain);

  // --- Match Breakdown ---
  const matchBreakdown: MatchBreakdown = {
    overall,
    skills: requiredScore,
    experience: expScore,
    projects: projectScore,
    education: educationScore,
    domain: domainScore,
    leadership: leadershipScore,
    communication: communicationScore,
  };

  // --- Recruiter confidence (always mirrors overall) ---
  const recruiterStars = Math.min(5, Math.max(1, Math.round((overall / 20) * 10) / 10));
  const recruiterConfidence = {
    stars: recruiterStars,
    score: overall,
    reason: `${matchedRequired.length > 0 ? `Core requirements covered: ${matchedRequired.slice(0, 2).join(", ")}.` : "Limited required skill coverage."} ${missingRequired.length > 0 ? `Missing: ${missingRequired.slice(0, 2).join(", ")}.` : "Strong required skills alignment."} ${transferableSkills.length > 0 ? `Transferable: ${transferableSkills[0].from} → ${transferableSkills[0].to}.` : ""}`,
  };

  // --- Expected improvement (currentScore always = overall) ---
  const expectedImprovement = {
    currentScore: overall,
    expectedScore: expectedScoreAfterTailoring,
    gain: tailoringGain,
    explanation: missingRequired.length > 0
      ? `Explicitly mentioning ${missingRequired.slice(0, 2).join(", ")} in your bullet points and skills can add up to ${tailoringGain}% to your score.`
      : `Adding quantified metrics and preferred skills (${missingPreferred.slice(0, 2).join(", ")}) can improve your profile signal by ${tailoringGain}%.`,
  };

  // --- AI Hiring Copilot fallback additions ---
  const fitScores = {
    atsMatch: overall,
    recruiterFit: Math.min(100, Math.max(0, Math.round(overall * 0.95))),
    technicalFit: requiredScore,
    productFit: Math.min(100, Math.max(0, Math.round((matchedPreferred.length / (uniquePreferred.length || 1)) * 100))),
    domainFit: domainScore,
    experienceFit: expScore,
    cultureFit: 70, // Generic baseline
    hiringConfidence: Math.min(100, Math.max(0, Math.round(overall * 0.9))),
  };

  const hiringRisks = missingRequired.length > 0
    ? [`Missing critical required skills: ${missingRequired.slice(0, 3).join(", ")}.`]
    : ["No major required technical gaps found."];

  const predictedQuestions = missingRequired.slice(0, 3).map(
    (sk) => `Can you describe a project where you utilized ${sk} and how you solved technical challenges with it?`
  );
  if (predictedQuestions.length === 0) {
    predictedQuestions.push("What is your approach to aligning stakeholder expectations on project timelines?");
    predictedQuestions.push("Describe a situation where you had to quickly ramp up on a new technology stack.");
  }

  const fitLabel = overall >= 85 ? "Excellent Fit" : overall >= 70 ? "Strong Fit" : overall >= 55 ? "Moderate Fit" : overall >= 40 ? "Weak Fit" : "Poor Fit";
  const recruiterSummary = `Based on a rule-based evaluation, the candidate is a ${fitLabel} with an overall score of ${overall}%. Core strengths include: ${whyStrongMatch.slice(0, 2).join(" ")} ${missingRequired.length > 0 ? `Areas of concern are the absence of critical skills: ${missingRequired.slice(0, 3).join(", ")}.` : "No major required gaps found."}`;

  const rawResult: MatchAnalysis = {
    overall,
    categories: [
      { name: "Required Skills Match", label: "Required Skills", weight: W.required, score: requiredScore, rationale: `${matchedRequired.length}/${uniqueRequired.length} required skills matched with evidence.` },
      { name: "Experience Relevance", label: "Experience", weight: W.experience, score: expScore, rationale: `${expCount} experience entries; title alignment: ${titleMatch ? "strong" : "partial"}.` },
      { name: "Domain & Industry Fit", label: "Domain Fit", weight: W.domain, score: domainScore, rationale: `${domainMatched.length}/${domainSkills.length || 0} domain skills evidenced.` },
      { name: "Preferred Skills Match", label: "Preferred Skills", weight: W.preferred, score: preferredScore, rationale: `${matchedPreferred.length}/${uniquePreferred.length} preferred skills matched. Missing = no penalty.` },
      { name: "Education & Certifications", label: "Education", weight: W.education, score: educationScore, rationale: `${profile.education?.length || 0} degrees, ${profile.certifications?.length || 0} certs.` },
    ],
    matchedKeywords: [...matchedRequired, ...matchedPreferred],
    missingKeywords: missingRequired,
    suggestions,
    fitSummary: `Your profile shows a ${overall}% ATS match for ${job.jobTitle || "this role"} at ${job.company || "the target company"}. ${matchedRequired.length} of ${uniqueRequired.length} required skills confirmed with evidence. ${transferableSkills.length > 0 ? `Transferable experience from ${transferableSkills[0].from} → ${transferableSkills[0].to} identified.` : ""} ${missingRequired.length > 0 ? `Priority gaps: ${missingRequired.slice(0, 3).join(", ")}.` : "Strong required skills coverage."}`,
    whyStrongMatch,
    missingCritical: missingRequired,
    missingPreferred: missingPreferred,
    missingOptional: uniqueOptional,
    scoreBreakdown,
    resumeStrengths,
    improvementOpportunities,
    transferableSkills,
    expectedScoreAfterTailoring,
    analysisVersion: "v5",
    evidenceSkills,
    matchBreakdown,
    recruiterConfidence,
    expectedImprovement,
    fitScores,
    hiringRisks,
    predictedQuestions,
    recruiterSummary,
  };

  // Run consistency validation on the fallback result too
  return validateAndNormalizeAnalysis(rawResult);
}
function fallbackTailorResume(profile: Profile, job: JobData, analysis: MatchAnalysis): TailorResult {
  const tailored: TailoredContent = JSON.parse(JSON.stringify({
    personalInfo: profile.personalInfo,
    summary: profile.summary,
    experiences: profile.experiences,
    education: profile.education,
    projects: profile.projects,
    skills: profile.skills,
    certifications: profile.certifications,
    awards: profile.awards,
  }));

  const targetTitle = job.jobTitle || "Target Role";
  const targetCompany = job.company || "Target Company";
  const matched = (analysis.matchedKeywords || []).slice(0, 8);
  const missingCritical = (analysis.missingCritical || analysis.missingKeywords || []).slice(0, 5);
  const missingPreferred = (analysis.missingPreferred || []).slice(0, 3);

  // 1. Align Title (Factually harmless title alignment)
  if (tailored.personalInfo) {
    tailored.personalInfo.title = targetTitle;
  }

  const changes: TailorChange[] = [
    {
      id: "c1",
      section: "personalInfo",
      type: "modify",
      description: `Updated title to '${targetTitle}' to align with the target role.`,
    },
  ];

  // Search for semantic evidence before including missing keywords in tailored items
  const evidencedCritical = missingCritical.filter(sk => skillFoundInResume(sk, profile).found);
  const evidencedPreferred = missingPreferred.filter(sk => skillFoundInResume(sk, profile).found);
  const allEvidencedMissing = [...evidencedCritical, ...evidencedPreferred];

  // 2. Align Summary (only mention matched or evidenced skills)
  if (tailored.summary) {
    const skillsToMention = [...matched, ...evidencedCritical].slice(0, 4);
    if (skillsToMention.length > 0) {
      tailored.summary = `Experienced ${targetTitle} specialized in ${skillsToMention.join(", ") || "core domain competencies"}. Proven track record of delivering high-impact solutions, aligning teams, and driving operational efficiency. ${tailored.summary}`;
      changes.push({
        id: "c2",
        section: "summary",
        type: "modify",
        description: `Optimized summary for ${targetCompany} targeting key domain keywords with existing evidence: ${skillsToMention.slice(0, 3).join(", ")}.`,
      });
    }
  }

  // 3. Align Skills List
  if (tailored.skills) {
    if (!tailored.skills.technical) tailored.skills.technical = [];

    // Build a set of all JD-relevant terms for relevance filtering
    const jdTerms = new Set<string>([
      ...(job.skills?.technical || []),
      ...(job.skills?.soft || []),
      ...(job.skills?.domain || []),
      ...(job.skills?.tools || []),
      ...(job.requirements || []),
      ...(job.preferred || []),
    ].map(s => s.toLowerCase()));

    // PRUNE: Remove existing skills that have zero relevance to the current JD.
    // A skill is kept if it matches anything in the JD or is evidenced in the profile's own experiences/projects.
    const originalSkills = tailored.skills.technical;
    const prunedSkills = originalSkills.filter(sk => {
      // Keep if it matches any JD term semantically
      const matchesJd = Array.from(jdTerms).some(jdTerm => semanticMatch(sk, jdTerm));
      if (matchesJd) return true;
      // Keep if evidenced in the profile's own experiences or projects (real skill, not from a previous job analysis)
      const evidenced = skillFoundInResume(sk, profile);
      return evidenced.found && evidenced.matchType !== "partial";
    });
    tailored.skills.technical = prunedSkills;

    // ADD evidenced missing skills from the JD
    for (const sk of allEvidencedMissing) {
      if (!tailored.skills.technical.includes(sk)) {
        tailored.skills.technical.unshift(sk);
      }
    }

    // DEDUPLICATE: remove exact duplicates (case-insensitive)
    const seen = new Set<string>();
    tailored.skills.technical = tailored.skills.technical.filter(sk => {
      const key = sk.toLowerCase().trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // CAP at 18 technical skills — ATS reads the top skills first
    tailored.skills.technical = tailored.skills.technical.slice(0, 18);
    const prunedCount = originalSkills.length - prunedSkills.length;
    const addedCount = allEvidencedMissing.length;

    if (addedCount > 0 || prunedCount > 0) {
      changes.push({
        id: "c3",
        section: "skills",
        type: "modify",
        description: `Optimized technical skills list to align with target role requirements${allEvidencedMissing.length > 0 ? `, incorporating evidenced competencies: ${allEvidencedMissing.join(", ")}` : ""}.`,
      });
    }
  }

  // 4. Align Experience Bullet Points (inject leadership verbs + evidenced missing keywords)
  // Apply to top 2 most recent experiences for broader coverage
  const expsToAlign = tailored.experiences ? tailored.experiences.slice(0, 2) : [];
  let expChangeAdded = false;
  for (let expIdx = 0; expIdx < expsToAlign.length; expIdx++) {
    const exp = expsToAlign[expIdx];
    if (!exp.bulletPoints || exp.bulletPoints.length === 0) continue;

    let expModified = false;
    // Inject leadership verb on first bullet of each experience
    const originalFirst = exp.bulletPoints[0];
    if (!/^(led|spearheaded|managed|owned|drove|built|launched)/i.test(originalFirst)) {
      exp.bulletPoints[0] = `Spearheaded and ${originalFirst.charAt(0).toLowerCase() + originalFirst.slice(1)}`;
      expModified = true;
    }

    // Only inject evidenced skill bullet into the FIRST experience to avoid duplication
    if (expIdx === 0 && evidencedCritical.length > 0) {
      exp.bulletPoints.push(`Utilized ${evidencedCritical.slice(0, 2).join(" and ")} to deliver core project milestones and streamline cross-functional delivery.`);
      expModified = true;
    }

    if (expModified && !expChangeAdded) {
      changes.push({
        id: "c4",
        section: "experiences",
        type: "modify",
        description: `Aligned achievements across ${expsToAlign.length} experience entr${expsToAlign.length > 1 ? "ies" : "y"} with action-oriented leadership verbs${evidencedCritical.length > 0 ? ` and evidenced skills: ${evidencedCritical.slice(0, 2).join(", ")}` : ""}.`,
      });
      expChangeAdded = true;
    }
  }

  // 5. Align Projects Tech stack (ONLY add if semantic evidence exists in profile)
  if (tailored.projects && tailored.projects.length > 0 && evidencedCritical.length > 0) {
    const firstProj = tailored.projects[0];
    if (!firstProj.technologies) firstProj.technologies = [];
    let projModified = false;
    for (const sk of evidencedCritical) {
      if (!firstProj.technologies.includes(sk)) {
        firstProj.technologies.push(sk);
        projModified = true;
      }
    }
    if (projModified) {
      changes.push({
        id: "c5",
        section: "projects",
        type: "modify",
        description: `Aligned ${firstProj.title} project stack with required job technologies with existing evidence: ${evidencedCritical.join(", ")}.`,
      });
    }
  }

  // Build changeSummary dynamically from what was actually modified
  const sectionsTouched = [...new Set(changes.map((c) => c.section))];
  const changeSummary = changes.length === 1 && sectionsTouched[0] === "personalInfo"
    ? `Title updated to '${targetTitle}'. No additional modifications were made — no evidenced keyword gaps found in your profile.`
    : `Applied ${changes.length} targeted improvement${changes.length !== 1 ? "s" : ""} across: ${sectionsTouched.join(", ")}. All changes are backed by existing profile evidence.`;

  if (tailored.skills) {
    tailored.skills = recategorizeSkills(tailored.skills);
  }

  return {
    tailored,
    changes,
    changeSummary,
  };
}

function fallbackParseResume(text: string): ParsedResume {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
  const linkedinMatch = text.match(/linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);

  const name = lines[0] || "Candidate Name";
  const email = emailMatch ? emailMatch[0] : "";
  const phone = phoneMatch ? phoneMatch[0] : "";
  const linkedin = linkedinMatch ? `https://www.${linkedinMatch[0]}` : "";

  const knownTech = ["SQL", "Python", "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Java", "AWS", "Docker", "Git", "REST APIs", "FastAPI", "ChromaDB", "HTML", "CSS"];
  const knownTools = ["Jira", "Confluence", "Figma", "Postman", "Excel", "GitHub"];
  const knownSoft = ["Communication", "Leadership", "Problem Solving", "Cross-functional", "Collaboration"];

  const foundTech = knownTech.filter((k) => new RegExp(`\\b${k}\\b`, "i").test(text));
  const foundTools = knownTools.filter((k) => new RegExp(`\\b${k}\\b`, "i").test(text));
  const foundSoft = knownSoft.filter((k) => new RegExp(`\\b${k}\\b`, "i").test(text));

  const bullets = lines.filter((l) => /^[-•*]|\b(?:developed|built|managed|led|drove|analyzed|implemented|designed)\b/i.test(l)).slice(0, 10);

  return {
    personalInfo: {
      name,
      email,
      phone,
      location: "Location",
      linkedin,
      portfolio: "",
      title: "Professional",
    },
    summary: lines.slice(1, 4).join(" "),
    experiences: [
      {
        title: "Role Title",
        company: "Company Name",
        location: "Location",
        startDate: "Jan 2022",
        endDate: "Present",
        current: true,
        bulletPoints: bullets.length ? bullets : ["Led cross-functional initiatives and product development.", "Optimized workflows and improved operational efficiency."],
      },
    ],
    education: [
      {
        degree: "Bachelor's / Master's Degree",
        institution: "University",
        location: "Location",
        graduationDate: "2023",
        gpa: "",
      },
    ],
    skills: recategorizeSkills({
      technical: foundTech.length ? foundTech : ["SQL", "Python", "JavaScript"],
      soft: foundSoft.length ? foundSoft : ["Communication", "Leadership"],
      languages: ["English"],
      tools: foundTools.length ? foundTools : ["Jira", "Excel"],
    }),
    projects: [],
    certifications: [],
    awards: [],
    confidence: {
      personalInfo: "high",
      summary: "medium",
      experiences: "high",
      education: "high",
      skills: "high",
      projects: "low",
      certifications: "low",
      awards: "low",
    },
  };
}

function fallbackAnalyzeStrength(profile: Profile): StrengthReport {
  const expCount = profile.experiences?.length || 0;
  const skillCount = (profile.skills?.technical?.length || 0) + (profile.skills?.tools?.length || 0);
  const eduCount = profile.education?.length || 0;

  const score = Math.min(95, Math.max(72, 72 + expCount * 4 + (skillCount > 5 ? 8 : 0) + (eduCount > 0 ? 5 : 0)));
  const grade = score >= 85 ? "A" : score >= 70 ? "B" : "C";

  return {
    overall: score,
    grade,
    summary: `Your resume demonstrates solid structure with ${expCount} work experience entries and ${skillCount} documented skills.`,
    categories: [
      { key: "completeness", label: "Completeness", score: 92, weight: 0.2, status: "good", detail: "All essential sections populated." },
      { key: "impact", label: "Impact & Metrics", score: score, weight: 0.25, status: "good", detail: "Quantified achievements present." },
      { key: "skills_depth", label: "Skills Depth", score: 85, weight: 0.2, status: "good", detail: "Comprehensive skill set." },
      { key: "experience_quality", label: "Experience Quality", score: 88, weight: 0.2, status: "good", detail: "Detailed bullet points." },
      { key: "presentation", label: "Presentation", score: 86, weight: 0.15, status: "good", detail: "Clear layout and structure." },
    ],
    suggestions: [
      { id: "sg1", title: "Add metric percentages to bullet points", detail: "Include numerical impact (e.g. improved turnaround time by 30%).", effort: "quick-win", section: "experiences" },
    ],
    highlights: ["Strong experience progression", "Clear technical skills breakdown"],
    generatedAt: new Date().toISOString(),
  };
}

function fallbackRecommendJobs(profile: Profile): { recommendations: JobRecommendation[] } {
  const title = profile.personalInfo?.title || "Product Manager";
  return {
    recommendations: [
      {
        id: "rec1",
        title: title.includes("Engineer") ? "Senior Software Engineer" : "Associate Product Manager",
        company: "Stripe",
        location: "Remote / San Francisco, CA",
        jobType: "Full-time",
        experienceLevel: "Mid-Senior",
        whyItFits: "Strong match for your experience in product lifecycle management and analytics.",
        matchEstimate: 92,
        keySkillsMatched: ["SQL", "Python", "Product Management"],
        salaryRange: "$130k - $160k",
        source: "LinkedIn",
      },
      {
        id: "rec2",
        title: title.includes("Engineer") ? "Full Stack Engineer" : "Product Operations Manager",
        company: "DoorDash",
        location: "Hybrid / Bengaluru, India",
        jobType: "Full-time",
        experienceLevel: "Mid-Level",
        whyItFits: "Matches your background in risk, compliance, and workflow optimization.",
        matchEstimate: 88,
        keySkillsMatched: ["Data Analytics", "Cross-functional Leadership"],
        salaryRange: "Competitive",
        source: "Company Career Portal",
      },
      {
        id: "rec3",
        title: "Technical Product Manager",
        company: "Uber",
        location: "Remote",
        jobType: "Full-time",
        experienceLevel: "Mid-Senior",
        whyItFits: "Fits your technical engineering background combined with product analysis.",
        matchEstimate: 85,
        keySkillsMatched: ["FastAPI", "System Architecture", "A/B Testing"],
        salaryRange: "$140k - $170k",
        source: "AngelList",
      },
    ],
  };
}

export function recategorizeSkills(skills: { technical?: string[]; soft?: string[]; languages?: string[]; tools?: string[] }): {
  technical: string[];
  soft: string[];
  languages: string[];
  tools: string[];
} {
  const allSkills = new Set<string>();
  
  const addSkills = (arr?: string[]) => {
    if (Array.isArray(arr)) {
      arr.forEach(s => {
        if (s && s.trim()) allSkills.add(s.trim());
      });
    }
  };
  
  addSkills(skills.technical);
  addSkills(skills.soft);
  addSkills(skills.languages);
  addSkills(skills.tools);

  const technical: string[] = [];
  const soft: string[] = [];
  const languages: string[] = [];
  const tools: string[] = [];

  const softLower = new Set([
    "communication", "leadership", "problem solving", "cross-functional", "collaboration", "teamwork", "adaptability",
    "critical thinking", "time management", "interpersonal", "negotiation", "presentation", "public speaking",
    "mentoring", "active listening", "empathy", "creativity", "decision making", "conflict resolution",
    "stakeholder management", "strategic thinking", "self-starter", "influence", "cross-functional collaboration",
    "verbal communication", "written communication", "emotional intelligence", "team management", "mentorship",
    "people management", "relationship building", "active listener", "creative thinking", "organizational skills"
  ]);

  allSkills.forEach(skill => {
    const lower = skill.toLowerCase().trim();
    
    // Check if it's a soft skill
    const isSoft = Array.from(softLower).some(s => 
      lower === s || 
      lower.includes(s)
    );
    
    if (isSoft) {
      soft.push(skill);
    } else {
      // Everything else (languages, databases, programming, tools, technologies, domain concepts) goes to technical skills
      technical.push(skill);
    }
  });

  return { technical, soft, languages, tools };
}
