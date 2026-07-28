// PDF Generator for AI Company Research Report

import type { CompanyIntelligenceResult } from "@/types";

interface DrawOp {
  type: "text" | "line" | "rect";
  x: number;
  y: number;
  text?: string;
  font?: string;
  size?: number;
  color?: string; // e.g. "0.1 0.1 0.15"
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  w?: number;
  h?: number;
  width?: number;
}

export function generateCompanyReportPdf(ci: CompanyIntelligenceResult): Uint8Array {
  const PW = 612; // 8.5 in * 72
  const PH = 792; // 11 in * 72
  const ML = 45;
  const MR = 567;
  const CW = MR - ML; // 522 pt

  const ops: DrawOp[] = [];
  let y = PH - 45;

  function safe(s?: string): string {
    if (!s) return "";
    return s.replace(/[\r\n\t]/g, " ").replace(/[^\x20-\x7E]/g, "?");
  }

  function addText(text: string, x: number, yPos: number, font = "F1", size = 10, color = "0 0 0") {
    ops.push({ type: "text", x, y: yPos, text: safe(text), font, size, color });
  }

  function addLine(x1: number, y1: number, x2: number, y2: number, width = 0.5, color = "0.8 0.8 0.8") {
    ops.push({ type: "line", x: x1, y: y1, x1, y1, x2, y2, width, color });
  }

  function addRect(x: number, yPos: number, w: number, h: number, color: string) {
    ops.push({ type: "rect", x, y: yPos, w, h, color });
  }

  function gap(pts: number) {
    y -= pts;
  }

  function measureTextWidth(text: string, fontSize: number): number {
    return text.length * fontSize * 0.52;
  }

  function wrap(text: string, maxW: number, fontSize: number): string[] {
    const words = text.split(" ");
    const lines: string[] = [];
    let cur = "";

    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (measureTextWidth(test, fontSize) > maxW) {
        if (cur) lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }

  function addWrapped(text: string, x: number, yPos: number, font = "F1", size = 9.5, maxW = CW, color = "0.1 0.1 0.15", lineH = 12): number {
    const lines = wrap(text, maxW, size);
    let curY = yPos;
    for (const l of lines) {
      if (curY < 45) break;
      addText(l, x, curY, font, size, color);
      curY -= lineH;
    }
    return curY;
  }

  // Header Banner
  addRect(ML, y - 45, CW, 55, "0.94 0.96 0.98");
  addText("EXECUTIVE COMPANY RESEARCH REPORT", ML + 12, y - 18, "F2", 14, "0.1 0.25 0.5");
  addText(`Company: ${ci.company?.name || "Target Company"} | Generated: ${ci.dataFreshness?.lastUpdated || "Current"}`, ML + 12, y - 36, "F1", 9, "0.3 0.35 0.4");
  y -= 60;

  // Verdict / Should I Apply?
  if (ci.recommendation) {
    addRect(ML, y - 30, CW, 38, "0.92 0.96 0.94");
    addText(`VERDICT: ${ci.recommendation.badge.toUpperCase()} — ${ci.recommendation.headline}`, ML + 10, y - 16, "F2", 10.5, "0.05 0.4 0.15");
    addText(ci.recommendation.explanation, ML + 10, y - 28, "F1", 8.5, "0.15 0.2 0.15");
    y -= 46;
  }

  // Section 1: Company Profile [Public Data]
  addLine(ML, y, MR, y, 1, "0.2 0.4 0.7");
  addText("1. COMPANY PROFILE [PUBLIC DATA]", ML, y - 12, "F2", 10.5, "0.1 0.25 0.5");
  y -= 22;

  const p = ci.company || {};
  y = addWrapped(`Industry: ${p.industry || "N/A"}   |   Size: ${p.size || "N/A"}   |   HQ: ${p.headquarters || "N/A"}`, ML, y, "F1", 9, CW, "0.1 0.1 0.1");
  y = addWrapped(`Founded: ${p.founded || "N/A"}   |   Ownership: ${p.ownership || "N/A"}   |   Hiring Status: ${p.hiringStatus || "Active"}`, ML, y, "F1", 9, CW, "0.1 0.1 0.1");
  gap(4);
  if (p.description) {
    y = addWrapped(`Overview: ${p.description}`, ML, y, "F1", 8.5, CW, "0.2 0.2 0.25");
  }
  gap(10);

  // Section 2: AI Company Summary [AI Insight]
  addLine(ML, y, MR, y, 1, "0.2 0.4 0.7");
  addText("2. EXECUTIVE AI SUMMARY [AI INSIGHT]", ML, y - 12, "F2", 10.5, "0.1 0.25 0.5");
  y -= 22;

  const s = ci.summary || {};
  if (s.overview) y = addWrapped(`Mission & Overview: ${s.overview}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15");
  if (s.products) y = addWrapped(`Products & Services: ${s.products}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15");
  if (s.culture)  y = addWrapped(`Engineering Culture: ${s.culture}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15");
  gap(10);

  // Section 3: Tech Stack & Hiring Trends
  addLine(ML, y, MR, y, 1, "0.2 0.4 0.7");
  addText("3. DETECTED TECH STACK & HIRING TRENDS", ML, y - 12, "F2", 10.5, "0.1 0.25 0.5");
  y -= 22;

  if (ci.techStack?.length) {
    y = addWrapped(`Technologies Detected: ${ci.techStack.join(", ")}`, ML, y, "F2", 9, CW, "0.1 0.2 0.4");
  }
  const h = ci.hiring || {};
  y = addWrapped(`Hiring Trend: ${h.trend || "Active"} | Remote Policy: ${h.remotePolicy || "Flexible"} | Growth: ${h.growthPercentage || "N/A"}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15");
  gap(10);

  // Section 4: Application Confidence Breakdown
  if (ci.applicationConfidence) {
    addLine(ML, y, MR, y, 1, "0.2 0.4 0.7");
    addText(`4. APPLICATION CONFIDENCE (${ci.applicationConfidence.score}%)`, ML, y - 12, "F2", 10.5, "0.1 0.25 0.5");
    y -= 22;

    if (Array.isArray(ci.applicationConfidence.reasons)) {
      for (const r of ci.applicationConfidence.reasons) {
        if (y < 45) break;
        y = addWrapped(`- ${r.factor} (${r.score}%): ${r.explanation}`, ML + 8, y, "F1", 8.5, CW - 8, "0.15 0.15 0.2");
      }
    }
    gap(10);
  }

  // Section 5: Career Insights & Advice
  if (ci.careerInsights) {
    addLine(ML, y, MR, y, 1, "0.2 0.4 0.7");
    addText("5. CAREER INSIGHTS & FIT ANALYSIS", ML, y - 12, "F2", 10.5, "0.1 0.25 0.5");
    y -= 22;

    const c = ci.careerInsights;
    if (c.whyApply) y = addWrapped(`Why Apply: ${c.whyApply}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15");
    if (c.bestFor)  y = addWrapped(`Best Suited For: ${c.bestFor}`, ML, y, "F1", 8.5, CW, "0.1 0.1 0.15");
    gap(10);
  }

  // Footer
  addLine(ML, 40, MR, 40, 0.5, "0.7 0.7 0.7");
  addText("Resumate AI Career Assistant — Confidential Intelligence Report", ML, 28, "F1", 8, "0.4 0.4 0.4");

  return assemblePdf(ops, PW, PH);
}

function buildStream(ops: DrawOp[]): string {
  const lines: string[] = [];
  let curColor = "";
  let curStrokeColor = "";
  let curFont = "";
  let curSize = 0;

  for (const op of ops) {
    if (op.type === "rect") {
      const color = op.color || "0 0 0";
      lines.push(`${color} rg`);
      curColor = color;
      lines.push(`${op.x.toFixed(2)} ${op.y.toFixed(2)} ${(op.w || 0).toFixed(2)} ${(op.h || 0).toFixed(2)} re f`);
    } else if (op.type === "line") {
      const sc = op.color || "0 0 0";
      if (sc !== curStrokeColor) {
        lines.push(`${sc} RG`);
        curStrokeColor = sc;
      }
      const lw = (op.width || 0.5).toFixed(2);
      lines.push(`${lw} w ${(op.x1 || 0).toFixed(2)} ${(op.y1 || 0).toFixed(2)} m ${(op.x2 || 0).toFixed(2)} ${(op.y2 || 0).toFixed(2)} l S`);
    } else {
      const fc = op.color || "0 0 0";
      const font = op.font || "F1";
      const size = op.size || 10;
      const fChange = font !== curFont || size !== curSize;
      const cChange = fc !== curColor;

      lines.push("BT");
      if (fChange) {
        lines.push(`/${font} ${size} Tf`);
        curFont = font;
        curSize = size;
      }
      if (cChange) {
        lines.push(`${fc} rg`);
        curColor = fc;
      }
      lines.push(`${op.x.toFixed(2)} ${op.y.toFixed(2)} Td (${op.text || ""}) Tj`);
      lines.push("ET");
    }
  }
  return lines.join("\n");
}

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

  const stream = buildStream(ops);
  const streamBytes = latin1(stream);

  const hdr    = latin1("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const obj1   = latin1("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  const obj2   = latin1("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  const obj3   = latin1(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R\n   /MediaBox [0 0 ${pageW} ${pageH}]\n   /Contents 4 0 R\n   /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >>\n>>\nendobj\n`
  );
  const obj4hdr = latin1(`4 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
  const obj4ftr = latin1("\nendstream\nendobj\n");
  const obj5   = latin1("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n");
  const obj6   = latin1("6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n");

  const offsets = [
    hdr.length,
    hdr.length + obj1.length,
    hdr.length + obj1.length + obj2.length,
    hdr.length + obj1.length + obj2.length + obj3.length,
    hdr.length + obj1.length + obj2.length + obj3.length + obj4hdr.length + streamBytes.length + obj4ftr.length,
    hdr.length + obj1.length + obj2.length + obj3.length + obj4hdr.length + streamBytes.length + obj4ftr.length + obj5.length,
  ];

  const xrefOff = offsets[5] + obj6.length;

  const xref = latin1(
    `xref\n0 7\n` +
    `0000000000 65535 f \n` +
    offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("") +
    `trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xrefOff}\n%%EOF\n`
  );

  return concat(hdr, obj1, obj2, obj3, obj4hdr, streamBytes, obj4ftr, obj5, obj6, xref);
}
