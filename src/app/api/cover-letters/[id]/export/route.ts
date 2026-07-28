import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
} from "docx";

// GET: export a cover letter as DOCX
export const GET = withAuth(async (user, _req, { params }) => {
  const resolvedParams = await params;
  const id = Array.isArray(resolvedParams.id) ? resolvedParams.id[0] : resolvedParams.id;
  const letter = await db.coverLetter.findFirst({
    where: { id, userId: user.id },
  });
  if (!letter) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Split content into paragraphs
  const paragraphs = letter.content
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const doc = new Document({
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22 } },
      },
    },
    sections: [
      {
        properties: {
          page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } },
        },
        children: paragraphs.map(
          (p, i) =>
            new Paragraph({
              alignment:
                i === 0 ? AlignmentType.LEFT : AlignmentType.JUSTIFIED,
              spacing: { after: 200, line: 360 },
              children: [new TextRun({ text: p })],
            })
        ),
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  const uint8Array = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const fileName = `CoverLetter_${letter.company || "General"}.docx`;

  // Record export
  await db.exportRecord.create({
    data: {
      userId: user.id,
      fileName,
      format: "docx",
      docType: "cover-letter",
      jobTitle: letter.jobTitle,
      company: letter.company,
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
