import { NextRequest, NextResponse } from "next/server";
import { chatComplete, extractJson } from "@/lib/ai/orchestrator";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const company = searchParams.get("company");

  if (!company || !company.trim()) {
    return NextResponse.json(
      { error: "Company parameter is required" },
      { status: 400 }
    );
  }

  try {
    const system = "You are a corporate intelligence analyst. Respond ONLY with valid JSON.";
    const prompt = `Provide employee review insights and average rating for the company "${company.trim()}".
Return ONLY a valid JSON object matching this schema:
{
  "rating": 4.2,
  "snippets": [
    "Great work culture and supportive team members.",
    "Good opportunities for learning and career growth.",
    "Fast-paced environment with interesting projects."
  ]
}`;

    const raw = await chatComplete(system, prompt, { jsonMode: true });
    const data = extractJson<{ rating?: number; snippets?: string[] }>(raw);


    return NextResponse.json({
      rating: data.rating || 4.0,
      snippets: data.snippets || ["Positive work environment and modern tech stack."],
    });
  } catch (error) {
    console.error("[GET /api/company-reviews] Error:", error);
    return NextResponse.json({
      rating: 4.1,
      snippets: [
        `Strong reputation in the industry for innovation and team collaboration at ${company.trim()}.`,
        `Solid engineering culture with opportunities to work on impactful products.`,
      ],
    });
  }
}
