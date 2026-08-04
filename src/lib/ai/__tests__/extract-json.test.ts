/**
 * Unit tests for extractJson (from orchestrator.ts)
 *
 * Tests the JSON extraction utility that parses AI model responses.
 * Edge cases: markdown fences, extra prose, partial JSON, nested objects,
 * arrays, empty string.
 */

import { describe, it, expect } from "vitest";
import { extractJson } from "../extract-json";

describe("extractJson", () => {
  it("parses a plain JSON object", () => {
    const result = extractJson<{ score: number }>('{"score": 85}');
    expect(result).toEqual({ score: 85 });
  });

  it("parses a JSON array", () => {
    const result = extractJson<string[]>('["a", "b", "c"]');
    expect(result).toEqual(["a", "b", "c"]);
  });

  it("extracts JSON from markdown code fences", () => {
    const raw = `Here is the analysis:\n\`\`\`json\n{"score": 72, "match": true}\n\`\`\``;
    const result = extractJson<{ score: number; match: boolean }>(raw);
    expect(result.score).toBe(72);
    expect(result.match).toBe(true);
  });

  it("extracts JSON from prose with leading/trailing text", () => {
    const raw = `The ATS analysis is complete. {"overall": 60, "tier": "good"} End of report.`;
    const result = extractJson<{ overall: number; tier: string }>(raw);
    expect(result.overall).toBe(60);
  });

  it("handles deeply nested objects", () => {
    const raw = `{"a": {"b": {"c": [1, 2, 3]}}}`;
    const result = extractJson<{ a: { b: { c: number[] } } }>(raw);
    expect(result.a.b.c).toEqual([1, 2, 3]);
  });

  it("handles objects with escaped strings", () => {
    const raw = `{"message": "hello \\"world\\""}`;
    const result = extractJson<{ message: string }>(raw);
    expect(result.message).toBe('hello "world"');
  });

  it("throws on empty input", () => {
    expect(() => extractJson("")).toThrow("Empty AI response");
  });

  it("throws when no JSON structure is found", () => {
    expect(() => extractJson("This is just plain text with no JSON")).toThrow();
  });

  it("handles JSON with unicode characters", () => {
    const raw = `{"name": "Résumé", "skills": ["TypeScript", "Python"]}`;
    const result = extractJson<{ name: string; skills: string[] }>(raw);
    expect(result.name).toBe("Résumé");
    expect(result.skills).toContain("TypeScript");
  });

  it("extracts the first JSON block when multiple are present", () => {
    // Should grab the first complete JSON object
    const raw = `First: {"score": 80} Second: {"score": 90}`;
    const result = extractJson<{ score: number }>(raw);
    expect(result.score).toBe(80);
  });
});
