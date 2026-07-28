import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
} from "docx";
import type { TailoredContent, PersonalInfo } from "@/types";

// POST: { versionId } or { content: TailoredContent, jobTitle, company }
// Returns a .docx file download.
export const POST = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { versionId, content, jobTitle, company } = body as {
    versionId?: string;
    content?: TailoredContent;
    jobTitle?: string;
    company?: string;
  };

  let tailored: TailoredContent;
  let metaJobTitle = jobTitle ?? "";
  let metaCompany = company ?? "";
  let templateId = "modern";

  if (versionId) {
    const v = await db.resumeVersion.findFirst({
      where: { id: versionId, userId: user.id },
    });
    if (!v)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    tailored = JSON.parse(v.tailoredContent || "{}");
    metaJobTitle = v.jobTitle || jobTitle || "";
    metaCompany = v.company || company || "";
    templateId = v.templateId;
  } else if (content) {
    tailored = content;
  } else {
    return NextResponse.json(
      { error: "versionId or content required" },
      { status: 400 }
    );
  }

  const doc = buildDocx(tailored, templateId);
  const buffer = await Packer.toBuffer(doc);
  const uint8Array = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  // Record export
  const fileName = sanitizeFileName(
    `${tailored.personalInfo.name || "Resume"}_Resume_${metaCompany || "General"}.docx`
  );
  await db.exportRecord.create({
    data: {
      userId: user.id,
      fileName,
      format: "docx",
      docType: "resume",
      jobTitle: metaJobTitle,
      company: metaCompany,
    },
  });

  return new NextResponse(uint8Array as BodyInit, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Length": buffer.byteLength.toString(),
    },
  });
});

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_\-\. ]/g, "_").replace(/\s+/g, "_");
}

function buildDocx(t: TailoredContent, templateId: string) {
  const p = t.personalInfo;
  const isClassic = templateId === "classic";
  const accent = isClassic ? "1e293b" : "2563eb";
  const children: Paragraph[] = [];

  // Header
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: p.name || "Your Name",
          bold: true,
          size: isClassic ? 36 : 32,
        }),
      ],
    })
  );
  const contactLine = [p.title, p.email, p.phone, p.location, p.linkedin, p.portfolio]
    .filter(Boolean)
    .join("  •  ");
  if (contactLine) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: contactLine, size: 18, color: "64748b" })],
        spacing: { after: 200 },
      })
    );
  }

  if (t.summary) {
    children.push(sectionHeading("Professional Summary", accent, isClassic));
    children.push(
      new Paragraph({
        children: [new TextRun({ text: t.summary, size: 20 })],
        spacing: { after: 200 },
      })
    );
  }

  if (t.experiences?.length) {
    children.push(sectionHeading("Work Experience", accent, isClassic));
    for (const e of t.experiences) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: e.title, bold: true, size: 22 }),
            new TextRun({ text: `  —  ${e.company}`, size: 22, color: "475569" }),
          ],
          spacing: { before: 120, after: 40 },
        })
      );
      const dates = [e.startDate, e.current ? "Present" : e.endDate]
        .filter(Boolean)
        .join(" – ");
      if (dates || e.location) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: [dates, e.location].filter(Boolean).join("  |  "),
                italics: true,
                size: 18,
                color: "64748b",
              }),
            ],
            spacing: { after: 60 },
          })
        );
      }
      for (const b of e.bulletPoints) {
        children.push(
          new Paragraph({
            text: b,
            bullet: { level: 0 },
            spacing: { after: 40 },
            children: [new TextRun({ text: b, size: 20 })],
          })
        );
      }
    }
  }

  if (t.education?.length) {
    children.push(sectionHeading("Education", accent, isClassic));
    for (const e of t.education) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: e.degree, bold: true, size: 22 }),
            ...(e.institution
              ? [new TextRun({ text: `  —  ${e.institution}`, size: 22, color: "475569" })]
              : []),
          ],
          spacing: { before: 80, after: 20 },
        })
      );
      const meta = [e.graduationDate, e.gpa && `GPA: ${e.gpa}`, e.location]
        .filter(Boolean)
        .join("  |  ");
      if (meta) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: meta, italics: true, size: 18, color: "64748b" })],
          })
        );
      }
    }
  }

  const skills = t.skills;
  if (skills && (skills.technical.length || skills.tools.length || skills.soft.length || skills.languages.length)) {
    children.push(sectionHeading("Skills", accent, isClassic));
    const lines: { label: string; items: string[] }[] = [];
    if (skills.technical.length) lines.push({ label: "Technical", items: skills.technical });
    if (skills.tools.length) lines.push({ label: "Tools", items: skills.tools });
    if (skills.soft.length) lines.push({ label: "Soft Skills", items: skills.soft });
    if (skills.languages.length) lines.push({ label: "Languages", items: skills.languages });
    for (const l of lines) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${l.label}: `, bold: true, size: 20 }),
            new TextRun({ text: l.items.join(", "), size: 20 }),
          ],
          spacing: { after: 40 },
        })
      );
    }
  }

  if (t.projects?.length) {
    children.push(sectionHeading("Projects", accent, isClassic));
    for (const pr of t.projects) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: pr.title, bold: true, size: 22 }),
            ...(pr.technologies?.length
              ? [new TextRun({ text: `  (${pr.technologies.join(", ")})`, size: 18, color: "64748b" })]
              : []),
          ],
          spacing: { before: 80, after: 20 },
        })
      );
      if (pr.description) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: pr.description, size: 20 })],
            spacing: { after: 40 },
          })
        );
      }
    }
  }

  if (t.certifications?.length) {
    children.push(sectionHeading("Certifications", accent, isClassic));
    for (const c of t.certifications) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: c.name, bold: true, size: 20 }),
            ...(c.issuer ? [new TextRun({ text: `  —  ${c.issuer}`, size: 20, color: "475569" })] : []),
            ...(c.issueDate ? [new TextRun({ text: `  |  ${c.issueDate}`, size: 18, color: "64748b" })] : []),
          ],
          spacing: { after: 40 },
        })
      );
    }
  }

  if (t.awards?.length) {
    children.push(sectionHeading("Awards & Achievements", accent, isClassic));
    for (const a of t.awards) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: a.title, bold: true, size: 20 }),
            ...(a.issuer ? [new TextRun({ text: `  —  ${a.issuer}`, size: 20, color: "475569" })] : []),
          ],
          spacing: { after: 40 },
        })
      );
      if (a.description) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: a.description, size: 20 })],
            spacing: { after: 40 },
          })
        );
      }
    }
  }

  return new Document({
    styles: {
      default: {
        document: { run: { font: isClassic ? "Georgia" : "Calibri" } },
      },
    },
    sections: [{ children }],
  });
}

function sectionHeading(text: string, color: string, classic: boolean) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 120 },
    children: [
      new TextRun({ text, bold: true, size: 24, color, allCaps: !classic }),
    ],
  });
}
