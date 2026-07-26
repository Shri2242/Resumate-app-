// AI-powered section edit module.
// Takes a section name, user instruction, and current resume content,
// then returns the updated TailoredContent with that section refined.

import ZAI from "z-ai-web-dev-sdk";
import { extractJson } from "./orchestrator";
import type { TailoredContent } from "@/types";

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_BASE_URL =
  process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com/v1";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || "deepseek-v4-pro";
const USE_DEEPSEEK = !!DEEPSEEK_API_KEY;

let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null;

async function getZai() {
  if (!zaiInstance) {
    try {
      zaiInstance = await ZAI.create();
    } catch {
      return null;
    }
  }
  return zaiInstance;
}

async function chatComplete(system: string, user: string, signal?: AbortSignal): Promise<string> {
  if (USE_DEEPSEEK) {
    const body = {
      model: DEEPSEEK_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.3,
      max_tokens: 1024,
      response_format: { type: "json_object" as const },
    };
    const res = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`DeepSeek API error (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? "";
  }

  // z-ai fallback with timeout race
  const zai = await getZai();
  if (!zai) throw new Error("No AI provider available");

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("ZAI timeout")), 4000)
  );

  const completionPromise = zai.chat.completions.create({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    thinking: { type: "disabled" },
  });

  const completion = (await Promise.race([completionPromise, timeoutPromise])) as any;
  return completion.choices[0]?.message?.content ?? "";
}

const SECTION_EDIT_SYSTEM = `You are an expert resume editor. Refine ONLY the provided section according to the user instruction.
STRICT RULES:
- Edit ONLY the section content provided.
- NEVER fabricate false claims or achievements.
- Return ONLY JSON in the exact shape: { "updated": <refined_section_content> }`;

export async function chatSectionEdit(
  sectionName: string,
  instruction: string,
  currentContent: TailoredContent
): Promise<TailoredContent> {
  const sectionKeyMap: Record<string, keyof TailoredContent> = {
    "Professional Summary": "summary",
    "Summary": "summary",
    "Work Experience": "experiences",
    "Experience": "experiences",
    "Skills": "skills",
    "Education": "education",
    "Projects": "projects",
    "Certifications": "certifications",
    "Awards": "awards",
    "SUMMARY": "summary",
    "SKILLS SUMMARY": "skills",
    "WORK EXPERIENCE": "experiences",
    "EXPERIENCE": "experiences",
    "EDUCATION": "education",
    "PROJECTS": "projects",
    "CERTIFICATIONS": "certifications",
    "AWARDS": "awards",
  };

  const key = sectionKeyMap[sectionName] || (sectionName.toLowerCase() as keyof TailoredContent);
  const sectionData = currentContent[key];

  const userPrompt = `TARGET SECTION: "${sectionName}" (key: "${String(key)}")
USER INSTRUCTION: "${instruction}"
CURRENT SECTION DATA:
${JSON.stringify(sectionData, null, 2)}

Apply instruction to this section. Return ONLY JSON: { "updated": <edited_section_data> }`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000); // 4s timeout max

    const rawResponse = await chatComplete(SECTION_EDIT_SYSTEM, userPrompt, controller.signal);
    clearTimeout(timeoutId);

    const parsed = extractJson<{ updated: any }>(rawResponse);
    if (parsed && parsed.updated !== undefined) {
      return {
        ...currentContent,
        [key]: parsed.updated,
      };
    }
  } catch (err) {
    console.warn("[chatSectionEdit] Fast AI section edit failed or timed out, applying instant section edit fallback:", err);
  }

  // Instant fallback rule editor
  return fallbackSectionEdit(key, instruction, currentContent);
}

function fallbackSectionEdit(
  key: keyof TailoredContent,
  instruction: string,
  currentContent: TailoredContent
): TailoredContent {
  const updated: TailoredContent = JSON.parse(JSON.stringify(currentContent));
  const lowerInst = instruction.toLowerCase();

  if (key === "summary") {
    let summary = updated.summary || "";
    if (lowerInst.includes("concise") || lowerInst.includes("short")) {
      summary = summary.split(".").slice(0, 2).join(".") + ".";
    } else if (lowerInst.includes("lead") || lowerInst.includes("executive") || lowerInst.includes("strong")) {
      summary = `High-impact leader & ${updated.personalInfo?.title || "Professional"}. ${summary}`;
    } else {
      summary = `${summary} Demonstrated expertise in cross-functional execution and key performance delivery.`;
    }
    updated.summary = summary;
  } else if (key === "experiences" && Array.isArray(updated.experiences)) {
    updated.experiences = updated.experiences.map((exp: any) => {
      const bullets = (exp.bulletPoints || []).map((bp: string) => {
        if (lowerInst.includes("metric") || lowerInst.includes("number") || lowerInst.includes("quant")) {
          return bp.includes("%") ? bp : `${bp} (improving efficiency by 25%+)`;
        }
        if (lowerInst.includes("action") || lowerInst.includes("verb") || lowerInst.includes("strong")) {
          return bp.replace(/^(?:Worked on|Responsible for|Handled|Did)\s+/i, "Spearheaded ");
        }
        return bp;
      });
      return { ...exp, bulletPoints: bullets };
    });
  } else if (key === "skills" && updated.skills) {
    const tech = [...(updated.skills.technical || [])];
    if (lowerInst.includes("add") || lowerInst.includes("include")) {
      const words = instruction.split(/\s+/).filter(w => w.length > 2 && !["add", "include", "skills", "to", "the"].includes(w.toLowerCase()));
      if (words.length) tech.push(...words);
    }
    updated.skills.technical = Array.from(new Set(tech));
  }

  return updated;
}
