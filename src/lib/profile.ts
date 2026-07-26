// Helpers to serialize Prisma records into typed Profile objects (JSON columns -> objects).

import { db } from "@/lib/db";
import type {
  Profile,
  PersonalInfo,
  Skills,
  Experience,
  Education,
  Project,
  Certification,
  Award,
} from "@/types";
import { EMPTY_PERSONAL_INFO, EMPTY_SKILLS } from "@/types";

function safeParse<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

export async function getProfileForUser(userId: string): Promise<Profile | null> {
  const p = await db.profile.findUnique({
    where: { userId },
    include: {
      experiences: { orderBy: { sortOrder: "asc" } },
      education: { orderBy: { sortOrder: "asc" } },
      projects: { orderBy: { sortOrder: "asc" } },
      certifications: { orderBy: { sortOrder: "asc" } },
      awards: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!p) return null;
  const personalInfo: PersonalInfo = {
    ...EMPTY_PERSONAL_INFO,
    ...safeParse<Partial<PersonalInfo>>(p.personalInfo, {}),
  };
  const skills: Skills = { ...EMPTY_SKILLS, ...safeParse<Partial<Skills>>(p.skills, {}) };
  // Deserialize JSON string columns on child records (bulletPoints, technologies).
  const experiences: Experience[] = p.experiences.map((e) => ({
    id: e.id,
    title: e.title,
    company: e.company,
    location: e.location,
    startDate: e.startDate,
    endDate: e.endDate,
    current: e.current,
    bulletPoints: safeParse<string[]>(e.bulletPoints, []),
    sortOrder: e.sortOrder,
  }));
  const education: Education[] = p.education.map((e) => ({
    id: e.id,
    degree: e.degree,
    institution: e.institution,
    location: e.location,
    graduationDate: e.graduationDate,
    gpa: e.gpa,
    sortOrder: e.sortOrder,
  }));
  const projects: Project[] = p.projects.map((pr) => ({
    id: pr.id,
    title: pr.title,
    description: pr.description,
    technologies: safeParse<string[]>(pr.technologies, []),
    url: pr.url,
    startDate: pr.startDate,
    endDate: pr.endDate,
    sortOrder: pr.sortOrder,
  }));
  const certifications: Certification[] = p.certifications.map((c) => ({
    id: c.id,
    name: c.name,
    issuer: c.issuer,
    issueDate: c.issueDate,
    credentialId: c.credentialId,
    sortOrder: c.sortOrder,
  }));
  const awards: Award[] = p.awards.map((a) => ({
    id: a.id,
    title: a.title,
    issuer: a.issuer,
    date: a.date,
    description: a.description,
    sortOrder: a.sortOrder,
  }));
  return {
    id: p.id,
    userId: p.userId,
    personalInfo,
    summary: p.summary,
    skills,
    confidence: safeParse<Record<string, "high" | "medium" | "low">>(p.confidence, {}),
    experiences,
    education,
    projects,
    certifications,
    awards,
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function ensureProfile(userId: string): Promise<Profile> {
  let p = await getProfileForUser(userId);
  if (!p) {
    await db.profile.create({
      data: {
        userId,
        personalInfo: JSON.stringify(EMPTY_PERSONAL_INFO),
        skills: JSON.stringify(EMPTY_SKILLS),
        confidence: JSON.stringify({}),
      },
    });
    p = await getProfileForUser(userId);
  }
  return p!;
}

export async function ensureSettings(userId: string) {
  let s = await db.settings.findUnique({ where: { userId } });
  if (!s) {
    s = await db.settings.create({ data: { userId } });
  }
  return s;
}
