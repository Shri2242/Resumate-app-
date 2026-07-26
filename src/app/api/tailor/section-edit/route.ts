import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getProfileForUser } from "@/lib/profile";
import type { TailoredContent } from "@/types";

// POST: { section, instruction, currentContent }
// Uses AI to refine a specific section of the tailored resume.
export const POST = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { section, instruction, currentContent } = body as {
    section: string;
    instruction: string;
    currentContent: TailoredContent;
  };

  if (!section || !instruction || !currentContent) {
    return NextResponse.json(
      { error: "section, instruction, and currentContent are required" },
      { status: 400 }
    );
  }

  // Dynamically import the chat function from orchestrator
  const { chatSectionEdit } = await import("@/lib/ai/section-edit");

  try {
    const updatedContent = await chatSectionEdit(section, instruction, currentContent);
    return NextResponse.json({ updatedContent });
  } catch (e) {
    console.error("[AI Section Edit] Error:", e);
    return NextResponse.json(
      { error: "AI section edit failed. Please try again." },
      { status: 502 }
    );
  }
});
