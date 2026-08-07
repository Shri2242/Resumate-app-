import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { ensureProfile } from "@/lib/profile";
import { EMPTY_PERSONAL_INFO, EMPTY_SKILLS } from "@/types";
import type { PersonalInfo, Skills } from "@/types";

// POST: import a profile from JSON (merges/replaces structured data)
// Body: { profile: { personalInfo, summary, skills, experiences, education, projects, certifications, awards } }
export const POST = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const data = body as {
    profile?: {
      personalInfo?: Partial<PersonalInfo>;
      summary?: string;
      skills?: Partial<Skills>;
      experiences?: Array<Record<string, unknown>>;
      education?: Array<Record<string, unknown>>;
      projects?: Array<Record<string, unknown>>;
      certifications?: Array<Record<string, unknown>>;
      awards?: Array<Record<string, unknown>>;
    };
  };
  if (!data?.profile) {
    return NextResponse.json(
      { error: "Missing 'profile' field in import data" },
      { status: 400 }
    );
  }
  const p = data.profile;
  const profile = await ensureProfile(user.id);

  const personalInfo: PersonalInfo = {
    ...EMPTY_PERSONAL_INFO,
    ...(p.personalInfo ?? {}),
  };
  const skills: Skills = { ...EMPTY_SKILLS, ...(p.skills ?? {}) };

  await db.$transaction([
    db.profile.update({
      where: { userId: user.id },
      data: {
        personalInfo: JSON.stringify(personalInfo),
        summary: p.summary ?? "",
        skills: JSON.stringify(skills),
      },
    }),

    // Replace child records
    db.experience.deleteMany({ where: { profileId: profile.id } }),
    ...(p.experiences?.length
      ? [
          db.experience.createMany({
            data: p.experiences.map((e, i) => ({
              profileId: profile.id,
              title: String(e.title ?? ""),
              company: String(e.company ?? ""),
              location: String(e.location ?? ""),
              startDate: String(e.startDate ?? ""),
              endDate: String(e.endDate ?? ""),
              current: Boolean(e.current ?? false),
              bulletPoints: JSON.stringify(
                Array.isArray(e.bulletPoints) ? e.bulletPoints : []
              ),
              sortOrder: i,
            })),
          }),
        ]
      : []),

    db.education.deleteMany({ where: { profileId: profile.id } }),
    ...(p.education?.length
      ? [
          db.education.createMany({
            data: p.education.map((e, i) => ({
              profileId: profile.id,
              degree: String(e.degree ?? ""),
              institution: String(e.institution ?? ""),
              location: String(e.location ?? ""),
              graduationDate: String(e.graduationDate ?? ""),
              gpa: String(e.gpa ?? ""),
              sortOrder: i,
            })),
          }),
        ]
      : []),

    db.project.deleteMany({ where: { profileId: profile.id } }),
    ...(p.projects?.length
      ? [
          db.project.createMany({
            data: p.projects.map((pr, i) => ({
              profileId: profile.id,
              title: String(pr.title ?? ""),
              description: String(pr.description ?? ""),
              technologies: JSON.stringify(
                Array.isArray(pr.technologies) ? pr.technologies : []
              ),
              url: String(pr.url ?? ""),
              startDate: String(pr.startDate ?? ""),
              endDate: String(pr.endDate ?? ""),
              sortOrder: i,
            })),
          }),
        ]
      : []),

    db.certification.deleteMany({ where: { profileId: profile.id } }),
    ...(p.certifications?.length
      ? [
          db.certification.createMany({
            data: p.certifications.map((c, i) => ({
              profileId: profile.id,
              name: String(c.name ?? ""),
              issuer: String(c.issuer ?? ""),
              issueDate: String(c.issueDate ?? ""),
              credentialId: String(c.credentialId ?? ""),
              sortOrder: i,
            })),
          }),
        ]
      : []),

    db.award.deleteMany({ where: { profileId: profile.id } }),
    ...(p.awards?.length
      ? [
          db.award.createMany({
            data: p.awards.map((a, i) => ({
              profileId: profile.id,
              title: String(a.title ?? ""),
              issuer: String(a.issuer ?? ""),
              date: String(a.date ?? ""),
              description: String(a.description ?? ""),
              sortOrder: i,
            })),
          }),
        ]
      : []),
  ]);

  return NextResponse.json({ ok: true, imported: true });
});
