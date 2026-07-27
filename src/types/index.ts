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

export interface MatchAnalysis {
  overall: number; // 0..100
  categories: MatchCategory[];
  matchedKeywords: string[];
  missingKeywords: string[];
  suggestions: Suggestion[];
  fitSummary: string;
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
  | "shrikant"       // LaTeX-style: ALL CAPS name, blue section headers, justified text
  | "modern_blue"    // Modern: centered name, blue accents, dash bullets
  | "sidebar"        // Two-column sidebar: left panel + right content
  | "ice"            // Minimal academic: small-caps name, thin rules, compact
  | "scimics";       // Bold headers, research-style, company+date same row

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
  | "interviewing"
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


