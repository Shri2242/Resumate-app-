import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser } from "@/lib/profile";

// GET: export the user's full profile as a JSON download
export const GET = withAuth(async (user) => {
  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json(
      { error: "No profile found" },
      { status: 404 }
    );
  }
  const exportData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: "Resumate",
    profile: {
      personalInfo: profile.personalInfo,
      summary: profile.summary,
      skills: profile.skills,
      experiences: profile.experiences.map(({ id, ...rest }) => rest),
      education: profile.education.map(({ id, ...rest }) => rest),
      projects: profile.projects.map(({ id, ...rest }) => rest),
      certifications: profile.certifications.map(({ id, ...rest }) => rest),
      awards: profile.awards.map(({ id, ...rest }) => rest),
    },
  };
  const name = profile.personalInfo.name?.trim() || "profile";
  const fileName = `${name.replace(/[^a-zA-Z0-9]+/g, "_")}_profile.json`;
  return new NextResponse(JSON.stringify(exportData, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
});
