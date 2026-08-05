import { describe, it, expect } from "vitest";
import { tailorResume, isSkillKeyword } from "../orchestrator";
import type { Profile, JobData, MatchAnalysis } from "@/types";

const baseProfile: Profile = {
  id: "p1",
  userId: "u1",
  personalInfo: {
    name: "John Doe",
    email: "john@example.com",
    phone: "123-456-7890",
    location: "San Francisco, CA",
    linkedin: "linkedin.com/in/johndoe",
    portfolio: "johndoe.dev",
    title: "Software Developer",
  },
  summary: "Experienced in building web applications using React and Node.",
  experiences: [
    {
      id: "exp-1",
      title: "Software Engineer",
      company: "Acme Corp",
      location: "Remote",
      startDate: "Jan 2021",
      endDate: "Present",
      current: true,
      bulletPoints: [
        "Developed product features using JavaScript and React.",
        "Collaborated with engineers to deploy updates.",
      ],
      sortOrder: 0,
    },
    {
      id: "exp-2",
      title: "Junior Developer",
      company: "Beta Ltd",
      location: "Remote",
      startDate: "Jun 2019",
      endDate: "Dec 2020",
      current: false,
      bulletPoints: [
        "Built REST APIs using Node.js.",
        "Maintained code quality via code reviews.",
      ],
      sortOrder: 1,
    },
  ],
  education: [
    {
      id: "edu-1",
      degree: "BS Computer Science",
      institution: "State University",
      location: "City, State",
      graduationDate: "May 2020",
      gpa: "3.8",
      sortOrder: 0,
    },
  ],
  projects: [
    {
      id: "prj-1",
      title: "E-commerce platform",
      description: "Built a storefront with React and express.",
      technologies: ["React", "Express"],
      url: "github.com/john/shop",
      startDate: "Jun 2020",
      endDate: "Dec 2020",
      sortOrder: 0,
    },
  ],
  skills: {
    technical: ["React", "Node", "JavaScript"],
    soft: ["Teamwork", "Communication"],
    languages: ["English"],
    tools: ["Git", "VS Code"],
  },
  certifications: [],
  awards: [],
  confidence: {},
  updatedAt: "2026-08-04T12:00:00Z",
};

const baseJob: JobData = {
  jobTitle: "Senior Product Engineer",
  company: "Future Tech",
  location: "New York, NY",
  jobType: "Full-time",
  experienceLevel: "Senior",
  requirements: ["Release Planning", "TypeScript", "React", "Kubernetes"],
  preferred: ["Agile", "Next.js"],
  responsibilities: ["Develop product features", "Deploy updates"],
  benefits: [],
  skills: {
    technical: ["Release Planning", "TypeScript", "React", "Kubernetes"],
    soft: [],
    domain: ["SaaS"],
    tools: [],
  },
};

const baseAnalysis: MatchAnalysis = {
  overall: 60,
  categories: [],
  matchedKeywords: ["React"],
  missingKeywords: ["Release Planning", "TypeScript", "Kubernetes"],
  missingCritical: ["Release Planning", "TypeScript", "Kubernetes"],
  missingPreferred: ["Agile", "Next.js"],
  missingOptional: [],
  fitSummary: "",
  whyStrongMatch: [],
  scoreBreakdown: [],
  resumeStrengths: [],
  improvementOpportunities: [],
  transferableSkills: [],
  expectedScoreAfterTailoring: 85,
  analysisVersion: "v5",
  evidenceSkills: [],
  matchBreakdown: {
    overall: 60,
    skills: 50,
    experience: 50,
    projects: 50,
    education: 80,
    domain: 50,
    leadership: 40,
    communication: 50,
  },
  recruiterConfidence: { stars: 3, score: 60, reason: "" },
  expectedImprovement: { currentScore: 60, expectedScore: 85, gain: 25, explanation: "" },
  suggestions: [],
};

