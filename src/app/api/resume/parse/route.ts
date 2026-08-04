import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { parseResume } from "@/lib/ai/orchestrator";
import { ensureProfile } from "@/lib/profile";
import { checkRateLimit } from "@/lib/rate-limit";
import { rateLimitError } from "@/lib/api-error";
import { parseBody, ResumeParsSchema } from "@/lib/validation";
import { EMPTY_PERSONAL_INFO, EMPTY_SKILLS } from "@/types";
import type { PersonalInfo, Skills } from "@/types";

import { isSupabaseConfigured, uploadFile } from "@/lib/supabase";

// Rate limit: 10 uploads per user per hour.
const RATE_LIMIT = { windowMs: 60 * 60 * 1000, max: 10 };

// POST: accepts { fileName, fileType, fileData (base64) }
// Stores the file, extracts text, runs AI parser, and writes parsed structured
// data into the profile (merge: overwrites sections that were parsed with high/medium
// confidence; leaves empty sections untouched).
export const POST = withAuth(async (user, req) => {
  const { allowed, resetAt } = checkRateLimit(`parse:${user.id}`, RATE_LIMIT);
  if (!allowed) return rateLimitError(resetAt);

  const bodyParsed = await parseBody(req, ResumeParsSchema);
  if (!bodyParsed.ok) {
    return NextResponse.json({ error: bodyParsed.error }, { status: bodyParsed.status });
  }
  const { fileName, fileType, fileData } = bodyParsed.data;

  const sizeBytes = Math.ceil((fileData.length * 3) / 4);
  if (sizeBytes > 5 * 1024 * 1024) {
    return NextResponse.json(
      { error: "File exceeds 5 MB limit" },
      { status: 413 }
    );
  }

  const buf = Buffer.from(fileData, "base64");
  let dbFileData = fileData; // Fallback to base64 string

  // If Supabase Storage is configured, upload the file and store metadata + storage path/URL
  if (isSupabaseConfigured) {
    try {
      const mime = fileType || "application/octet-stream";
      const uploadResult = await uploadFile(user.id, fileName, buf, mime);
      if (uploadResult) {
        // Store JSON string containing URL and Path instead of raw binary string
        dbFileData = JSON.stringify({
          storage: "supabase",
          path: uploadResult.path,
          url: uploadResult.url,
        });
      }
    } catch (uploadError) {
      console.error("[parse] Supabase upload failed, falling back to base64 db storage:", uploadError);
    }
  }

  // Store the uploaded file
  const uploaded = await db.uploadedFile.create({
    data: {
      userId: user.id,
      fileName,
      fileType: fileType ?? "application/octet-stream",
      fileSize: sizeBytes,
      fileData: dbFileData,
    },
  });

  // Extract text — detect format from MIME type, file extension, AND magic bytes.
  const typeHint = `${fileType ?? ""} ${fileName ?? ""}`.toLowerCase();
  let text = "";
  try {
    const buf = Buffer.from(fileData, "base64");

    // Magic byte detection (most reliable):
    // PDF: starts with %PDF (25 50 44 46)
    // DOCX/XLSX/PPTX (ZIP): starts with PK (50 4B 03 04)
    const isPdfMagic = buf.length > 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
    const isZipMagic = buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05);

    // Detect format: check magic bytes first, then MIME type, then extension
    const isPdf = isPdfMagic || /pdf/.test(typeHint);
    const isDocx = (isZipMagic && (/docx|word|\.docx/.test(typeHint))) || /docx|wordprocessingml/.test(typeHint);
    const isZipButNotDocx = isZipMagic && !isDocx; // might be a different Office format

    if (isPdf) {
      // Use unpdf (modern, workerless PDF parsing that works in Next.js)
      const { extractText } = await import("unpdf");
      const uint8 = new Uint8Array(buf);
      const result = await extractText(uint8, { mergePages: true });
      text = result.text ?? "";
    } else if (isDocx) {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: buf });
      text = result.value ?? "";
    } else if (isZipMagic) {
      // ZIP file but not clearly DOCX — try mammoth anyway (handles .docx without proper extension)
      try {
        const mammoth = await import("mammoth");
        const result = await mammoth.extractRawText({ buffer: buf });
        text = result.value ?? "";
      } catch {
        text = buf.toString("utf8");
      }
    } else {
      // assume plain text
      text = buf.toString("utf8");
    }

    console.info(`[parse] File: ${fileName}, type: ${fileType}, magic: PDF=${isPdfMagic} ZIP=${isZipMagic}, extracted ${text.length} chars`);
  } catch (e) {
    console.error(`[parse] Text extraction failed for ${fileName} (${fileType}):`, e instanceof Error ? e.message : e);
    return NextResponse.json(
      {
        error: `Unable to read this file. Make sure it's a valid PDF or DOCX. Detected type: ${fileType || "unknown"}`,
      },
      { status: 422 }
    );
  }

  if (!text.trim()) {
    return NextResponse.json(
      { error: "No readable text found in the file." },
      { status: 422 }
    );
  }

  // Parse with AI
  let parsed;
  try {
    parsed = await parseResume(text);
  } catch (e) {
    console.error("[parse] AI parsing failed:", e);
    return NextResponse.json(
      { error: "We couldn't parse this resume. Please try again or enter your profile manually." },
      { status: 502 }
    );
  }

  // Merge into profile. `ensureProfile` returns the typed Profile where
  // personalInfo/skills are already parsed objects.
  const profile = await ensureProfile(user.id);
  const existingPersonal: PersonalInfo = {
    ...EMPTY_PERSONAL_INFO,
    ...(profile.personalInfo ?? {}),
  };
  const existingSkills: Skills = {
    ...EMPTY_SKILLS,
    ...(profile.skills ?? {}),
  };

  const personalInfo: PersonalInfo = {
    name: parsed.personalInfo.name || existingPersonal.name,
    email: parsed.personalInfo.email || existingPersonal.email,
    phone: parsed.personalInfo.phone || existingPersonal.phone,
    location: parsed.personalInfo.location || existingPersonal.location,
    linkedin: parsed.personalInfo.linkedin || existingPersonal.linkedin,
    portfolio: parsed.personalInfo.portfolio || existingPersonal.portfolio,
    title: parsed.personalInfo.title || existingPersonal.title,
  };
  const skills: Skills = {
    technical: mergeUnique(existingSkills.technical, parsed.skills.technical),
    soft: mergeUnique(existingSkills.soft, parsed.skills.soft),
    languages: mergeUnique(existingSkills.languages, parsed.skills.languages),
    tools: mergeUnique(existingSkills.tools, parsed.skills.tools),
  };

  await db.$transaction(async (tx) => {
    await tx.profile.update({
      where: { userId: user.id },
      data: {
        personalInfo: JSON.stringify(personalInfo),
        summary: parsed.summary || profile.summary,
        skills: JSON.stringify(skills),
        confidence: JSON.stringify(parsed.confidence ?? {}),
      },
    });

    // Replace experiences/education/projects/certs/awards if parsed
    if (parsed.experiences?.length) {
      await tx.experience.deleteMany({ where: { profileId: profile.id } });
      await tx.experience.createMany({
        data: parsed.experiences.map((e, i) => ({
          profileId: profile.id,
          title: e.title,
          company: e.company,
          location: e.location ?? "",
          startDate: e.startDate ?? "",
          endDate: e.endDate ?? "",
          current: e.current ?? false,
          bulletPoints: JSON.stringify(e.bulletPoints ?? []),
          sortOrder: i,
        })),
      });
    }
    if (parsed.education?.length) {
      await tx.education.deleteMany({ where: { profileId: profile.id } });
      await tx.education.createMany({
        data: parsed.education.map((e, i) => ({
          profileId: profile.id,
          degree: e.degree,
          institution: e.institution,
          location: e.location ?? "",
          graduationDate: e.graduationDate ?? "",
          gpa: e.gpa ?? "",
          sortOrder: i,
        })),
      });
    }
    if (parsed.projects?.length) {
      await tx.project.deleteMany({ where: { profileId: profile.id } });
      await tx.project.createMany({
        data: parsed.projects.map((p, i) => ({
          profileId: profile.id,
          title: p.title,
          description: p.description ?? "",
          technologies: JSON.stringify(p.technologies ?? []),
          url: p.url ?? "",
          startDate: p.startDate ?? "",
          endDate: p.endDate ?? "",
          sortOrder: i,
        })),
      });
    }
    if (parsed.certifications?.length) {
      await tx.certification.deleteMany({ where: { profileId: profile.id } });
      await tx.certification.createMany({
        data: parsed.certifications.map((c, i) => ({
          profileId: profile.id,
          name: c.name,
          issuer: c.issuer ?? "",
          issueDate: c.issueDate ?? "",
          credentialId: c.credentialId ?? "",
          sortOrder: i,
        })),
      });
    }
    if (parsed.awards?.length) {
      await tx.award.deleteMany({ where: { profileId: profile.id } });
      await tx.award.createMany({
        data: parsed.awards.map((a, i) => ({
          profileId: profile.id,
          title: a.title,
          issuer: a.issuer ?? "",
          date: a.date ?? "",
          description: a.description ?? "",
          sortOrder: i,
        })),
      });
    }

    // Mark onboarding progress
    await tx.user.update({
      where: { id: user.id },
      data: { onboardingStep: Math.max(user.onboardingStep, 2) },
    });
  });

  return NextResponse.json({
    fileId: uploaded.id,
    parsed,
    extractedTextPreview: text.slice(0, 500),
  });
});

function mergeUnique(a: string[], b: string[]): string[] {
  const set = new Set(a.map((s) => s.toLowerCase().trim()));
  const out = [...a];
  for (const s of b) {
    const t = s.trim();
    if (t && !set.has(t.toLowerCase())) {
      out.push(t);
      set.add(t.toLowerCase());
    }
  }
  return out;
}
