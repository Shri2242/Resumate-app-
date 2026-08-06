import { NextResponse } from "next/server";
import type { ResumeTemplate } from "@/types";

const TEMPLATES: ResumeTemplate[] = [
  {
    id: "custom1",
    name: "Classic LaTeX (Serif)",
    description: "Custom Executive Serif Template matching PDF 1 with right-aligned contact info and blue section dividers.",
    fontClass: "font-serif",
    accent: "#1e3a8a",
  },
  {
    id: "custom2",
    name: "Harvard LaTeX (Traditional)",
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
];

export async function GET() {
  return NextResponse.json({ templates: TEMPLATES });
}
