import { describe, it, expect } from "vitest";
import { tailorResume } from "../orchestrator";
import type { Profile, JobData, MatchAnalysis } from "@/types";

describe("Resume Tailoring Engine", () => {
  const mockProfile: Profile = {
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

  const mockJob: JobData = {
    jobTitle: "Senior Product Engineer",
    company: "Future Tech",
    location: "New York, NY",
    jobType: "Full-time",
    experienceLevel: "Senior",
    requirements: ["Release Planning", "TypeScript", "React"],
    preferred: ["Agile", "Next.js"],
    responsibilities: ["Develop product features", "Deploy updates"],
    benefits: [],
    skills: {
      technical: ["Release Planning", "TypeScript", "React"],
      soft: [],
      domain: ["SaaS"],
      tools: [],
    },
  };

  const mockAnalysis: MatchAnalysis = {
    overall: 60,
    categories: [],
    matchedKeywords: ["React"],
    missingKeywords: ["Release Planning", "TypeScript"],
    missingCritical: ["Release Planning", "TypeScript"],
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

  it("should structurally align the resume under fallback tailoring conditions", async () => {
    // Force call the fallback tailor to verify mapping rules
    const { tailored, changes } = await tailorResume(mockProfile, mockJob, mockAnalysis);

    // 1. Title alignment
    expect(tailored.personalInfo.title).toBe("Senior Product Engineer");

    // 2. Summary alignment (mentions missing critical skills)
    expect(tailored.summary).toContain("Senior Product Engineer");
    expect(tailored.summary).toContain("Release Planning");
    expect(tailored.summary).toContain("TypeScript");

    // 3. Technical skills enrichment
    expect(tailored.skills.technical).toContain("Release Planning");
    expect(tailored.skills.technical).toContain("TypeScript");
    expect(tailored.skills.technical).toContain("Agile");

    // 4. Experience bullet point rephrase & leadership verb prepended
    expect(tailored.experiences[0].bulletPoints[0]).toBe("Spearheaded and developed product features using JavaScript and React.");
    expect(tailored.experiences[0].bulletPoints[2]).toContain("Release Planning");

    // 5. Project tech stack alignment
    expect(tailored.projects[0].technologies).toContain("Release Planning");
    expect(tailored.projects[0].technologies).toContain("TypeScript");

    // 6. Verification of changes list
    expect(changes.length).toBeGreaterThanOrEqual(5);
    expect(changes.some(c => c.section === "personalInfo" && c.type === "modify")).toBe(true);
    expect(changes.some(c => c.section === "skills" && c.type === "add")).toBe(true);
  });
});
