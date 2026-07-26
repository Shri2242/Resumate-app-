import { NextResponse } from "next/server";
import type { ResumeTemplate } from "@/types";

const TEMPLATES: ResumeTemplate[] = [
  {
    id: "custom1",
    name: "custom1",
    description: "Custom Executive Serif Template matching PDF 1 with right-aligned contact info and blue section dividers.",
    fontClass: "font-serif",
    accent: "#1e3a8a",
  },
  {
    id: "custom2",
    name: "custom2",
    description: "Custom Harvard LaTeX Template matching PDF 2 with centered header and solid line rules.",
    fontClass: "font-serif",
    accent: "#000000",
  },
  {
    id: "modern_pro",
    name: "Modern Professional",
    description: "Polished sans-serif template with crisp royal blue accents and two-column header alignment.",
    fontClass: "font-sans",
    accent: "#2563eb",
  },
  {
    id: "product_manager",
    name: "Product Manager & Tech Lead",
    description: "Tailored for PMs and tech leads with skill category chips, key metric callouts, and clean section flow.",
    fontClass: "font-sans",
    accent: "#059669",
  },
  {
    id: "minimal_tech",
    name: "Minimalist Tech / Developer",
    description: "High-density clean layout designed for software engineers, featuring subtle borders and tech stack focus.",
    fontClass: "font-sans",
    accent: "#0f172a",
  },
  {
    id: "silicon_valley",
    name: "Silicon Valley Startup",
    description: "Dynamic header banner layout with bold skill badges and modern tech aesthetic.",
    fontClass: "font-sans",
    accent: "#4f46e5",
  },
  {
    id: "finance_banking",
    name: "Finance & Investment Banking",
    description: "Strict traditional black & white corporate layout used across investment banks and consulting firms.",
    fontClass: "font-serif",
    accent: "#111827",
  },
  {
    id: "compact_engineering",
    name: "Compact Engineering Grid",
    description: "Grid-aligned technical skills and quantified bullet points optimized for single-page ATS parsing.",
    fontClass: "font-sans",
    accent: "#0284c7",
  },
  {
    id: "classic",
    name: "Classic Corporate",
    description: "Traditional single-column layout with a timeless recruiter-friendly design.",
    fontClass: "font-serif",
    accent: "#1e293b",
  },
  {
    id: "minimal",
    name: "Minimalist Single-Column",
    description: "Maximum whitespace, no decorative elements. Lets your content speak for itself.",
    fontClass: "font-sans",
    accent: "#0f172a",
  },
];

export async function GET() {
  return NextResponse.json({ templates: TEMPLATES });
}
