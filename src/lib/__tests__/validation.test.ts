/**
 * Unit tests for Zod validation schemas (validation.ts)
 *
 * Verifies that each schema correctly accepts valid input and rejects
 * invalid input — this confirms our runtime guards work as intended.
 */

import { describe, it, expect } from "vitest";
import {
  LoginSchema,
  RegisterSchema,
  AnalysisMatchSchema,
  TailorResumeSchema,
  BulkTailorSchema,
  ResumeParsSchema,
} from "../validation";

// ---- LoginSchema ----

describe("LoginSchema", () => {
  it("accepts valid credentials", () => {
    const result = LoginSchema.safeParse({ email: "user@example.com", password: "secret" });
    expect(result.success).toBe(true);
  });

  it("rejects missing email", () => {
    const result = LoginSchema.safeParse({ password: "secret" });
    expect(result.success).toBe(false);
  });

  it("rejects invalid email format", () => {
    const result = LoginSchema.safeParse({ email: "not-an-email", password: "secret" });
    expect(result.success).toBe(false);
  });

  it("rejects empty password", () => {
    const result = LoginSchema.safeParse({ email: "user@example.com", password: "" });
    expect(result.success).toBe(false);
  });
});

// ---- RegisterSchema ----

describe("RegisterSchema", () => {
  it("accepts valid registration", () => {
    const result = RegisterSchema.safeParse({
      email: "user@example.com",
      password: "SecurePass1",
      name: "Alice",
    });
    expect(result.success).toBe(true);
  });

  it("rejects passwords shorter than 8 chars", () => {
    const result = RegisterSchema.safeParse({
      email: "user@example.com",
      password: "short",
      name: "Alice",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty name", () => {
    const result = RegisterSchema.safeParse({
      email: "user@example.com",
      password: "SecurePass1",
      name: "",
    });
    expect(result.success).toBe(false);
  });
});

// ---- AnalysisMatchSchema ----

describe("AnalysisMatchSchema", () => {
  it("accepts a valid job description", () => {
    const result = AnalysisMatchSchema.safeParse({
      description: "We are looking for a senior software engineer with 5+ years experience.",
    });
    expect(result.success).toBe(true);
  });

  it("rejects descriptions shorter than 20 chars", () => {
    const result = AnalysisMatchSchema.safeParse({ description: "Too short" });
    expect(result.success).toBe(false);
  });

  it("accepts optional fields", () => {
    const result = AnalysisMatchSchema.safeParse({
      description: "We are looking for a senior software engineer with 5+ years experience.",
      jobTitle: "Senior Engineer",
      company: "Acme Corp",
      location: "Remote",
    });
    expect(result.success).toBe(true);
  });

  it("accepts empty string for url", () => {
    const result = AnalysisMatchSchema.safeParse({
      description: "We are looking for a senior software engineer with 5+ years experience.",
      url: "",
    });
    expect(result.success).toBe(true);
  });
});

// ---- TailorResumeSchema ----

describe("TailorResumeSchema", () => {
  it("accepts a valid jobAnalysisId", () => {
    const result = TailorResumeSchema.safeParse({ jobAnalysisId: "clxyz123abc" });
    expect(result.success).toBe(true);
  });

  it("rejects missing jobAnalysisId", () => {
    const result = TailorResumeSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects empty string jobAnalysisId", () => {
    const result = TailorResumeSchema.safeParse({ jobAnalysisId: "" });
    expect(result.success).toBe(false);
  });
});

// ---- BulkTailorSchema ----

describe("BulkTailorSchema", () => {
  it("accepts 1–10 valid IDs", () => {
    const result = BulkTailorSchema.safeParse({
      jobAnalysisIds: ["id1", "id2", "id3"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty array", () => {
    const result = BulkTailorSchema.safeParse({ jobAnalysisIds: [] });
    expect(result.success).toBe(false);
  });

  it("rejects more than 10 IDs", () => {
    const result = BulkTailorSchema.safeParse({
      jobAnalysisIds: Array.from({ length: 11 }, (_, i) => `id${i}`),
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty string IDs within the array", () => {
    const result = BulkTailorSchema.safeParse({ jobAnalysisIds: ["valid", ""] });
    expect(result.success).toBe(false);
  });
});

// ---- ResumeParsSchema ----

describe("ResumeParsSchema", () => {
  it("accepts a valid resume upload", () => {
    const result = ResumeParsSchema.safeParse({
      fileName: "resume.pdf",
      fileType: "application/pdf",
      fileData: "dGVzdA==", // base64 "test"
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing fileName", () => {
    const result = ResumeParsSchema.safeParse({
      fileData: "dGVzdA==",
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing fileData", () => {
    const result = ResumeParsSchema.safeParse({
      fileName: "resume.pdf",
    });
    expect(result.success).toBe(false);
  });
});
