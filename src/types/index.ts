// Shared TypeScript types for the AI Resume & Job Application Assistant.
// These mirror the Prisma schema but provide clean typed shapes for the UI/API layer.

export type SectionConfidence = "high" | "medium" | "low";

export interface PersonalInfo {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  portfolio: string;
  title?: string; // professional title / headline
}

export interface Skills {
  technical: string[];
  soft: string[];
  languages: string[];
  tools: string[];
}

export interface Experience {
  id: string;
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  bulletPoints: string[];
  sortOrder: number;
}

export interface Education {
  id: string;
  degree: string;
  institution: string;
  location: string;
  graduationDate: string;
  gpa: string;
  sortOrder: number;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  technologies: string[];
  url: string;
  startDate: string;
  endDate: string;
  sortOrder: number;
}

export interface Certification {
  id: string;
  name: string;
  issuer: string;
  issueDate: string;
  credentialId: string;
  sortOrder: number;
}

export interface Award {
  id: string;
  title: string;
  issuer: string;
  date: string;
  description: string;
  sortOrder: number;
}

export interface Profile {
  id: string;
  userId: string;
  personalInfo: PersonalInfo;
  summary: string;
  skills: Skills;
  confidence: Record<string, SectionConfidence>;
  experiences: Experience[];
  education: Education[];
  projects: Project[];
  certifications: Certification[];
  awards: Award[];
  updatedAt: string;
}

// ---- Job extraction ----

export interface JobSkills {
  technical: string[];
  soft: string[];
  domain: string[];
  tools: string[];
}

export interface JobData {
  jobTitle: string;
  company: string;
  location: string;
  jobType: string;
  experienceLevel: string;
  requirements: string[];
  preferred: string[];
  responsibilities: string[];
  benefits: string[];
  skills: JobSkills;
  salaryRange?: string;
  postedDate?: string;
}

// ---- ATS match analysis ----

export interface MatchCategory {
  name: string;
  weight: number; // 0..1
  score: number; // 0..100
  label: string;
  rationale?: string; // v2: one-sentence explanation
}

export type SuggestionEffort = "quick-win" | "moderate" | "consider";

export interface Suggestion {
  id: string;
  title: string;
  why: string;
  effort: SuggestionEffort;
  category: string;
  keyword?: string;
}

/** v2: Represents an intelligently detected transferable skill from the candidate's background */
export interface TransferableSkill {
  /** What the candidate has (resume evidence) */
  from: string;
  /** What the job requires (JD term) */
  to: string;
  /** Confidence of the mapping */
  confidence: "high" | "medium" | "low";
  /** One-sentence explanation of why this maps */
  explanation: string;
}

/** v2: Per-dimension weighted score with a human-readable rationale */
export interface ScoreBreakdownItem {
  /** Dimension name e.g. "Required Skills" */
  dimension: string;
  /** 0..1 weight fraction */
  weight: number;
  /** Raw dimension score 0..100 */
  rawScore: number;
  /** rawScore * weight, rounded to 1 decimal */
  weightedScore: number;
  /** One sentence explaining the score */
  rationale: string;
}

/** v3: Rich skill mapping showing confidence level and exact location evidence */
export interface EvidenceSkill {
  name: string;
  type: "explicit" | "inferred" | "partial";
  confidence: "high" | "medium" | "low";
  evidence: string;      // e.g. "Found in Skills section" or "Inferred from Growth Natives internship"
  foundIn: string[];     // list of matching job/project/education sections e.g. ["Skills", "Growth Natives"]
}

/** v3: Structured match breakdown percentages across 8 recruiter categories */
export interface MatchBreakdown {
  overall: number;
  skills: number;
  experience: number;
  projects: number;
  education: number;
  domain: number;
  leadership: number;
  communication: number;
}

/** v3: Recruiter overall confidence rating */
export interface RecruiterConfidence {
  stars: number;         // 1..5 stars
  score: number;         // 0..100 percentage
  reason: string;        // recruiter-grade explanation
}

/** v3: Tailoring expected improvement metrics */
export interface ExpectedImprovement {
  currentScore: number;
  expectedScore: number;
  gain: number;
  explanation: string;
}

export interface MatchAnalysis {
  // ---- v1 fields (backward-compatible) ----
  overall: number; // 0..100 weighted total
  categories: MatchCategory[]; // existing UI bars
  matchedKeywords: string[]; // skills present in both resume + JD
  missingKeywords: string[]; // REQUIRED skills absent from resume (score impact)
  suggestions: Suggestion[]; // ranked improvement actions
  fitSummary: string; // one-paragraph narrative

  // ---- v2 fields (rich sections) ----
  whyStrongMatch?: string[];
  missingCritical?: string[];
  missingPreferred?: string[];
  scoreBreakdown?: ScoreBreakdownItem[];
  resumeStrengths?: string[];
  improvementOpportunities?: string[];
  transferableSkills?: TransferableSkill[];
  expectedScoreAfterTailoring?: number;
  analysisVersion?: "v1" | "v2" | "v3" | "v4" | "v5";

  // ---- v3 fields (recruiter-grade details) ----
  evidenceSkills?: EvidenceSkill[];
  matchBreakdown?: MatchBreakdown;
  recruiterConfidence?: RecruiterConfidence;
  expectedImprovement?: ExpectedImprovement;
  missingOptional?: string[];

  // ---- v5 fields (AI Hiring Copilot) ----
  hiringRisks?: string[];
  predictedQuestions?: string[];
  recruiterSummary?: string;
  fitScores?: {
    atsMatch: number;
    recruiterFit: number;
    technicalFit: number;
    productFit: number;
    domainFit: number;
    experienceFit: number;
    cultureFit: number;
    hiringConfidence: number;
  };
}

