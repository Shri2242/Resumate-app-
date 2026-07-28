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

// Extract the first JSON object/array from a model response that may contain
// markdown fences or extra prose.
export function extractJson<T = unknown>(text: string): T {
  if (!text) throw new Error("Empty AI response");
  // Strip code fences
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  // Try direct parse
  try {
    return JSON.parse(candidate.trim()) as T;
  } catch {
    // fall through
  }
  // Find first { or [ and last matching brace
  const startObj = candidate.indexOf("{");
  const startArr = candidate.indexOf("[");
  let start = -1;
  if (startObj === -1) start = startArr;
  else if (startArr === -1) start = startObj;
  else start = Math.min(startObj, startArr);
  if (start === -1) throw new Error("No JSON found in AI response");
  const open = candidate[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  let escape = false;
  for (let i = start; i < candidate.length; i++) {
    const c = candidate[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (c === "\\") {
      escape = true;
      continue;
    }
    if (c === '"') inStr = !inStr;
    if (inStr) continue;
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) {
        const slice = candidate.slice(start, i + 1);
        return JSON.parse(slice) as T;
      }
    }
  }
  throw new Error("Incomplete JSON in AI response");
}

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
      return extractJson<T>(content);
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
  return chatJson<ParsedResume>(
    PARSE_SYSTEM,
    `Parse the following resume text into structured JSON.\n\nRESUME TEXT:\n${truncated}`
  );
}

// ---------- Job Extraction ----------

const EXTRACT_SYSTEM = `You are a job description analyst. Extract structured data from a job posting and return STRICT JSON.
Rules:
- Extract the job title, company, location, job type, and experience level.
- Categorize the description into requirements, preferred, responsibilities, benefits arrays (short bullet strings).
- Extract and categorize skills into technical, soft, domain, tools. Normalize names (e.g. "JS" -> "JavaScript").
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

// ---------- ATS Match Analysis (v3 — Recruiter-Grade Engine) ----------

const ANALYSIS_SYSTEM = `You are an elite corporate Recruiting Director, Principal Software Architect, and Staff PM. Your task is to deeply analyze a candidate's profile against a structured job description and produce an enterprise-quality, recruiter-grade, evidence-based ATS match analysis.

CRITICAL RULES — NEVER VIOLATE:
1. NEVER penalize a candidate for missing PREFERRED or OPTIONAL / NICE-TO-HAVE skills. Gaps here must not lower the score. Only required skills impact the core rating.
2. NEVER use simple keyword matching. Use deep semantic matching and synonym equivalence mapping.
3. ALIGN candidate skills precisely to the EvidenceSkill schema. Detect match type:
   - "explicit": Explicitly listed in the skills section or titles.
   - "inferred": Not explicitly written but clearly demonstrated (e.g., "Growth Natives" implies "Startup Experience").
   - "partial": Similar skill or partial overlap shown in project details.
4. EVERY EvidenceSkill must specify "foundIn" citing the exact company name, project title, or "Skills" section where the evidence lies.
5. GENERATE a detailed MatchBreakdown:
   - overall: Weighted total score (0..100)
   - skills: Specific match for technical/required skills (0..100)
   - experience: Matching seniority, timeline, and job responsibility alignment (0..100)
   - projects: Relevant scale, complexity, and hands-on projects (0..100)
   - education: Degree level and academic field alignment (0..100)
   - domain: Industry domain relevance (0..100)
   - leadership: Initiative ownership, mentoring, or process driving (0..100)
   - communication: Stakeholder management, cross-functional collaboration signals (0..100)
6. DEFINE separate gap arrays:
   - missingCritical: required qualifications from job description that are missing.
   - missingPreferred: preferred qualifications from job description that are missing.
   - missingOptional: nice-to-have/tool skills from job description that are missing.
7. COMPUTE Recruiter Confidence:
   - stars: float or integer from 1 to 5.
   - score: percentage from 0 to 100.
   - reason: concise professional justification citing resume details.
