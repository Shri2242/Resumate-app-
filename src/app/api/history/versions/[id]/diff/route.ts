import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { getProfileForUser } from "@/lib/profile";
import type {
  TailoredContent,
  Experience,
  Education,
  Project,
  Certification,
  Award,
  Skills,
  PersonalInfo,
} from "@/types";

// GET: diff a tailored version against the user's current master resume
// Returns side-by-side content + a computed change list
export const GET = withAuth(async (user, _req, { params }) => {
  const resolvedParams = await params;
  const id = Array.isArray(resolvedParams.id) ? resolvedParams.id[0] : resolvedParams.id;
  const version = await db.resumeVersion.findFirst({
    where: { id, userId: user.id },
  });
  if (!version) {
    return NextResponse.json({ error: "Version not found" }, { status: 404 });
  }
  const profile = await getProfileForUser(user.id);
  if (!profile) {
    return NextResponse.json({ error: "Master resume not found" }, { status: 404 });
  }

  const master: TailoredContent = {
    personalInfo: profile.personalInfo,
    summary: profile.summary,
    experiences: profile.experiences,
    education: profile.education,
    projects: profile.projects,
    skills: profile.skills,
    certifications: profile.certifications,
    awards: profile.awards,
  };
  const tailored = JSON.parse(version.tailoredContent || "{}") as TailoredContent;

  const changes = computeDiff(master, tailored);

  return NextResponse.json({
    master,
    tailored,
    changes,
    version: {
      id: version.id,
      jobTitle: version.jobTitle,
      company: version.company,
      templateId: version.templateId,
      matchScore: version.matchScore,
      createdAt: version.createdAt.toISOString(),
    },
  });
});

interface DiffChange {
  id: string;
  section: string;
  type: "added" | "removed" | "modified" | "reordered";
  description: string;
}

function computeDiff(master: TailoredContent, tailored: TailoredContent): DiffChange[] {
  const changes: DiffChange[] = [];
  let cid = 0;
  const next = () => `d${++cid}`;

  // Summary
  if ((master.summary || "") !== (tailored.summary || "")) {
    changes.push({
      id: next(),
      section: "Summary",
      type: "modified",
      description: "Professional summary was adjusted for this role.",
    });
  }

  // Personal info title
  if (master.personalInfo.title !== tailored.personalInfo.title) {
    changes.push({
      id: next(),
      section: "Personal Info",
      type: "modified",
      description: `Title changed from "${master.personalInfo.title || "—"}" to "${tailored.personalInfo.title || "—"}".`,
    });
  }

  // Experiences: compare by title+company
  const expDiff = diffArrays(
    master.experiences,
    tailored.experiences,
    (e) => `${e.title}|${e.company}`
  );
  for (const e of expDiff.added) {
    changes.push({
      id: next(),
      section: "Experience",
      type: "added",
      description: `Added experience: ${e.title} at ${e.company}.`,
    });
  }
  for (const e of expDiff.removed) {
    changes.push({
      id: next(),
      section: "Experience",
      type: "removed",
      description: `Excluded experience: ${e.title} at ${e.company}.`,
    });
  }
  // Modified bullets
  for (const pair of expDiff.matched) {
    const m = pair[0];
    const t = pair[1];
    if (JSON.stringify(m.bulletPoints) !== JSON.stringify(t.bulletPoints)) {
      changes.push({
        id: next(),
        section: "Experience",
        type: "modified",
        description: `Rephrased bullet points for ${m.title} at ${m.company}.`,
      });
    }
  }
  if (master.experiences.length === tailored.experiences.length && !arraysSameOrder(master.experiences, tailored.experiences, (e) => `${e.title}|${e.company}`)) {
    changes.push({
      id: next(),
      section: "Experience",
      type: "reordered",
      description: "Experiences were reordered by relevance.",
    });
  }

  // Education
  const eduDiff = diffArrays(
    master.education,
    tailored.education,
    (e) => `${e.degree}|${e.institution}`
  );
  for (const e of eduDiff.removed) {
    changes.push({
      id: next(),
      section: "Education",
      type: "removed",
      description: `Excluded education: ${e.degree} at ${e.institution}.`,
    });
  }

  // Projects
  const projDiff = diffArrays(
    master.projects,
    tailored.projects,
    (p) => p.title
  );
  for (const p of projDiff.added) {
    changes.push({
      id: next(),
      section: "Projects",
      type: "added",
      description: `Added project: ${p.title}.`,
    });
  }
  for (const p of projDiff.removed) {
    changes.push({
      id: next(),
      section: "Projects",
      type: "removed",
      description: `Excluded project: ${p.title}.`,
    });
  }

  // Skills
  const mSkills = new Set([
    ...master.skills.technical,
    ...master.skills.tools,
    ...master.skills.soft,
    ...master.skills.languages,
  ].map((s) => s.toLowerCase()));
  const tSkills = new Set([
    ...tailored.skills.technical,
    ...tailored.skills.tools,
    ...tailored.skills.soft,
    ...tailored.skills.languages,
  ].map((s) => s.toLowerCase()));
  const addedSkills = [...tSkills].filter((s) => !mSkills.has(s));
  const removedSkills = [...mSkills].filter((s) => !tSkills.has(s));
  if (addedSkills.length > 0) {
    changes.push({
      id: next(),
      section: "Skills",
      type: "added",
      description: `Emphasized skills: ${addedSkills.slice(0, 5).join(", ")}.`,
    });
  }
  if (removedSkills.length > 0) {
    changes.push({
      id: next(),
      section: "Skills",
      type: "removed",
      description: `De-emphasized skills: ${removedSkills.slice(0, 5).join(", ")}.`,
    });
  }

  // Certifications
  const certDiff = diffArrays(
    master.certifications,
    tailored.certifications,
    (c) => c.name
  );
  for (const c of certDiff.removed) {
    changes.push({
      id: next(),
      section: "Certifications",
      type: "removed",
      description: `Excluded certification: ${c.name}.`,
    });
  }

  return changes;
}

function diffArrays<T>(
  master: T[],
  tailored: T[],
  keyFn: (item: T) => string
): {
  added: T[];
  removed: T[];
  matched: Array<[T, T]>;
} {
  const masterMap = new Map(master.map((m) => [keyFn(m), m]));
  const tailoredMap = new Map(tailored.map((t) => [keyFn(t), t]));
  const added = tailored.filter((t) => !masterMap.has(keyFn(t)));
  const removed = master.filter((m) => !tailoredMap.has(keyFn(m)));
  const matched: Array<[T, T]> = [];
  for (const t of tailored) {
    const m = masterMap.get(keyFn(t));
    if (m) matched.push([m, t]);
  }
  return { added, removed, matched };
}

function arraysSameOrder<T>(a: T[], b: T[], keyFn: (item: T) => string): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, i) => keyFn(item) === keyFn(b[i]));
}
