import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser } from "@/lib/profile";
import { recommendJobs, type JobRecommendation } from "@/lib/ai/orchestrator";

// POST: generate AI job recommendations based on the user's profile
export const POST = withAuth(async (user) => {
  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json(
      { error: "Create your master resume first." },
      { status: 409 }
    );
  }
  // Require at least some profile data
  const hasData =
    profile.summary ||
    profile.experiences.length > 0 ||
    profile.skills.technical.length > 0;
  if (!hasData) {
    return NextResponse.json(
      { error: "Add some experience or skills to your profile first." },
      { status: 409 }
    );
  }
  let result: { recommendations: JobRecommendation[] };
  try {
    result = await recommendJobs(profile);
  } catch (e) {
    return NextResponse.json(
      { error: "Failed to generate recommendations. Please try again." },
      { status: 502 }
    );
  }
  return NextResponse.json(result);
});