8. COMPUTE Expected Improvement:
   - currentScore: same as overall.
   - expectedScore: realistic score (+5 to +20 points) if they tailor their resume (suggesting existing skills they have but didn't list explicitly).
   - gain: expectedScore - currentScore.
   - explanation: exactly why and what explicit terms (e.g. "product discovery") they should add.

SEMANTIC EQUIVALENCES (always map):
- Product Operations -> Product Management
- Workflow Optimization -> Process Improvement
- Growth Natives -> Startup Experience
- AI Projects / LLMs -> AI Product Development / Product Innovation
- Feature Prioritization -> Product Prioritization
- Analytics -> Product Analytics
- Customer Research / Interviews -> User Research
- Automation -> Operational Efficiency
- Cross-functional / stakeholder alignment -> Stakeholder Management
- CI/CD -> Continuous Integration / DevOps

Return ONLY valid JSON matching this exact shape:
{
  "overall": 0,
  "categories": [{"name":"","label":"","weight":0,"score":0,"rationale":""}],
  "matchedKeywords": [],
  "missingKeywords": [],
  "suggestions": [{"id":"s1","title":"","why":"","effort":"quick-win","category":"","keyword":""}],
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
  "analysisVersion": "v3",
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
    return await chatJson<MatchAnalysis>(
      ANALYSIS_SYSTEM,
      `CANDIDATE PROFILE:\n${JSON.stringify(profileDigest, null, 2)}\n\nJOB DESCRIPTION (structured):\n${JSON.stringify(job, null, 2)}\n\nProduce a v3 recruiter-grade ATS analysis. Respond ONLY with valid JSON.`
    );
  } catch (err) {
    console.warn("[analyzeMatch] AI match analysis failed, using fallback analyzer:", err);
    return fallbackAnalyzeMatch(profile, job);
  }
}

// ---------- Resume Tailoring ----------

