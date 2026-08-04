import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import type { TailoredContent, TemplateId } from "@/types";

export const POST = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { versionId, content, jobTitle, company, templateId: bodyTemplateId } = body as {
    versionId?: string;
    content?: TailoredContent;
    jobTitle?: string;
    company?: string;
    templateId?: TemplateId;
  };

  let tailored: TailoredContent;
  let metaJobTitle = jobTitle ?? "";
  let metaCompany = company ?? "";
  let selectedTemplateId: TemplateId = bodyTemplateId || "shrikant";

  if (versionId) {
    const v = await db.resumeVersion.findFirst({
      where: { id: versionId, userId: user.id },
    });
    if (!v) return NextResponse.json({ error: "Not found" }, { status: 404 });
    tailored = JSON.parse(v.tailoredContent || "{}");
    metaJobTitle = v.jobTitle || jobTitle || "";
    metaCompany = v.company || company || "";
    if (v.templateId) selectedTemplateId = (v.templateId as TemplateId);
  } else if (content) {
    tailored = content;
  } else {
    return NextResponse.json({ error: "versionId or content required" }, { status: 400 });
  }

  if (bodyTemplateId) {
    selectedTemplateId = bodyTemplateId;
  }

  const pdfBytes = buildResumePdf(tailored, selectedTemplateId);
  const fileName = safeName(`${tailored.personalInfo?.name || "Resume"}_Resume_${metaCompany || "General"}.pdf`);

  await db.exportRecord.create({
    data: { userId: user.id, fileName, format: "pdf", docType: "resume", jobTitle: metaJobTitle, company: metaCompany },
  });

  return new NextResponse(pdfBytes as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Length": pdfBytes.byteLength.toString(),
    },
  });
});

function safeName(n: string) {
  return n.replace(/[^a-zA-Z0-9_\-\. ]/g, "_").replace(/\s+/g, "_");
}

// ─────────────────────────────────────────────────────────────────
//  Safe ASCII: convert common Unicode to Latin-1 / ASCII equivalent
// ─────────────────────────────────────────────────────────────────
function safe(t: any): string {
  let val = "";
  if (typeof t === "string") {
    val = t;
  } else if (t !== null && typeof t === "object") {
    val = String(t.name || t.title || t.text || t);
  } else {
    val = String(t || "");
  }
  return val
    .replace(/[\u2014\u2013\u2012]/g, "-")
    .replace(/\u2011/g, "-")
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022|\u2023|\u25CF|\u25E6/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/\u00B7/g, ".")
    .replace(/[^\x00-\xFF]/g, "");
}

function esc(t: string): string {
  return safe(t).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)").replace(/[\r\n]/g, " ");
}

const CHAR_WIDTH_REGULAR = 0.45;
const CHAR_WIDTH_BOLD    = 0.49;

function textWidth(text: string, size: number, bold = false): number {
  return safe(text).length * size * (bold ? CHAR_WIDTH_BOLD : CHAR_WIDTH_REGULAR);
}

