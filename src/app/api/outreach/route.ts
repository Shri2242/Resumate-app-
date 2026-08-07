import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser } from "@/lib/profile";
import { chatComplete } from "@/lib/ai/orchestrator";

// Set CORS headers for dynamic client access
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export const POST = withAuth(async (user, req) => {
  let body: {
    jobAnalysisId?: string;
    jobTitle?: string;
    company?: string;
    outreachType?: "linkedin_connect" | "cold_email" | "follow_up" | "thank_you" | "referral";
    tone?: "professional" | "friendly" | "direct";
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: CORS_HEADERS });
  }

  const { jobAnalysisId, jobTitle, company, outreachType = "linkedin_connect", tone = "professional" } = body;

  let targetTitle = jobTitle || "Open Role";
  let targetCompany = company || "Target Company";
  let jobDescription = "";

  if (jobAnalysisId) {
    const analysis = await db.jobAnalysis.findFirst({
      where: { id: jobAnalysisId, userId: user.id },
    });
    if (analysis) {
      targetTitle = analysis.jobTitle;
      targetCompany = analysis.company;
      jobDescription = analysis.description;
    }
  }

  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json({ error: "Resume profile not found. Please upload a resume first." }, { status: 400, headers: CORS_HEADERS });
  }

  try {
    const system = `You are a world-class career strategist and copywriter. 
Write a highly effective, personalized cold outreach or follow-up message to a recruiter, hiring manager, or target employee.
Ensure the message highlights the candidate's actual matching skills and background based on their resume.
Do NOT invent details. Ground it in the candidate's actual projects, achievements, and work history.
Keep it punchy, respectful, and focused on building connection.`;

    let instructions = "";
    switch (outreachType) {
      case "linkedin_connect":
        instructions = "Write a short LinkedIn connection request note. It MUST be under 300 characters (including spaces) so it fits in the connection box. Keep it brief: state the role interest, mention 1 relevant skill/achievement from their resume, and ask to connect.";
        break;
      case "cold_email":
        instructions = "Write a complete professional cold outreach email. Include a compelling Subject Line, followed by the email body. State interest in the role, highlight 2 matching achievements from their resume, keep it to 2-3 paragraphs, and end with a clear call to action.";
        break;
      case "follow_up":
        instructions = "Write a follow-up email/message checking on application status (typically sent 1-2 weeks after applying). Keep it polite, reaffirm enthusiasm, mention 1 relevant project highlight, and ask about next steps.";
        break;
      case "thank_you":
        instructions = "Write a post-interview thank you email. Express gratitude for the interviewer's time, reference 1 specific topic discussed during the interview to show active listening, and reiterate how their skills solve the team's challenges.";
        break;
      case "referral":
        instructions = "Write a referral request message (typically sent to an alumni or employee at the target company). Ask for a brief chat to learn about the company culture, mention a shared interest or relevant matching skills, and politely ask if they would be open to referring them.";
        break;
    }

    const prompt = `Write a personalized outreach message for candidate "${user.name || user.email}" targeting the role of "${targetTitle}" at "${targetCompany}".

Message Details:
- Type: ${outreachType}
- Tone: ${tone}
- Instructions: ${instructions}

Candidate Resume Profile:
- Summary: ${profile.summary || ""}
- Skills: ${JSON.stringify(profile.skills || {})}
- Experiences: ${JSON.stringify(profile.experiences || [])}
- Projects: ${JSON.stringify(profile.projects || [])}

Job Description Context (if available):
${jobDescription || "N/A"}

Write only the final message content. If writing a cold email, include 'Subject: [Subject Line]' at the very top. Make it professional, compelling, and fully complete.`;

    const messageContent = await chatComplete(system, prompt);

    return NextResponse.json({ ok: true, message: messageContent }, { headers: CORS_HEADERS });
  } catch (error: any) {
    console.error("[POST /api/outreach] Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to generate outreach message." },
      { status: 500, headers: CORS_HEADERS }
    );
  }
});