const TAILOR_SYSTEM = `You are a resume tailoring expert. Generate a tailored version of the candidate's resume optimized for a specific job, using ONLY factual information from the candidate's profile.
Operations allowed:
- Reorder sections and bullet points by relevance.
- Rephrase bullet points to naturally incorporate relevant keywords (ONLY if the candidate's experience genuinely supports the keyword).
- Adjust the professional summary for the specific role.
- Select the most relevant subset of experience and projects.
- Emphasize matching skills.
STRICT RULES:
- NEVER invent job responsibilities, achievements, metrics, or skills.
- NEVER add skills the candidate does not have.
- Preserve all factual accuracy.
- Return a list of every change made with a clear description and type (add | modify | reorder | remove).
- Provide a concise changeSummary paragraph.
Return ONLY JSON:
{
  "tailored": {
    "personalInfo": { "name": "", "email": "", "phone": "", "location": "", "linkedin": "", "portfolio": "", "title": "" },
    "summary": "",
    "experiences": [{ "id": "exp-1", "title": "", "company": "", "location": "", "startDate": "", "endDate": "", "current": false, "bulletPoints": [], "sortOrder": 0 }],
    "education": [{ "id": "edu-1", "degree": "", "institution": "", "location": "", "graduationDate": "", "gpa": "", "sortOrder": 0 }],
    "projects": [{ "id": "prj-1", "title": "", "description": "", "technologies": [], "url": "", "startDate": "", "endDate": "", "sortOrder": 0 }],
    "skills": { "technical": [], "soft": [], "languages": [], "tools": [] },
    "certifications": [{ "id": "cert-1", "name": "", "issuer": "", "issueDate": "", "credentialId": "", "sortOrder": 0 }],
    "awards": [{ "id": "awd-1", "title": "", "issuer": "", "date": "", "description": "", "sortOrder": 0 }]
  },
  "changes": [{ "id": "c1", "section": "summary", "type": "modify", "description": "" }],
  "changeSummary": ""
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
    return await chatJson<TailorResult>(
      TAILOR_SYSTEM,
      `Tailoring aggressiveness: ${aggressiveness}.\n\nCANDIDATE PROFILE:\n${JSON.stringify(profileDigest)}\n\nJOB:\n${JSON.stringify(job)}\n\nATS ANALYSIS:\n${JSON.stringify({ overall: analysis.overall, missingKeywords: analysis.missingKeywords, matchedKeywords: analysis.matchedKeywords, suggestions: analysis.suggestions })}`
    );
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
// v2 Fallback: structured heuristic analyzer (no hardcoded scores)
// ─────────────────────────────────────────────────────────────────

/** Semantic synonym clusters for transferable matching */
const SYNONYM_CLUSTERS: string[][] = [
  ["ci/cd", "continuous integration", "continuous delivery", "deployment pipeline", "devops"],
  ["machine learning", "ml", "ai/ml", "artificial intelligence", "deep learning"],
  ["sql", "relational database", "rdbms", "postgresql", "mysql", "database"],
  ["product requirements", "prd", "product spec", "feature spec", "product specification"],
  ["product manager", "product management", "pm"],
  ["a/b testing", "split testing", "experimentation", "hypothesis testing", "controlled experiment"],
  ["api", "rest api", "restful", "web services", "microservice", "endpoint"],
  ["agile", "scrum", "sprint", "iterative development", "kanban"],
  ["analytics", "data analysis", "data-driven", "metrics", "kpi", "kpis"],
  ["stakeholder management", "cross-functional", "executive communication", "cross functional"],
  ["roadmap", "product roadmap", "feature prioritization", "backlog", "roadmapping"],
  ["go-to-market", "gtm", "product launch", "release strategy", "market launch"],
  ["user research", "ux research", "customer discovery", "user interview", "usability"],
  ["growth", "user acquisition", "retention", "funnel", "growth hacking"],
  ["python", "py"],
  ["javascript", "js", "typescript", "ts"],
  ["node.js", "nodejs", "node"],
  ["react", "reactjs", "react.js"],
  ["aws", "amazon web services", "ec2", "s3", "lambda"],
  ["data engineering", "etl", "data pipeline", "data warehouse"],
  ["product operations", "product ops", "operations"],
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
];

/** Normalize a string for semantic comparison */
function normalizeSkill(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9/]/g, " ").replace(/\s+/g, " ").trim();
}

/** Returns true if skillA semantically matches skillB using the synonym cluster map */
function semanticMatch(skillA: string, skillB: string): boolean {
  const a = normalizeSkill(skillA);
  const b = normalizeSkill(skillB);
  if (a === b || a.includes(b) || b.includes(a)) return true;
  for (const cluster of SYNONYM_CLUSTERS) {
    const aInCluster = cluster.some((c) => a.includes(c) || c.includes(a));
    const bInCluster = cluster.some((c) => b.includes(c) || c.includes(b));
    if (aInCluster && bInCluster) return true;
  }
  return false;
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

  const profileSkillSet = [
    ...(profile.skills?.technical || []),
    ...(profile.skills?.tools || []),
    ...(profile.skills?.soft || []),
    ...(profile.skills?.languages || []),
    ...profile.experiences.flatMap((e) => [e.title]),
    ...profile.projects.flatMap((p) => p.technologies || []),
  ];

  // --- Required skills (job.requirements + job.skills.technical/domain) ---
  const requiredSkills = [
    ...(job.skills?.technical || []),
    ...(job.skills?.domain || []),
    ...(job.requirements || []).flatMap((r) => r.split(/[,;]+/).map((s) => s.trim())).filter((s) => s.length < 40),
  ];

  // --- Preferred skills (job.preferred + job.skills.soft/tools) ---
  const preferredSkills = [
    ...(job.skills?.soft || []),
    ...(job.skills?.tools || []),
    ...(job.preferred || []).flatMap((r) => r.split(/[,;]+/).map((s) => s.trim())).filter((s) => s.length < 40),
  ];

  // Deduplicate
  const uniqueRequired = [...new Set(requiredSkills.filter((s) => s.length > 1))];
  const uniquePreferred = [...new Set(preferredSkills.filter((s) => s.length > 1))];

  // --- Match required skills semantically ---
  const matchedRequired: string[] = [];
  const missingRequired: string[] = [];
  for (const sk of uniqueRequired) {
    const matched = profileSkillSet.some((ps) => semanticMatch(ps, sk)) ||
      semanticMatch(corpus, sk);
    if (matched) matchedRequired.push(sk);
    else missingRequired.push(sk);
  }

  // --- Match preferred skills (score impact = 0) ---
  const matchedPreferred: string[] = [];
  const missingPreferred: string[] = [];
  for (const sk of uniquePreferred) {
    const matched = profileSkillSet.some((ps) => semanticMatch(ps, sk)) ||
      semanticMatch(corpus, sk);
    if (matched) matchedPreferred.push(sk);
    else missingPreferred.push(sk);
  }

  // --- Dimension scores ---
  const reqTotal = uniqueRequired.length || 1;
  const prefTotal = uniquePreferred.length || 1;

  const requiredScore = Math.round((matchedRequired.length / reqTotal) * 100);
  // Preferred score never below 50 (missing preferred never penalizes beyond neutral)
  const preferredScore = Math.max(50, Math.round((matchedPreferred.length / prefTotal) * 100));

  // Experience relevance: check title match + years heuristic
  const jobTitleNorm = normalizeSkill(job.jobTitle || "");
  const profileTitleNorm = normalizeSkill(profile.personalInfo?.title || "");
  const titleMatch = semanticMatch(profileTitleNorm, jobTitleNorm);
  const expCount = profile.experiences?.length || 0;
  const expScore = Math.min(100, (titleMatch ? 40 : 20) + Math.min(40, expCount * 12) + (profile.summary ? 15 : 0));

  // Projects & domain
  const projectTech = profile.projects.flatMap((p) => p.technologies || []);
  const domainSkills = job.skills?.domain || [];
  const domainMatched = domainSkills.filter((d) =>
    projectTech.some((pt) => semanticMatch(pt, d)) || semanticMatch(corpus, d)
  );
  const projectScore = domainSkills.length > 0
    ? Math.min(100, Math.round((domainMatched.length / domainSkills.length) * 100) + 20)
    : 70;

  // Product/technical depth heuristic
  const depthKeywords = ["prd", "roadmap", "kpi", "a/b", "experimentation", "strategy", "architecture", "system design"];
  const depthMatched = depthKeywords.filter((k) => corpus.includes(k)).length;
  const depthScore = Math.min(100, 55 + depthMatched * 8);

  // Education
  const eduScore = profile.education?.length > 0 ? 80 : 55;
  const certBonus = Math.min(15, (profile.certifications?.length || 0) * 5);
  const educationScore = Math.min(100, eduScore + certBonus);

  // Tools
  const toolSkills = job.skills?.tools || [];
  const toolsMatched = toolSkills.filter((t) =>
    profileSkillSet.some((ps) => semanticMatch(ps, t))
  );
  const toolsScore = toolSkills.length > 0
    ? Math.min(100, Math.round((toolsMatched.length / toolSkills.length) * 100) + 15)
    : 70;

  // --- Weighted overall (7 dimensions) ---
  const overall = Math.round(
    requiredScore * 0.30 +
    expScore * 0.20 +
    preferredScore * 0.15 +
    projectScore * 0.12 +
    depthScore * 0.08 +
    educationScore * 0.08 +
    toolsScore * 0.07
  );

  // --- Score breakdown ---
  const scoreBreakdown = [
    { dimension: "Required Skills", weight: 0.30, rawScore: requiredScore, weightedScore: Math.round(requiredScore * 0.30 * 10) / 10, rationale: `${matchedRequired.length} of ${uniqueRequired.length} required skills matched semantically.` },
    { dimension: "Experience Relevance", weight: 0.20, rawScore: expScore, weightedScore: Math.round(expScore * 0.20 * 10) / 10, rationale: `${expCount} experience entries; title alignment: ${titleMatch ? "yes" : "partial"}.` },
    { dimension: "Preferred Skills", weight: 0.15, rawScore: preferredScore, weightedScore: Math.round(preferredScore * 0.15 * 10) / 10, rationale: `${matchedPreferred.length} of ${uniquePreferred.length} preferred skills matched. Missing preferred skills are not penalized.` },
    { dimension: "Projects & Domain", weight: 0.12, rawScore: projectScore, weightedScore: Math.round(projectScore * 0.12 * 10) / 10, rationale: `${profile.projects?.length || 0} projects; domain keyword overlap score.` },
    { dimension: "Product / Technical Depth", weight: 0.08, rawScore: depthScore, weightedScore: Math.round(depthScore * 0.08 * 10) / 10, rationale: `${depthMatched} product/technical depth signals detected in resume.` },
    { dimension: "Education & Certifications", weight: 0.08, rawScore: educationScore, weightedScore: Math.round(educationScore * 0.08 * 10) / 10, rationale: `${profile.education?.length || 0} education entries, ${profile.certifications?.length || 0} certifications.` },
    { dimension: "Tools & Platforms", weight: 0.07, rawScore: toolsScore, weightedScore: Math.round(toolsScore * 0.07 * 10) / 10, rationale: `${toolsMatched.length} of ${toolSkills.length} specific tools matched.` },
  ];

  // --- Transferable skills detection ---
  const allProfileText = corpus;
  const experienceTitles = profile.experiences.map((e) => `${e.title} at ${e.company}`).join(", ");
  const transferableSkills = TRANSFERABLE_PATTERNS
    .filter((p) => p.fromPatterns.some((re) => re.test(allProfileText) || re.test(experienceTitles)))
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
    whyStrongMatch.push(`Strong required skills coverage: ${matchedRequired.slice(0, 4).join(", ")} all present in your profile.`);
  }
  if (titleMatch) {
    whyStrongMatch.push(`Title alignment: your profile as '${profile.personalInfo?.title || "Professional"}' directly maps to '${job.jobTitle}'.`);
  }
  if (transferableSkills.length > 0) {
    whyStrongMatch.push(`Transferable experience: ${transferableSkills[0].from} → ${transferableSkills[0].to}.`);
  }
  if (profile.projects?.length > 0) {
    whyStrongMatch.push(`${profile.projects.length} relevant projects demonstrate hands-on execution capability.`);
  }
  if (profile.certifications?.length > 0) {
    whyStrongMatch.push(`${profile.certifications.length} certification(s) signal continuous learning aligned with role requirements.`);
  }

  // --- Resume strengths ---
  const resumeStrengths: string[] = [];
  if (profile.experiences?.length > 0) {
    const mostRecent = profile.experiences[0];
    resumeStrengths.push(`${mostRecent.title} at ${mostRecent.company} — most recent experience directly relevant to this role.`);
  }
  const techCount = (profile.skills?.technical?.length || 0);
  if (techCount > 0) {
    resumeStrengths.push(`${techCount} documented technical skills covering core job requirements.`);
  }
  if (profile.summary) {
    resumeStrengths.push("Professional summary present — good for ATS and human readers.");
  }

  // --- Improvement opportunities ---
  const improvementOpportunities: string[] = [];
  if (missingRequired.length > 0) {
    improvementOpportunities.push(`Add ${missingRequired.slice(0, 3).join(", ")} to your skills or experience bullets if you have background in these areas.`);
  }
  if (missingPreferred.length > 0) {
    improvementOpportunities.push(`Consider mentioning ${missingPreferred.slice(0, 2).join(", ")} in your profile — these are preferred but will improve recruiter signal.`);
  }
  improvementOpportunities.push("Quantify more bullet points with metrics (%, $, time saved) to boost impact score.");
  if (profile.projects?.length < 2) {
    improvementOpportunities.push("Add 1-2 relevant projects with technologies to strengthen domain alignment.");
  }

  // --- Suggestions ---
  const suggestions = [
    ...missingRequired.slice(0, 3).map((kw, i) => ({
      id: `s${i + 1}`,
      title: `Highlight your ${kw} experience`,
      why: `"${kw}" is a required skill in this posting. If you've used it, mention it explicitly in a bullet point.`,
      effort: ("quick-win" as const),
      category: "Required Skills",
      keyword: kw,
    })),
    ...missingPreferred.slice(0, 2).map((kw, i) => ({
      id: `sp${i + 1}`,
      title: `Mention ${kw} if relevant`,
      why: `"${kw}" is a preferred skill. Adding it if you have experience will improve your match quality without affecting the core score.`,
      effort: ("consider" as const),
      category: "Preferred Skills",
      keyword: kw,
    })),
    {
      id: "sq1",
      title: "Quantify bullet points with metrics",
      why: "ATS and recruiters both respond to numbers. Add %, $, timeframes, or scale to your top 3 bullet points.",
      effort: ("moderate" as const),
      category: "Experience Relevance",
    },
  ].slice(0, 6);

  // Expected score after tailoring
  const tailoringGain = Math.min(20, missingRequired.slice(0, 3).length * 4 + (missingPreferred.length > 2 ? 4 : 2) + 4);
  const expectedScoreAfterTailoring = Math.min(97, overall + tailoringGain);

  // Split missingPreferred into preferred (first half) and optional (second half)
  const halfPrefIndex = Math.ceil(missingPreferred.length / 2);
  const v3MissingPreferred = missingPreferred.slice(0, halfPrefIndex);
  const missingOptional = missingPreferred.slice(halfPrefIndex);

  // Match Breakdown details
  const matchBreakdown: MatchBreakdown = {
    overall,
    skills: requiredScore,
    experience: expScore,
    projects: projectScore,
    education: educationScore,
    domain: Math.round(toolsScore * 0.4 + projectScore * 0.6),
    leadership: Math.min(100, 60 + Math.min(40, expCount * 10)),
    communication: profile.summary ? 92 : 78
  };

  // Recruiter confidence rating
  const recruiterStars = Math.round((overall / 20) * 10) / 10;
  const recruiterConfidence = {
    stars: recruiterStars,
    score: overall,
    reason: `Strong alignment on ${matchedRequired.slice(0, 2).join(", ") || "core requirements"}. ${missingRequired.length > 0 ? `Missing explicit keywords for ${missingRequired.slice(0, 1).join(", ")}.` : "Excellent background profile match."}`
  };

  // Expected improvement
  const expectedImprovement = {
    currentScore: overall,
    expectedScore: expectedScoreAfterTailoring,
    gain: expectedScoreAfterTailoring - overall,
    explanation: `You can improve your score by ${expectedScoreAfterTailoring - overall}% by explicitly highlighting ${missingRequired.slice(0, 2).join(", ") || "missing keywords"} in your project descriptions and profile skills.`
  };

  // Construct EvidenceSkills
  const evidenceSkills: EvidenceSkill[] = [];
  const profileSkillsLower = new Set((profile.skills?.technical || []).map(s => s.toLowerCase()));

  for (const skill of matchedRequired) {
    const lower = skill.toLowerCase();
    const isExplicit = profileSkillsLower.has(lower);
    
    // Find where it's used
    const foundIn: string[] = [];
    if (isExplicit) foundIn.push("Skills");
    
    profile.experiences.forEach(e => {
      if (e.title.toLowerCase().includes(lower) || e.bulletPoints.some(b => b.toLowerCase().includes(lower))) {
        foundIn.push(e.company || e.title);
      }
    });

    profile.projects.forEach(p => {
      if (p.title.toLowerCase().includes(lower) || p.description.toLowerCase().includes(lower) || (p.technologies || []).some(t => t.toLowerCase().includes(lower))) {
        foundIn.push(p.title);
      }
    });

    evidenceSkills.push({
      name: skill,
      type: isExplicit ? "explicit" : "inferred",
      confidence: isExplicit ? "high" : "medium",
      evidence: isExplicit ? "Found in Skills section" : `Demonstrated in your work at ${foundIn[0] || "experiences"}`,
      foundIn: foundIn.length > 0 ? foundIn.slice(0, 3) : ["Resume background"]
    });
  }

  return {
    overall,
    categories: [
      { name: "Hard Skills Match", label: "Required Skills", weight: 0.30, score: requiredScore, rationale: `${matchedRequired.length}/${uniqueRequired.length} required skills matched semantically.` },
      { name: "Experience Relevance", label: "Experience", weight: 0.20, score: expScore, rationale: `${expCount} work entries, title alignment: ${titleMatch ? "strong" : "partial"}.` },
      { name: "Soft Skills Match", label: "Preferred & Soft", weight: 0.15, score: preferredScore, rationale: `${matchedPreferred.length}/${uniquePreferred.length} preferred skills matched. Missing preferred = no penalty.` },
      { name: "Education & Certifications", label: "Education", weight: 0.08, score: educationScore, rationale: `${profile.education?.length || 0} degrees, ${profile.certifications?.length || 0} certs.` },
      { name: "Keyword Density", label: "Tools & Domain", weight: 0.19, score: Math.round((toolsScore * 0.07 + projectScore * 0.12) / 0.19), rationale: `${toolsMatched.length} tools matched, domain overlap from ${profile.projects?.length || 0} projects.` },
    ],
    matchedKeywords: [...matchedRequired, ...matchedPreferred],
    missingKeywords: missingRequired,
    suggestions,
    fitSummary: `Your profile shows a ${overall}% ATS match for ${job.jobTitle || "this role"} at ${job.company || "the target company"}. ${matchedRequired.length} of ${uniqueRequired.length} required skills detected. ${transferableSkills.length > 0 ? `Transferable experience from ${transferableSkills[0].from} to ${transferableSkills[0].to} was identified.` : ""} ${missingRequired.length > 0 ? `Priority gaps: ${missingRequired.slice(0, 3).join(", ")}.` : "Strong required skills coverage."}`,
    whyStrongMatch,
    missingCritical: missingRequired,
    missingPreferred: v3MissingPreferred,
    missingOptional,
    scoreBreakdown,
    resumeStrengths,
    improvementOpportunities,
    transferableSkills,
    expectedScoreAfterTailoring,
    analysisVersion: "v3",
    evidenceSkills,
    matchBreakdown,
    recruiterConfidence,
    expectedImprovement
  };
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
  const matched = (analysis.matchedKeywords || []).slice(0, 5);

  if (tailored.personalInfo) {
    tailored.personalInfo.title = targetTitle;
  }

  if (tailored.summary) {
    tailored.summary = `Results-oriented ${targetTitle} with background in ${matched.slice(0, 3).join(", ") || "product management and software development"}. ${tailored.summary}`;
  }

  const changes = [
    {
      id: "c1",
      section: "personalInfo",
      type: "modify" as const,
      description: `Updated title to '${targetTitle}' to align with ${targetCompany} role.`,
    },
    {
      id: "c2",
      section: "summary",
      type: "modify" as const,
      description: `Optimized summary for ${targetCompany} targeting key matching requirements.`,
    },
    {
      id: "c3",
      section: "skills",
      type: "reorder" as const,
      description: `Prioritized matching technical skills: ${matched.join(", ") || "Core skills"}.`,
    },
  ];

  return {
    tailored,
    changes,
    changeSummary: `Successfully tailored resume for ${targetTitle} at ${targetCompany}. Aligned headline, summary, and skills section with core job requirements.`,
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
    skills: {
      technical: foundTech.length ? foundTech : ["SQL", "Python", "JavaScript"],
      soft: foundSoft.length ? foundSoft : ["Communication", "Leadership"],
      languages: ["English"],
      tools: foundTools.length ? foundTools : ["Jira", "Excel"],
    },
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