describe("Resume Tailoring Engine (Semantic Evidence Driven)", () => {

  // ── Test 1: Evidence found → skill enriched; no evidence → skill blocked ──
  it("should align evidenced skills but strictly exclude non-evidenced skills (Kubernetes)", async () => {
    const profile = {
      ...baseProfile,
      experiences: [
        {
          ...baseProfile.experiences[0],
          bulletPoints: [
            ...baseProfile.experiences[0].bulletPoints,
            // "release planning" directly in bullet → evidence for "Release Planning"
            "Participated in release planning and milestone tracking.",
          ],
        },
        baseProfile.experiences[1],
      ],
    };

    const { tailored, changes } = await tailorResume(profile, baseJob, baseAnalysis);

    // Evidenced: "Release Planning" must appear in skills
    expect(tailored.skills.technical).toContain("Release Planning");

    // Non-evidenced: "Kubernetes" must be completely absent
    expect(tailored.skills.technical).not.toContain("Kubernetes");
    expect(tailored.experiences[0].bulletPoints.some(b => b.includes("Kubernetes"))).toBe(false);
    expect(tailored.projects[0].technologies).not.toContain("Kubernetes");

    // Title always aligned
    expect(tailored.personalInfo.title).toBe("Senior Product Engineer");

    // Changes log accuracy
    expect(changes.some(c => c.section === "skills" && c.description.includes("Release Planning"))).toBe(true);
    expect(changes.some(c => c.section === "skills" && c.description.includes("Kubernetes"))).toBe(false);
  });

  // ── Test 2: Multiple experiences get leadership verbs ──
  it("should apply leadership verb to top 2 experiences, not just the first", async () => {
    const { tailored, changes } = await tailorResume(baseProfile, baseJob, baseAnalysis);

    // Both experience bullet[0]s should be enhanced (neither originally starts with a leadership verb)
    const exp0First = tailored.experiences[0].bulletPoints[0].toLowerCase();
    const exp1First = tailored.experiences[1].bulletPoints[0].toLowerCase();

    expect(
      /^(led|spearheaded|managed|owned|drove|built|launched)/.test(exp0First)
    ).toBe(true);

    expect(
      /^(led|spearheaded|managed|owned|drove|built|launched)/.test(exp1First)
    ).toBe(true);

    // Changes log should reference the experience section
    expect(changes.some(c => c.section === "experiences")).toBe(true);
  });

  // ── Test 3: Zero-evidence profile → skills untouched, no keyword injection ──
  it("should not inject any skills when the profile has zero evidence for any missing skill", async () => {
    // baseProfile has React/Node/JS — no containers, no cloud, no IaC
    const { tailored, changes, changeSummary } = await tailorResume(baseProfile, baseJob, {
      ...baseAnalysis,
      matchedKeywords: [],
      // Kubernetes, Terraform, Helm → DevOps cluster, no overlap with React/Node/JS profile
      missingCritical: ["Kubernetes", "Terraform", "Helm"],
      missingPreferred: ["ArgoCD", "Pulumi"],
    });

    // None of these DevOps skills should be injected — no evidence in the profile
    expect(tailored.skills.technical).not.toContain("Kubernetes");
    expect(tailored.skills.technical).not.toContain("Terraform");
    expect(tailored.skills.technical).not.toContain("Helm");
    expect(tailored.skills.technical).not.toContain("ArgoCD");
    expect(tailored.skills.technical).not.toContain("Pulumi");

    // No skills section change should be recorded
    expect(changes.some(c => c.section === "skills")).toBe(false);

    // Title must still be updated (harmless factual alignment)
    expect(tailored.personalInfo.title).toBe("Senior Product Engineer");

    // changeSummary should NOT mention skills — only what actually changed
    expect(changeSummary.toLowerCase()).not.toContain("skills");
    // changeSummary should reference actual sections modified (at minimum personalInfo)
    expect(changeSummary.toLowerCase()).toMatch(/personalinfo|experiences/i);
  });

  // ── Test 4: Token-set matching catches reversed word-order phrases ──
  it("should match 'planning product releases' to 'Release Planning' via token-set matching", async () => {
    const profileWithReversedPhrase = {
      ...baseProfile,
      experiences: [
        {
          ...baseProfile.experiences[0],
          bulletPoints: [
            ...baseProfile.experiences[0].bulletPoints,
            // Words present but in different order → token-set matching should catch it
            "Responsible for planning product releases on a quarterly cycle.",
          ],
        },
        baseProfile.experiences[1],
      ],
    };

    const { tailored } = await tailorResume(profileWithReversedPhrase, baseJob, baseAnalysis);

    // "Release Planning" should be matched because "release" and "planning" are both present
    expect(tailored.skills.technical).toContain("Release Planning");
  });

});

describe("Concise Skill Keyword vs Statement Classification Heuristics", () => {
  it("should classify concise tools and skill terms as true", () => {
    expect(isSkillKeyword("SQL")).toBe(true);
    expect(isSkillKeyword("A/B Testing")).toBe(true);
    expect(isSkillKeyword("Product Management")).toBe(true);
    expect(isSkillKeyword("TypeScript")).toBe(true);
    expect(isSkillKeyword("React")).toBe(true);
  });

  it("should identify and filter out requirement sentences, degrees, and tenure statements", () => {
    // Word count exceeds limit (> 4 words)
    expect(isSkillKeyword("Bachelor's degree in Computer Science or Business")).toBe(false);
    expect(isSkillKeyword("2-3 years product experience, preferably in SaaS")).toBe(false);
    
    // Contains qualification/statement-like verbs/nouns
    expect(isSkillKeyword("proven track record")).toBe(false);
    expect(isSkillKeyword("ability to present information")).toBe(false);
    expect(isSkillKeyword("excellent written and verbal communication")).toBe(false);
    expect(isSkillKeyword("must have years of experience")).toBe(false);
  });
});