function wrap(text: string, maxWidth: number, size: number, bold = false): string[] {
  const words = safe(text).split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? cur + " " + w : w;
    if (textWidth(candidate, size, bold) > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = candidate;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

// Split long URLs or non-spaced strings so they wrap inside sidebar
function wrapUrl(url: string, maxWidth: number, size: number): string[] {
  const spaced = safe(url).replace(/([/._\-])/g, "$1 ");
  return wrap(spaced, maxWidth, size, false).map(l => l.replace(/\s+/g, ""));
}

interface Op {
  type: "text";
  x: number;
  y: number;
  text: string;
  font: "F1" | "F2";   // F1 = Helvetica, F2 = Helvetica-Bold
  size: number;
  color?: string;
  page?: number;
}

interface LineOp {
  type: "line";
  x1: number; y1: number;
  x2: number; y2: number;
  width?: number;
  color?: string;
  page?: number;
}

interface RectOp {
  type: "rect";
  x: number; y: number;
  w: number; h: number;
  color: string;
  page?: number;
}

type DrawOp = Op | LineOp | RectOp;

function normalizeTemplateId(id: string): string {
  switch (id) {
    case "custom1":
    case "classic":
      return "shrikant";
    case "custom2":
    case "finance_banking":
      return "scimics";
    case "modern_pro":
    case "compact_engineering":
      return "modern_blue";
    case "product_manager":
    case "silicon_valley":
      return "sidebar";
    case "minimal_tech":
    case "minimal":
    case "ice":
      return "ice";
    default:
      return id;
  }
}

// ─────────────────────────────────────────────────────────────────
//  Main PDF Router
// ─────────────────────────────────────────────────────────────────
function buildResumePdf(t: TailoredContent, templateId: string = "shrikant"): Uint8Array {
  const PW = 595.28;   // A4 width
  const PH = 841.89;   // A4 height

  const activeId = normalizeTemplateId(templateId);

  if (activeId === "sidebar") {
    return buildSidebarPdf(t, PW, PH);
  }
  if (activeId === "modern_blue") {
    return buildModernBluePdf(t, PW, PH);
  }
  if (activeId === "ice") {
    return buildIcePdf(t, PW, PH);
  }
  if (activeId === "scimics") {
    return buildScimicsPdf(t, PW, PH);
  }

  return buildShrikantPdf(t, PW, PH);
}

// ═════════════════════════════════════════════════════════════════
// 1. SHRIKANT TEMPLATE PDF (LaTeX style: Blue section titles, All Caps header)
// ═════════════════════════════════════════════════════════════════
function buildShrikantPdf(t: TailoredContent, PW: number, PH: number): Uint8Array {
  const ML = 45;
  const MR = PW - 45;
  const CW = MR - ML;
  const ops: DrawOp[] = [];
  let y = PH - 40;
  let currentPage = 0;

  const newPage = () => {
    currentPage++;
    y = PH - 40;
  };

  const p = t.personalInfo || {} as typeof t.personalInfo;
  const gap = (pts: number) => { y -= pts; };
  const addText = (text: string, x: number, yPos: number, font: "F1" | "F2", size: number, color = "0 0 0") => {
    ops.push({ type: "text", x, y: yPos, text: esc(text), font, size, color, page: currentPage });
  };
  const addTextRight = (text: string, xRight: number, yPos: number, font: "F1" | "F2", size: number, color = "0.3 0.3 0.3") => {
    const w = textWidth(text, size, font === "F2");
    addText(text, xRight - w, yPos, font, size, color);
  };
  const addHLine = (yPos: number, color = "0.12 0.23 0.54") => {
    ops.push({ type: "line", x1: ML, y1: yPos, x2: MR, y2: yPos, width: 0.6, color, page: currentPage });
  };
  const addWrapped = (text: string, x: number, startY: number, font: "F1" | "F2", size: number, maxW: number, color = "0 0 0", leading = 1.35): number => {
    const lines = wrap(text, maxW, size, font === "F2");
    let cy = startY;
    for (const l of lines) {
      if (cy < 40) {
        newPage();
        cy = y;
      }
      addText(l, x, cy, font, size, color);
      cy -= size * leading;
    }
    return cy;
  };
  const sectionHeader = (title: string) => {
    gap(10);
    if (y < 60) {
      newPage();
    }
    addText(title.toUpperCase(), ML, y, "F2", 10, "0.12 0.23 0.54");
    y -= 13;
    addHLine(y);
    gap(8);
  };

  // Header
  const name = safe(p.name || "SHRIKANT JAISWAL").toUpperCase();
  addText(name, ML + (CW - textWidth(name, 18, true)) / 2, y, "F2", 18, "0 0 0");
  y -= 22;

  const contactParts = [p.phone, p.email, p.portfolio, p.linkedin].filter(Boolean).map(safe);
  if (contactParts.length) {
    const contact = contactParts.join("  |  ");
    addText(contact, ML + (CW - textWidth(contact, 8, false)) / 2, y, "F1", 8, "0.2 0.2 0.25");
    y -= 12;
  }
  gap(4);

  // Summary
  if (t.summary) {
    if (p.title) {
      y = addWrapped(`${safe(p.title)} | ${t.summary}`, ML, y, "F1", 9, CW, "0.1 0.1 0.15", 1.35);
    } else {
      y = addWrapped(t.summary, ML, y, "F1", 9, CW, "0.1 0.1 0.15", 1.35);
    }
    gap(4);
  }

  // Education
  if (t.education?.length) {
    sectionHeader("EDUCATION");
    for (const ed of t.education) {
      if (y < 50) {
        newPage();
      }
      const leftStr = safe(`${ed.institution || ""}, ${ed.degree || ""}`);
      const rightStr = safe(ed.graduationDate || ed.location || "");

      addText(leftStr, ML, y, "F2", 9.5, "0 0 0");
      if (rightStr) addTextRight(rightStr, MR, y, "F1", 9, "0.3 0.3 0.3");
      y -= 13;
      gap(2);
    }
  }

  // Work Experience
  if (t.experiences?.length) {
    sectionHeader("EXPERIENCE");
    for (const e of t.experiences) {
      if (y < 50) {
        newPage();
      }
      const companyStr = safe(e.company || "");
      const locStr     = safe(e.location ? `(${e.location})` : "");
      const titleStr   = safe(e.title || "");
      const dates      = [safe(e.startDate || ""), e.current ? "Present" : safe(e.endDate || "")].filter(Boolean).join(" - ");

      // Line 1: Company + Location (left), Dates (right)
      const leftRow1 = locStr ? `${companyStr} ${locStr}` : companyStr;
      addText(leftRow1, ML, y, "F2", 9.5, "0 0 0");
      if (dates) addTextRight(dates, MR, y, "F1", 9, "0.3 0.3 0.3");
      y -= 12;

      // Line 2: Role Title (italicized effect via F1)
      if (titleStr) {
        addText(titleStr, ML, y, "F1", 9, "0.2 0.2 0.25");
        y -= 12;
      }

      if (e.bulletPoints?.length) {
        for (const b of e.bulletPoints) {
          if (y < 45) {
            newPage();
          }
          const bLines = wrap(b, CW - 16, 8.5, false);
          addText("-", ML + 6, y, "F1", 8.5, "0.12 0.23 0.54");
          addText(bLines[0], ML + 14, y, "F1", 8.5, "0.1 0.1 0.15");
          y -= 11.5;
          for (let i = 1; i < bLines.length; i++) {
            if (y < 45) {
              newPage();
            }
            addText(bLines[i], ML + 14, y, "F1", 8.5, "0.1 0.1 0.15");
            y -= 11.5;
          }
        }
      }
      gap(4);
    }
  }

  // Skills
  const s = t.skills;
  if (s && (s.technical?.length || s.tools?.length || s.soft?.length || s.languages?.length)) {
    sectionHeader("SKILLS & CERTIFICATION");
    if (s.technical?.length) y = addWrapped(`Technical Skills: ${s.technical.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    if (s.tools?.length)     y = addWrapped(`Tools & Frameworks: ${s.tools.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    if (s.soft?.length)      y = addWrapped(`Soft Skills: ${s.soft.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    if (s.languages?.length) y = addWrapped(`Languages: ${s.languages.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    gap(4);
  }

  // Projects
  if (t.projects?.length) {
    sectionHeader("PROJECTS");
    for (const pr of t.projects) {
      if (y < 50) {
        newPage();
      }
      const titleStr = safe(`${pr.title || ""}${pr.technologies?.length ? " (" + pr.technologies.join(", ") + ")" : ""}`);
      const dates = [safe(pr.startDate || ""), safe(pr.endDate || "")].filter(Boolean).join(" - ");

      addText(titleStr, ML, y, "F2", 9.5, "0 0 0");
      if (dates) addTextRight(dates, MR, y, "F1", 9, "0.3 0.3 0.3");
      y -= 12;

      if (pr.description) {
        y = addWrapped(pr.description, ML, y, "F1", 8.5, CW, "0.15 0.15 0.2", 1.35);
      }
      gap(4);
    }
  }

  return trimmedAssemblePdf(ops, PW, PH);
}

// ═════════════════════════════════════════════════════════════════
// 2. MODERN BLUE TEMPLATE PDF (Shrikant_Jaiswal_Resume_redBus.pdf)
// ═════════════════════════════════════════════════════════════════
function buildModernBluePdf(t: TailoredContent, PW: number, PH: number): Uint8Array {
  const ML = 45;
  const MR = PW - 45;
  const CW = MR - ML;
  const ops: DrawOp[] = [];
  let y = PH - 40;

  const p = t.personalInfo || {} as typeof t.personalInfo;
  const gap = (pts: number) => { y -= pts; };
  const addText = (text: string, x: number, yPos: number, font: "F1" | "F2", size: number, color = "0 0 0") => {
    ops.push({ type: "text", x, y: yPos, text: esc(text), font, size, color });
  };
  const addTextRight = (text: string, xRight: number, yPos: number, font: "F1" | "F2", size: number, color = "0.3 0.3 0.3") => {
    const w = textWidth(text, size, font === "F2");
    addText(text, xRight - w, yPos, font, size, color);
  };
  const addHLine = (yPos: number, color = "0.15 0.39 0.92") => {
    ops.push({ type: "line", x1: ML, y1: yPos, x2: MR, y2: yPos, width: 0.8, color });
  };
  const addWrapped = (text: string, x: number, startY: number, font: "F1" | "F2", size: number, maxW: number, color = "0 0 0", leading = 1.35): number => {
    const lines = wrap(text, maxW, size, font === "F2");
    let cy = startY;
    for (const l of lines) {
      if (cy < 40) break;
      addText(l, x, cy, font, size, color);
      cy -= size * leading;
    }
    return cy;
  };
  const sectionHeader = (title: string) => {
    gap(10);
    if (y < 60) return;
    addText(title.toUpperCase(), ML, y, "F2", 10, "0.15 0.39 0.92");
    y -= 13;
    addHLine(y, "0.57 0.77 0.99");
    gap(8);
  };

  // Header
  const name = safe(p.name || "Shrikant Jaiswal");
  addText(name, ML + (CW - textWidth(name, 22, true)) / 2, y, "F2", 22, "0.06 0.09 0.16");
  y -= 24;

  if (p.title) {
    const tit = safe(p.title);
    addText(tit, ML + (CW - textWidth(tit, 12, true)) / 2, y, "F2", 12, "0.15 0.39 0.92");
    y -= 16;
  }

  const contactParts = [p.email, p.phone, p.linkedin, p.portfolio].filter(Boolean).map(safe);
  if (contactParts.length) {
    const contact = contactParts.join("  |  ");
    addText(contact, ML + (CW - textWidth(contact, 8.5, false)) / 2, y, "F1", 8.5, "0.4 0.45 0.55");
    y -= 12;
  }

  gap(4);
  addHLine(y, "0.15 0.39 0.92");
  gap(10);

  // Summary
  if (t.summary) {
    sectionHeader("PROFESSIONAL SUMMARY");
    y = addWrapped(t.summary, ML, y, "F1", 9, CW, "0.2 0.25 0.3", 1.35);
    gap(4);
  }

  // Work Experience
  if (t.experiences?.length) {
    sectionHeader("WORK EXPERIENCE");
    for (const e of t.experiences) {
      if (y < 50) break;
      const leftStr = safe(`${e.title || ""} - ${e.company || ""}`);
      const dates = [safe(e.startDate || ""), e.current ? "Present" : safe(e.endDate || "")].filter(Boolean).join(" - ");

      addText(leftStr, ML, y, "F2", 10, "0.06 0.09 0.16");
      if (dates) addTextRight(dates, MR, y, "F1", 9, "0.4 0.45 0.55");
      y -= 13;

      if (e.location) {
        addText(safe(e.location), ML, y, "F1", 8, "0.4 0.45 0.55");
        y -= 11;
      }

      if (e.bulletPoints?.length) {
        for (const b of e.bulletPoints) {
          if (y < 45) break;
          const bLines = wrap(b, CW - 16, 8.5, false);
          addText("-", ML + 4, y, "F1", 8.5, "0.15 0.39 0.92");
          addText(bLines[0], ML + 12, y, "F1", 8.5, "0.2 0.25 0.3");
          y -= 11.5;
          for (let i = 1; i < bLines.length; i++) {
            if (y < 45) break;
            addText(bLines[i], ML + 12, y, "F1", 8.5, "0.2 0.25 0.3");
            y -= 11.5;
          }
        }
      }
      gap(6);
    }
  }

  // Education
  if (t.education?.length) {
    sectionHeader("EDUCATION");
    for (const ed of t.education) {
      if (y < 50) break;
      const leftStr = safe(`${ed.degree || ""} - ${ed.institution || ""}`);
      const rightStr = safe(ed.graduationDate || "");

      addText(leftStr, ML, y, "F2", 10, "0.06 0.09 0.16");
      if (rightStr) addTextRight(rightStr, MR, y, "F1", 9, "0.4 0.45 0.55");
      y -= 13;
      if (ed.location) {
        addText(safe(ed.location), ML, y, "F1", 8, "0.4 0.45 0.55");
        y -= 11;
      }
      gap(4);
    }
  }

  // Technical Skills
  const s = t.skills;
  if (s && (s.technical?.length || s.tools?.length)) {
    gap(8);
    const techList = [...(s.technical || []), ...(s.tools || [])].join(", ");
    y = addWrapped(`Technical: ${techList}`, ML, y, "F1", 9, CW, "0.2 0.25 0.3", 1.35);
  }

  return trimmedAssemblePdf(ops, PW, PH);
}

// ═════════════════════════════════════════════════════════════════
// 3. SIDEBAR TWO-COLUMN TEMPLATE PDF (fanzeyi cv template.pdf)
// ═════════════════════════════════════════════════════════════════
function buildSidebarPdf(t: TailoredContent, PW: number, PH: number): Uint8Array {
  const SBW = 165; // Sidebar width
  const MainX = SBW + 20;
  const MainW = PW - MainX - 30;
  const ops: DrawOp[] = [];

  // Sidebar background rectangle (light slate grey)
  ops.push({ type: "rect", x: 0, y: 0, w: SBW, h: PH, color: "0.97 0.98 0.99" });
  ops.push({ type: "line", x1: SBW, y1: 0, x2: SBW, y2: PH, width: 0.5, color: "0.88 0.9 0.94" });

  const p = t.personalInfo || {} as typeof t.personalInfo;

  // --- LEFT SIDEBAR CONTENT ---
  let sby = PH - 35;
  const sbGap = (pts: number) => { sby -= pts; };
  const addSbText = (text: string, font: "F1" | "F2", size: number, color = "0.1 0.15 0.25") => {
    const lines = wrap(text, SBW - 25, size, font === "F2");
    for (const l of lines) {
      if (sby < 35) break;
      ops.push({ type: "text", x: 15, y: sby, text: esc(l), font, size, color });
      sby -= size * 1.3;
    }
  };
  const addSbUrl = (url: string) => {
    const lines = wrapUrl(url, SBW - 25, 8);
    for (const l of lines) {
      if (sby < 35) break;
      ops.push({ type: "text", x: 15, y: sby, text: esc(l), font: "F1", size: 8, color: "0.1 0.15 0.25" });
      sby -= 10;
    }
  };
  const sbSectionHeader = (title: string) => {
    sbGap(10);
    if (sby < 50) return;
    ops.push({ type: "text", x: 15, y: sby, text: esc(title.toUpperCase()), font: "F2", size: 9, color: "0.4 0.45 0.55" });
    sby -= 12;
    ops.push({ type: "line", x1: 15, y1: sby, x2: SBW - 15, y2: sby, width: 0.5, color: "0.8 0.84 0.9" });
    sbGap(8);
  };

  // Name
  addSbText(p.name || "Zeyi Fan", "F2", 16, "0.05 0.08 0.15");
  sbGap(10);

  // About me
  if (t.summary) {
    sbSectionHeader("About me");
    addSbText(t.summary, "F1", 8, "0.3 0.35 0.45");
  }

  // Contacts
  sbSectionHeader("Contacts");
  if (p.phone) { addSbText("Phone", "F2", 7.5, "0.4 0.45 0.55"); addSbText(p.phone, "F1", 8, "0.1 0.15 0.25"); sbGap(4); }
  if (p.email) { addSbText("Email", "F2", 7.5, "0.4 0.45 0.55"); addSbUrl(p.email); sbGap(4); }
  if (p.linkedin) { addSbText("LinkedIn", "F2", 7.5, "0.4 0.45 0.55"); addSbUrl(p.linkedin); sbGap(4); }
  if (p.portfolio) { addSbText("Website", "F2", 7.5, "0.4 0.45 0.55"); addSbUrl(p.portfolio); sbGap(4); }

  // Skills
  const s = t.skills;
  if (s && (s.technical?.length || s.tools?.length)) {
    sbSectionHeader("Skills");
    const skillList = [...(s.technical || []), ...(s.tools || [])].slice(0, 10);
    for (const sk of skillList) {
      if (sby < 35) break;
      ops.push({ type: "text", x: 15, y: sby, text: esc(sk), font: "F1", size: 8, color: "0.2 0.25 0.35" });
      sby -= 10;
    }
  }

  // --- RIGHT MAIN CONTENT ---
  let my = PH - 35;
  const mGap = (pts: number) => { my -= pts; };
  const addMText = (text: string, x: number, yPos: number, font: "F1" | "F2", size: number, color = "0.1 0.15 0.25") => {
    ops.push({ type: "text", x, y: yPos, text: esc(text), font, size, color });
  };
  const addMWrapped = (text: string, startY: number, font: "F1" | "F2", size: number, color = "0.1 0.15 0.25", leading = 1.35): number => {
    const lines = wrap(text, MainW, size, font === "F2");
    let cy = startY;
    for (const l of lines) {
      if (cy < 35) break;
      addMText(l, MainX, cy, font, size, color);
      cy -= size * leading;
    }
    return cy;
  };
  const mSectionHeader = (title: string) => {
    mGap(10);
    if (my < 55) return;
    addMText(title, MainX, my, "F2", 11, "0.2 0.25 0.35");
    my -= 13;
    ops.push({ type: "line", x1: MainX, y1: my, x2: PW - 30, y2: my, width: 0.8, color: "0.6 0.65 0.75" });
    mGap(8);
  };

  // Education
  if (t.education?.length) {
    mSectionHeader("Education");
    for (const ed of t.education) {
      if (my < 45) break;
      addMText(safe(ed.institution || ""), MainX, my, "F2", 10, "0.05 0.08 0.15");
      my -= 12;
      const sub = safe(`${ed.degree || ""}${ed.graduationDate ? " | " + ed.graduationDate : ""}`);
      addMText(sub, MainX, my, "F1", 8.5, "0.4 0.45 0.55");
      my -= 13;
    }
  }

  // Work Experience
  if (t.experiences?.length) {
    mSectionHeader("Work Experience");
    for (const e of t.experiences) {
      if (my < 45) break;
      addMText(safe(e.title || ""), MainX, my, "F2", 10, "0.05 0.08 0.15");
      my -= 12;
      const dates = [safe(e.startDate || ""), e.current ? "Present" : safe(e.endDate || "")].filter(Boolean).join(" - ");
      const sub = safe(`${e.company || ""}${e.location ? " | " + e.location : ""}${dates ? " | " + dates : ""}`);
      addMText(sub, MainX, my, "F1", 8.5, "0.4 0.45 0.55");
      my -= 12;

      if (e.bulletPoints?.length) {
        for (const b of e.bulletPoints) {
          if (my < 40) break;
          const bLines = wrap(b, MainW - 12, 8.5, false);
          addMText("-", MainX, my, "F1", 8.5, "0.4 0.45 0.55");
          addMText(bLines[0], MainX + 10, my, "F1", 8.5, "0.2 0.25 0.35");
          my -= 11;
          for (let i = 1; i < bLines.length; i++) {
            if (my < 40) break;
            addMText(bLines[i], MainX + 10, my, "F1", 8.5, "0.2 0.25 0.35");
            my -= 11;
          }
        }
      }
      mGap(4);
    }
  }

  // Projects
  if (t.projects?.length) {
    mSectionHeader("Projects");
    for (const pr of t.projects) {
      if (my < 45) break;
      addMText(safe(pr.title || ""), MainX, my, "F2", 10, "0.05 0.08 0.15");
      my -= 12;
      if (pr.description) {
        my = addMWrapped(pr.description, my, "F1", 8.5, "0.2 0.25 0.35", 1.35);
      }
      mGap(4);
    }
  }

  return trimmedAssemblePdf(ops, PW, PH);
}

// ═════════════════════════════════════════════════════════════════
// 4. ICE MINIMAL ACADEMIC TEMPLATE PDF (ice template 1.pdf)
// ═════════════════════════════════════════════════════════════════
function buildIcePdf(t: TailoredContent, PW: number, PH: number): Uint8Array {
  const ML = 45;
  const MR = PW - 45;
  const CW = MR - ML;
  const ops: DrawOp[] = [];
  let y = PH - 40;

  const p = t.personalInfo || {} as typeof t.personalInfo;
  const gap = (pts: number) => { y -= pts; };
  const addText = (text: string, x: number, yPos: number, font: "F1" | "F2", size: number, color = "0 0 0") => {
    ops.push({ type: "text", x, y: yPos, text: esc(text), font, size, color });
  };
  const addTextRight = (text: string, xRight: number, yPos: number, font: "F1" | "F2", size: number, color = "0.3 0.3 0.3") => {
    const w = textWidth(text, size, font === "F2");
    addText(text, xRight - w, yPos, font, size, color);
  };
  const addHLine = (yPos: number, color = "0 0 0") => {
    ops.push({ type: "line", x1: ML, y1: yPos, x2: MR, y2: yPos, width: 0.5, color });
  };
  const addWrapped = (text: string, x: number, startY: number, font: "F1" | "F2", size: number, maxW: number, color = "0 0 0", leading = 1.35): number => {
    const lines = wrap(text, maxW, size, font === "F2");
    let cy = startY;
    for (const l of lines) {
      if (cy < 40) break;
      addText(l, x, cy, font, size, color);
      cy -= size * leading;
    }
    return cy;
  };
  const sectionHeader = (title: string) => {
    gap(10);
    if (y < 60) return;
    addText(title, ML, y, "F2", 10.5, "0 0 0");
    y -= 13;
    addHLine(y);
    gap(8);
  };

  // Header
  const name = safe(p.name || "Tesla Zhang");
  addText(name, ML, y, "F2", 18, "0 0 0");
  y -= 20;

  const contactParts = [p.email, p.portfolio, p.linkedin].filter(Boolean).map(safe);
  if (contactParts.length) {
    const contact = contactParts.join("  |  ");
    addText(contact, ML, y, "F1", 8.5, "0.2 0.2 0.25");
    y -= 12;
  }
  gap(2);
  addHLine(y);
  gap(10);

  // Education
  if (t.education?.length) {
    sectionHeader("Education");
    for (const ed of t.education) {
      if (y < 50) break;
      const leftStr = safe(`${ed.degree || ""} at ${ed.institution || ""}${ed.location ? ", " + ed.location : ""}`);
      const rightStr = safe(ed.graduationDate || "");
      const rightW = textWidth(rightStr, 9, false);

      addText(leftStr, ML, y, "F2", 9.5, "0 0 0");
      if (rightStr) addTextRight(rightStr, MR, y, "F1", 9, "0.3 0.3 0.3");
      y -= 12;
      gap(2);
    }
  }

  // Work Experience
  if (t.experiences?.length) {
    sectionHeader("Work Experience");
    for (const e of t.experiences) {
      if (y < 50) break;
      const companyStr = safe(`${e.company || ""}${e.location ? ", " + e.location : ""}`);
      const dates = [safe(e.startDate || ""), e.current ? "Present" : safe(e.endDate || "")].filter(Boolean).join(" - ");

      addText(companyStr, ML, y, "F2", 9.5, "0 0 0");
      if (dates) addTextRight(dates, MR, y, "F1", 9, "0.3 0.3 0.3");
      y -= 12;

      if (e.title) {
        addText(safe(e.title), ML, y, "F1", 8.5, "0.3 0.3 0.35");
        y -= 11;
      }

      if (e.bulletPoints?.length) {
        for (const b of e.bulletPoints) {
          if (y < 45) break;
          const bLines = wrap(b, CW - 16, 8.5, false);
          addText("-", ML + 4, y, "F1", 8.5, "0 0 0");
          addText(bLines[0], ML + 12, y, "F1", 8.5, "0.1 0.1 0.15");
          y -= 11.5;
          for (let i = 1; i < bLines.length; i++) {
            if (y < 45) break;
            addText(bLines[i], ML + 12, y, "F1", 8.5, "0.1 0.1 0.15");
            y -= 11.5;
          }
        }
      }
      gap(4);
    }
  }

  // Skills
  const s = t.skills;
  if (s && (s.technical?.length || s.tools?.length || s.soft?.length)) {
    sectionHeader("Skills");
    if (s.technical?.length) y = addWrapped(`Programming & Technical: ${s.technical.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    if (s.tools?.length)     y = addWrapped(`Tools & Platforms: ${s.tools.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    if (s.soft?.length)      y = addWrapped(`Soft Skills: ${s.soft.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    gap(4);
  }

  return trimmedAssemblePdf(ops, PW, PH);
}

// ═════════════════════════════════════════════════════════════════
// 5. SCIMICS RESEARCH BOLD TEMPLATE PDF (scimics template.pdf)
// ═════════════════════════════════════════════════════════════════
function buildScimicsPdf(t: TailoredContent, PW: number, PH: number): Uint8Array {
  const ML = 45;
  const MR = PW - 45;
  const CW = MR - ML;
  const ops: DrawOp[] = [];
  let y = PH - 40;

  const p = t.personalInfo || {} as typeof t.personalInfo;
  const gap = (pts: number) => { y -= pts; };
  const addText = (text: string, x: number, yPos: number, font: "F1" | "F2", size: number, color = "0 0 0") => {
    ops.push({ type: "text", x, y: yPos, text: esc(text), font, size, color });
  };
  const addTextRight = (text: string, xRight: number, yPos: number, font: "F1" | "F2", size: number, color = "0.3 0.3 0.3") => {
    const w = textWidth(text, size, font === "F2");
    addText(text, xRight - w, yPos, font, size, color);
  };
  const addHLine = (yPos: number, color = "0 0 0") => {
    ops.push({ type: "line", x1: ML, y1: yPos, x2: MR, y2: yPos, width: 0.8, color });
  };
  const addWrapped = (text: string, x: number, startY: number, font: "F1" | "F2", size: number, maxW: number, color = "0 0 0", leading = 1.35): number => {
    const lines = wrap(text, maxW, size, font === "F2");
    let cy = startY;
    for (const l of lines) {
      if (cy < 40) break;
      addText(l, x, cy, font, size, color);
      cy -= size * leading;
    }
    return cy;
  };
  const sectionHeader = (title: string) => {
    gap(10);
    if (y < 60) return;
    addText(title.toUpperCase(), ML, y, "F2", 10, "0 0 0");
    y -= 13;
    addHLine(y);
    gap(8);
  };

  // Header
  const name = safe(p.name || "NAME, PHD").toUpperCase();
  addText(name, ML + (CW - textWidth(name, 18, true)) / 2, y, "F2", 18, "0 0 0");
  y -= 14;

  addHLine(y);
  y -= 12;

  const contactParts = [p.location, p.phone, p.email, p.linkedin].filter(Boolean).map(safe);
  if (contactParts.length) {
    const contact = contactParts.join("  |  ");
    addText(contact, ML + (CW - textWidth(contact, 8.5, false)) / 2, y, "F1", 8.5, "0.15 0.15 0.2");
    y -= 12;
  }
  gap(4);

  // Summary
  if (t.summary) {
    sectionHeader("SUMMARY");
    y = addWrapped(t.summary, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    gap(4);
  }

  // Technical Skills
  const s = t.skills;
  if (s && (s.technical?.length || s.tools?.length)) {
    sectionHeader("TECHNICAL SKILLS");
    if (s.technical?.length) y = addWrapped(`Technical: ${s.technical.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    if (s.tools?.length)     y = addWrapped(`Tools & Software: ${s.tools.join(", ")}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    gap(4);
  }

  // Work / Research Experience
  if (t.experiences?.length) {
    sectionHeader("RESEARCH EXPERIENCE");
    for (const e of t.experiences) {
      if (y < 50) break;
      const leftCompany = safe(e.company || "");
      const rightLoc    = safe(e.location || "");
      const leftTitle   = safe(e.title || "");
      const dates       = [safe(e.startDate || ""), e.current ? "present" : safe(e.endDate || "")].filter(Boolean).join(" to ");

      // Line 1: Company (bold left), Location (bold right)
      addText(leftCompany, ML, y, "F2", 10, "0 0 0");
      if (rightLoc) addTextRight(rightLoc, MR, y, "F2", 9.5, "0 0 0");
      y -= 12;

      // Line 2: Role Title (italic left), Dates (italic right)
      addText(leftTitle, ML, y, "F1", 8.5, "0.2 0.2 0.25");
      if (dates) addTextRight(dates, MR, y, "F1", 8.5, "0.3 0.3 0.35");
      y -= 12;

      if (e.bulletPoints?.length) {
        for (const b of e.bulletPoints) {
          if (y < 45) break;
          const bLines = wrap(b, CW - 16, 8.5, false);
          addText("-", ML + 4, y, "F1", 8.5, "0 0 0");
          addText(bLines[0], ML + 12, y, "F1", 8.5, "0.1 0.1 0.15");
          y -= 11.5;
          for (let i = 1; i < bLines.length; i++) {
            if (y < 45) break;
            addText(bLines[i], ML + 12, y, "F1", 8.5, "0.1 0.1 0.15");
            y -= 11.5;
          }
        }
      }
      gap(4);
    }
  }

  // Education
  if (t.education?.length) {
    sectionHeader("EDUCATION");
    for (const ed of t.education) {
      if (y < 45) break;
      const str = safe(`${ed.degree || ""}, ${ed.institution || ""}${ed.graduationDate ? ", " + ed.graduationDate : ""}`);
      y = addWrapped(str, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15", 1.35);
    }
  }

  return trimmedAssemblePdf(ops, PW, PH);
}

// ─────────────────────────────────────────────────────────────────
//  Convert DrawOps to a PDF content stream string (pure ASCII/Latin-1)
// ─────────────────────────────────────────────────────────────────
function buildStream(ops: DrawOp[]): string {
  const lines: string[] = [];
  let curColor = "";
  let curStrokeColor = "";
  let curFont = "";
  let curSize = 0;

  for (const op of ops) {
    if (op.type === "rect") {
      lines.push(`${op.color} rg`);
      curColor = op.color;
      lines.push(`${op.x.toFixed(2)} ${op.y.toFixed(2)} ${op.w.toFixed(2)} ${op.h.toFixed(2)} re f`);
    } else if (op.type === "line") {
      const sc = op.color || "0 0 0";
      if (sc !== curStrokeColor) {
        lines.push(`${sc} RG`);
        curStrokeColor = sc;
      }
      const lw = (op.width || 0.5).toFixed(2);
      lines.push(`${lw} w ${op.x1.toFixed(2)} ${op.y1.toFixed(2)} m ${op.x2.toFixed(2)} ${op.y2.toFixed(2)} l S`);
    } else {
      const fc = op.color || "0 0 0";
      const fChange = op.font !== curFont || op.size !== curSize;
      const cChange = fc !== curColor;

      lines.push("BT");
      if (fChange) {
        lines.push(`/${op.font} ${op.size} Tf`);
        curFont = op.font;
        curSize = op.size;
      }
      if (cChange) {
        lines.push(`${fc} rg`);
        curColor = fc;
      }
      lines.push(`${op.x.toFixed(2)} ${op.y.toFixed(2)} Td (${op.text}) Tj`);
      lines.push("ET");
    }
  }
  return lines.join("\n");
}

// ─────────────────────────────────────────────────────────────────
//  Trim page height to content — removes blank bottom space (for single-page resumes only)
// ─────────────────────────────────────────────────────────────────
function trimmedAssemblePdf(ops: DrawOp[], pageW: number, pageH: number, bottomPad = 30): Uint8Array {
  // If we have operations on subsequent pages, do not trim page height!
  const maxPage = ops.reduce((m, op) => Math.max(m, op.page || 0), 0);
  if (maxPage > 0) {
    return assemblePdf(ops, pageW, pageH);
  }

  // Find the lowest y position across all draw ops
  let minY = pageH;
  for (const op of ops) {
    if (op.type === "text") minY = Math.min(minY, op.y);
    else if (op.type === "line") minY = Math.min(minY, op.y1, op.y2);
    else if (op.type === "rect") minY = Math.min(minY, op.y);
  }

  // Content height = pageH - minY, with a small bottom padding
  const usedHeight = pageH - minY + bottomPad;

  // Clamp: never exceed original A4 and never be less than 100pts
  const trimmedH = Math.max(100, Math.min(pageH, usedHeight));

  // The coordinate system in PDF is bottom-up (y=0 is bottom).
  // Our ops use "y from top" flipped coordinates, so we must
  // shift all y-values by the difference to align to the new page height.
  const delta = pageH - trimmedH;
  const shiftedOps: DrawOp[] = ops.map(op => {
    if (op.type === "text") return { ...op, y: op.y - delta };
    if (op.type === "line") return { ...op, y1: op.y1 - delta, y2: op.y2 - delta };
    if (op.type === "rect") return { ...op, y: op.y - delta };
    return op;
  });

  return assemblePdf(shiftedOps, pageW, trimmedH);
}

// ─────────────────────────────────────────────────────────────────
//  Assemble a minimal valid PDF 1.4 document (supports multi-page dynamically)
// ─────────────────────────────────────────────────────────────────
function assemblePdf(ops: DrawOp[], pageW: number, pageH: number): Uint8Array {
  function latin1(s: string): Uint8Array {
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
    return b;
  }

  function concat(...chunks: Uint8Array[]): Uint8Array {
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.length; }
    return out;
  }

  // Group operations by page
  const maxPage = ops.reduce((m, op) => Math.max(m, op.page || 0), 0);
  const pageCount = maxPage + 1;

  const pageStreams: Uint8Array[] = [];
  for (let i = 0; i < pageCount; i++) {
    const pageOps = ops.filter(op => (op.page || 0) === i);
    const stream = buildStream(pageOps);
    pageStreams.push(latin1(stream));
  }

  // We will build objects list dynamically
  const objects: Uint8Array[] = [];
  const offsets: number[] = [];

  const hdr = latin1("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  let currentOffset = hdr.length;

  const addObj = (bytes: Uint8Array) => {
    offsets.push(currentOffset);
    objects.push(bytes);
    currentOffset += bytes.length;
  };

  // Object 1: Catalog
  addObj(latin1("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"));

  // Object 2: Pages list
  const kidsStr = Array.from({ length: pageCount }, (_, i) => `${3 + i * 2} 0 R`).join(" ");
  addObj(latin1(`2 0 obj\n<< /Type /Pages /Kids [${kidsStr}] /Count ${pageCount} >>\nendobj\n`));

  // For each page, we add two objects: Page (Obj 3 + 2i) and Contents (Obj 4 + 2i)
  const font1ObjNum = 3 + pageCount * 2;
  const font2ObjNum = 4 + pageCount * 2;

  for (let i = 0; i < pageCount; i++) {
    const pageObjNum = 3 + i * 2;
    const contentsObjNum = 4 + i * 2;
    const streamBytes = pageStreams[i];

    // Page object
    addObj(latin1(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R\n   /MediaBox [0 0 ${pageW} ${pageH}]\n   /Contents ${contentsObjNum} 0 R\n   /Resources << /Font << /F1 ${font1ObjNum} 0 R /F2 ${font2ObjNum} 0 R >> >>\n>>\nendobj\n`
    ));

    // Contents stream object
    const streamHeader = latin1(`${contentsObjNum} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    const streamFooter = latin1("\nendstream\nendobj\n");
    addObj(concat(streamHeader, streamBytes, streamFooter));
  }

  // Add Fonts
  addObj(latin1(`${font1ObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`));
  addObj(latin1(`${font2ObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`));

  const xrefOff = currentOffset;

  const xref = latin1(
    `xref\n0 ${3 + pageCount * 2}\n` +
    `0000000000 65535 f \n` +
    offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("") +
    `trailer\n<< /Size ${3 + pageCount * 2} /Root 1 0 R >>\nstartxref\n${xrefOff}\n%%EOF\n`
  );

  return concat(hdr, ...objects, xref);
}
