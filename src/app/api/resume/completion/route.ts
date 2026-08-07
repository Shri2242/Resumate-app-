import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser, ensureProfile } from "@/lib/profile";

// GET: profile completion breakdown
// Returns a percentage and per-section checks for the sidebar meter + checklist
export const GET = withAuth(async (user) => {
  await ensureProfile(user.id);
  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json({
      overall: 0,
      sections: [],
      missing: ["profile"],
    });
  }

  const sections: {
    key: string;
    label: string;
    done: boolean;
    detail: string;
  }[] = [];

  // Personal info
  const pi = profile.personalInfo;
  const hasName = !!pi.name?.trim();
  const hasEmail = !!pi.email?.trim();
  const hasPhone = !!pi.phone?.trim();
  const hasLocation = !!pi.location?.trim();
  const personalComplete = hasName && hasEmail;
  sections.push({
    key: "personal",
    label: "Personal Info",
    done: personalComplete,
    detail: personalComplete
      ? "Name and email set"
      : `Missing: ${[!hasName && "name", !hasEmail && "email"].filter(Boolean).join(", ")}`,
  });

  // Summary
  const summaryLen = profile.summary?.trim().length ?? 0;
  sections.push({
    key: "summary",
    label: "Professional Summary",
    done: summaryLen >= 50,
    detail:
      summaryLen === 0
        ? "Not written"
        : summaryLen < 50
          ? `Too short (${summaryLen} chars, aim for 200+)`
          : `${summaryLen} characters`,
  });

  // Experience
  const expCount = profile.experiences.length;
  const expWithBullets = profile.experiences.filter(
    (e) => e.bulletPoints.length >= 2
  ).length;
  sections.push({
    key: "experience",
    label: "Work Experience",
    done: expCount >= 1 && expWithBullets >= 1,
    detail:
      expCount === 0
        ? "No experience added"
        : `${expCount} role${expCount !== 1 ? "s" : ""}, ${expWithBullets} with detailed bullets`,
  });

  // Education
  sections.push({
    key: "education",
    label: "Education",
    done: profile.education.length >= 1,
    detail:
      profile.education.length === 0
        ? "No education added"
        : `${profile.education.length} entr${profile.education.length !== 1 ? "ies" : "y"}`,
  });

  // Skills
  const totalSkills =
    profile.skills.technical.length +
    profile.skills.tools.length +
    profile.skills.soft.length +
    profile.skills.languages.length;
  sections.push({
    key: "skills",
    label: "Skills",
    done: totalSkills >= 5,
    detail:
      totalSkills === 0
        ? "No skills added"
        : `${totalSkills} skill${totalSkills !== 1 ? "s" : ""} across ${[
            profile.skills.technical.length && "technical",
            profile.skills.tools.length && "tools",
            profile.skills.soft.length && "soft",
            profile.skills.languages.length && "languages",
          ].filter(Boolean).length} categories`,
  });

  // Projects (optional but recommended)
  sections.push({
    key: "projects",
    label: "Projects",
    done: profile.projects.length >= 1,
    detail:
      profile.projects.length === 0
        ? "No projects (optional)"
        : `${profile.projects.length} project${profile.projects.length !== 1 ? "s" : ""}`,
  });

  // Certifications (optional)
  sections.push({
    key: "certifications",
    label: "Certifications",
    done: profile.certifications.length >= 1,
    detail:
      profile.certifications.length === 0
        ? "No certifications (optional)"
        : `${profile.certifications.length} certification${profile.certifications.length !== 1 ? "s" : ""}`,
  });

  // Calculate weighted overall (required sections weighted more)
  const weights: Record<string, number> = {
    personal: 25,
    summary: 15,
    experience: 25,
    education: 10,
    skills: 15,
    projects: 5,
    certifications: 5,
  };
  const earned = sections.reduce(
    (sum, s) => sum + (s.done ? weights[s.key] ?? 0 : 0),
    0
  );
  const overall = Math.min(100, Math.round(earned));

  return NextResponse.json({
    overall,
    sections,
    missing: sections.filter((s) => !s.done).map((s) => s.key),
  });
});
