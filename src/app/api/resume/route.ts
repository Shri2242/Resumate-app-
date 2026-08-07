import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser, ensureProfile, ensureSettings } from "@/lib/profile";
import type { Experience, Education, Project, Certification, Award, Skills, PersonalInfo } from "@/types";
import { EMPTY_PERSONAL_INFO, EMPTY_SKILLS } from "@/types";

// GET full profile (structured)
export const GET = withAuth(async (user) => {
  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json({ profile: null });
  }
  return NextResponse.json({ profile });
});

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

// PUT full profile (replace structured data)
export const PUT = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const data = body as {
    personalInfo?: Partial<PersonalInfo>;
    summary?: string;
    skills?: Partial<Skills>;
    experiences?: Array<Partial<Experience>>;
    education?: Array<Partial<Education>>;
    projects?: Array<Partial<Project>>;
    certifications?: Array<Partial<Certification>>;
    awards?: Array<Partial<Award>>;
  };

  await ensureProfile(user.id);
  await ensureSettings(user.id);

  const profile = await db.profile.findUnique({ where: { userId: user.id } });
  if (!profile) return NextResponse.json({ error: "Profile missing" }, { status: 500 });

  // Normalize inputs
  const personalInfo: PersonalInfo = {
    ...EMPTY_PERSONAL_INFO,
    ...(data.personalInfo ?? {}),
  };
  const skills: Skills = { ...EMPTY_SKILLS, ...(data.skills ?? {}) };

  await db.$transaction([
    db.profile.update({
      where: { userId: user.id },
      data: {
        personalInfo: JSON.stringify(personalInfo),
        summary: data.summary ?? "",
        skills: JSON.stringify(skills),
      },
    }),

    // Replace experiences
    db.experience.deleteMany({ where: { profileId: profile.id } }),
    ...(data.experiences?.length
      ? [
          db.experience.createMany({
            data: data.experiences.map((e, i) => ({
              profileId: profile.id,
              title: e.title ?? "",
              company: e.company ?? "",
              location: e.location ?? "",
              startDate: e.startDate ?? "",
              endDate: e.endDate ?? "",
              current: e.current ?? false,
              bulletPoints: JSON.stringify(e.bulletPoints ?? []),
              sortOrder: e.sortOrder ?? i,
            })),
          }),
        ]
      : []),

    // Replace education
    db.education.deleteMany({ where: { profileId: profile.id } }),
    ...(data.education?.length
      ? [
          db.education.createMany({
            data: data.education.map((e, i) => ({
              profileId: profile.id,
              degree: e.degree ?? "",
              institution: e.institution ?? "",
              location: e.location ?? "",
              graduationDate: e.graduationDate ?? "",
              gpa: e.gpa ?? "",
              sortOrder: e.sortOrder ?? i,
            })),
          }),
        ]
      : []),

    // Replace projects
    db.project.deleteMany({ where: { profileId: profile.id } }),
    ...(data.projects?.length
      ? [
          db.project.createMany({
            data: data.projects.map((p, i) => ({
              profileId: profile.id,
              title: p.title ?? "",
              description: p.description ?? "",
              technologies: JSON.stringify(p.technologies ?? []),
              url: p.url ?? "",
              startDate: p.startDate ?? "",
              endDate: p.endDate ?? "",
              sortOrder: p.sortOrder ?? i,
            })),
          }),
        ]
      : []),

    // Replace certifications
    db.certification.deleteMany({ where: { profileId: profile.id } }),
    ...(data.certifications?.length
      ? [
          db.certification.createMany({
            data: data.certifications.map((c, i) => ({
              profileId: profile.id,
              name: c.name ?? "",
              issuer: c.issuer ?? "",
              issueDate: c.issueDate ?? "",
              credentialId: c.credentialId ?? "",
              sortOrder: c.sortOrder ?? i,
            })),
          }),
        ]
      : []),

    // Replace awards
    db.award.deleteMany({ where: { profileId: profile.id } }),
    ...(data.awards?.length
      ? [
          db.award.createMany({
            data: data.awards.map((a, i) => ({
              profileId: profile.id,
              title: a.title ?? "",
              issuer: a.issuer ?? "",
              date: a.date ?? "",
              description: a.description ?? "",
              sortOrder: a.sortOrder ?? i,
            })),
          }),
        ]
      : []),
  ]);

  const fresh = await getProfileForUser(user.id);
  return NextResponse.json({ profile: fresh, _uid: uid() });
});
