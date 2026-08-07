/**
 * Shared Zod request-body schemas for all API routes.
 *
 * Using Zod for runtime validation (not just TypeScript `as` casts) ensures
 * malformed payloads are rejected before reaching business logic.
 */
import { z } from "zod";

// ---- Auth ----

export const LoginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export const RegisterSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(1, "Name is required").max(100),
});

// ---- Analysis ----

export const AnalysisMatchSchema = z.object({
  description: z
    .string()
    .min(20, "Job description must be at least 20 characters"),
  jobTitle: z.string().max(200).optional(),
  company: z.string().max(200).optional(),
  location: z.string().max(200).optional(),
  url: z.string().url().optional().or(z.literal("")),
});

// ---- Tailor ----

export const TailorResumeSchema = z.object({
  jobAnalysisId: z.string().min(1, "jobAnalysisId is required"),
});

export const BulkTailorSchema = z.object({
  jobAnalysisIds: z
    .array(z.string().min(1))
    .min(1, "At least one jobAnalysisId is required")
    .max(10, "Maximum 10 jobs per bulk operation"),
});

// ---- Cover letter ----

export const CoverLetterSchema = z.object({
  jobAnalysisId: z.string().min(1, "jobAnalysisId is required"),
  tone: z.enum(["professional", "friendly", "confident", "concise"]).optional(),
  length: z.enum(["short", "medium", "long"]).optional(),
  template: z.string().max(50).optional(),
});

// ---- Resume parse ----

export const ResumeParsSchema = z.object({
  fileName: z.string().min(1, "fileName is required").max(255),
  fileType: z.string().max(100).optional(),
  fileData: z.string().min(1, "fileData is required"), // base64
});

// ---- Section edit ----

export const SectionEditSchema = z.object({
  jobAnalysisId: z.string().min(1, "jobAnalysisId is required"),
  section: z.string().min(1, "section is required"),
  instruction: z.string().min(1, "instruction is required").max(2000),
});

// ---- Settings ----

export const SettingsSchema = z.object({
  defaultTemplate: z.string().max(50).optional(),
  defaultFormat: z.enum(["pdf", "docx"]).optional(),
  coverLetterTone: z
    .enum(["professional", "friendly", "confident", "concise"])
    .optional(),
  coverLetterLength: z.enum(["short", "medium", "long"]).optional(),
  autoDetect: z.boolean().optional(),
  aiAggressiveness: z.enum(["conservative", "balanced", "aggressive"]).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
});

// ---- Onboarding ----

export const OnboardingSchema = z.object({
  step: z.number().int().min(1).max(3).optional(),
  complete: z.boolean().optional(),
  name: z.string().max(100).optional(),
});

// ---- Helpers ----

/**
 * Parse and validate a request body against a Zod schema.
 * Returns `{ ok: true, data }` on success or `{ ok: false, error, status }` on failure.
 * Use the `ok` discriminant to narrow the type in callers.
 */
export async function parseBody<T>(
  req: Request,
  schema: z.ZodType<T>
): Promise<
  | { ok: true; data: T; error?: never; status?: never }
  | { ok: false; data?: never; error: string; status: number }
> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, error: "Invalid JSON body", status: 400 };
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    const message = result.error.issues
      .map((e) => `${e.path.join(".") || "field"}: ${e.message}`)
      .join("; ");
    return { ok: false, error: message, status: 422 };
  }

  return { ok: true, data: result.data };
}