// ---- Resume tailoring ----

export interface TailoredContent {
  personalInfo: PersonalInfo;
  summary: string;
  experiences: Experience[];
  education: Education[];
  projects: Project[];
  skills: Skills;
  certifications: Certification[];
  awards: Award[];
}

export interface TailorChange {
  id: string;
  section: string;
  type: "add" | "modify" | "reorder" | "remove";
  description: string;
  field?: string;
}

export interface TailorResult {
  tailored: TailoredContent;
  changes: TailorChange[];
  changeSummary: string;
}

// ---- Cover letter ----

export type CoverLetterTone = "professional" | "conversational" | "enthusiastic";
export type CoverLetterLength = "short" | "medium" | "long";

// ---- Templates ----

export type TemplateId =
  | "shrikant"
  | "modern_blue"
  | "sidebar"
  | "ice"
  | "scimics"
  | "custom1"
  | "custom2"
  | "modern"
  | "modern_pro"
  | "product_manager"
  | "minimal_tech"
  | "silicon_valley"
  | "finance_banking"
  | "compact_engineering"
  | "classic"
  | "minimal";

export interface ResumeTemplate {
  id: TemplateId;
  name: string;
  description: string;
  fontClass: string;
  accent: string;
}

// ---- Application status ----

export type ApplicationStatus =
  | "processed"
  | "exported"
  | "applied"
  | "screen"
  | "interviewing"
  | "final"
  | "rejected"
  | "offer";

// ---- Settings ----

export interface UserSettings {
  defaultTemplate: TemplateId;
  defaultFormat: "pdf" | "docx";
  coverLetterTone: CoverLetterTone;
  coverLetterLength: CoverLetterLength;
  autoDetect: boolean;
  aiAggressiveness: "conservative" | "balanced" | "aggressive";
  theme: "light" | "dark" | "system";
}

// ---- Resume Strength Analysis ----

export interface StrengthCategory {
  key: string;
  label: string;
  score: number; // 0..100
  weight: number; // 0..1
  status: "good" | "fair" | "weak" | "missing";
  detail: string;
}

export interface StrengthSuggestion {
  id: string;
  title: string;
  detail: string;
  effort: "quick-win" | "moderate" | "consider";
  section: string;
}

export interface StrengthReport {
  overall: number; // 0..100
  grade: "A" | "B" | "C" | "D";
  summary: string;
  categories: StrengthCategory[];
  suggestions: StrengthSuggestion[];
  highlights: string[];
  generatedAt: string;
}

// ---- Auth ----

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  onboardingComplete: boolean;
  onboardingStep: number;
}

export const DEFAULT_SETTINGS: UserSettings = {
  defaultTemplate: "modern",
  defaultFormat: "pdf",
  coverLetterTone: "professional",
  coverLetterLength: "medium",
  autoDetect: true,
  aiAggressiveness: "balanced",
  theme: "system",
};

export const EMPTY_PERSONAL_INFO: PersonalInfo = {
  name: "",
  email: "",
  phone: "",
  location: "",
  linkedin: "",
  portfolio: "",
  title: "",
};

export const EMPTY_SKILLS: Skills = {
  technical: [],
  soft: [],
  languages: [],
  tools: [],
};

// ---- AI Company Intelligence ----

export type FitRecommendationBadge = "Strong Fit" | "Good Fit" | "Proceed with Caution";

export interface CompanyRecommendation {
  badge: FitRecommendationBadge;
  headline: string;
  explanation: string;
}

export interface CompanyProfileInfo {
  name: string;
  logo?: string;
  industry: string;
  size: string;
  founded: string;
  headquarters: string;
  ownership: string;
  website: string;
  careers: string;
  linkedin: string;
  description: string;
  hiringStatus: string;
}

export interface CompanyAISummary {
  overview: string;
  products: string;
  industryPosition: string;
  growth: string;
  culture: string;
  hiringFocus: string;
}

export interface HiringInsightsInfo {
  status: string;
  trend: string;
  departments: string[];
  locations: string[];
  remotePolicy: string;
  growthPercentage: string;
}

export interface CompanyNewsItem {
  type: string;
  title: string;
  summary: string;
  date?: string;
}

export interface CareerInsightsInfo {
  whyApply: string;
  advantages: string[];
  challenges: string[];
  bestFor: string;
  notBestFor: string;
  growthPotential: string;
}

export interface ConfidenceReason {
  factor: string;
  score: number;
  explanation: string;
}

export interface ApplicationConfidenceInfo {
  score: number;
  label: string;
  reasons: ConfidenceReason[];
}

export interface QuickCompanyLinksInfo {
  website: string;
  careers: string;
  linkedin: string;
  glassdoor: string;
  ambitionbox: string;
  indeed: string;
  levelsfyi: string;
  crunchbase: string;
}

export interface DataConfidenceInfo {
  level: "High" | "Medium";
  label: string;
  sources: string[];
}

export interface DataFreshnessInfo {
  lastUpdated: string;
  sources: string[];
}

export interface CompanyIntelligenceResult {
  recommendation: CompanyRecommendation;
  company: CompanyProfileInfo;
  summary: CompanyAISummary;
  hiring: HiringInsightsInfo;
  techStack: string[];
  news: CompanyNewsItem[];
  careerInsights: CareerInsightsInfo;
  applicationConfidence: ApplicationConfidenceInfo;
  dataConfidence: DataConfidenceInfo;
  dataFreshness: DataFreshnessInfo;
  links: QuickCompanyLinksInfo;
}


