"use client";

import * as React from "react";
import { useState, useRef, useCallback, useEffect } from "react";
import {
  FileText,
  UploadCloud,
  FileCheck2,
  X,
  Loader2,
  ArrowRight,
  ArrowLeft,
  Check,
  Plus,
  Trash2,
  Sparkles,
  ScanLine,
  Wand2,
  FileDown,
  PencilLine,
  Briefcase,
  GraduationCap,
  Mail,
  Phone,
  MapPin,
  Linkedin,
  Globe,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { useApp } from "@/lib/store";
import { api, ApiError } from "@/lib/api-client";
import {
  EMPTY_PERSONAL_INFO,
  EMPTY_SKILLS,
  type Profile,
  type PersonalInfo,
  type Skills,
  type Experience,
  type Education,
  type Project,
  type Certification,
  type Award,
} from "@/types";

/* ---------- helpers ---------- */

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1] ?? "";
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function emptyProfile(): Profile {
  return {
    id: "",
    userId: "",
    personalInfo: { ...EMPTY_PERSONAL_INFO },
    summary: "",
    skills: { ...EMPTY_SKILLS },
    confidence: {},
    experiences: [],
    education: [],
    projects: [],
    certifications: [],
    awards: [],
    updatedAt: "",
  };
}

function newExperience(): Experience {
  return {
    id: uid("exp"),
    title: "",
    company: "",
    location: "",
    startDate: "",
    endDate: "",
    current: false,
    bulletPoints: [],
    sortOrder: 0,
  };
}

function newEducation(): Education {
  return {
    id: uid("edu"),
    degree: "",
    institution: "",
    location: "",
    graduationDate: "",
    gpa: "",
    sortOrder: 0,
  };
}

const ACCEPTED_EXT = [".pdf", ".docx"];
const MAX_BYTES = 5 * 1024 * 1024;

/* ---------- Stepper ---------- */

const STEPS = [
  { id: 1, label: "Welcome", icon: Sparkles },
  { id: 2, label: "Upload Resume", icon: UploadCloud },
  { id: 3, label: "Review & Confirm", icon: PencilLine },
] as const;

function Stepper({
  current,
  maxReached,
  onJump,
}: {
  current: number;
  maxReached: number;
  onJump: (s: number) => void;
}) {
  return (
    <nav aria-label="Onboarding progress" className="w-full">
      <ol className="flex items-center gap-2 sm:gap-3">
        {STEPS.map((step, idx) => {
          const isDone = step.id < current;
          const isActive = step.id === current;
          const canJump = step.id <= maxReached;
          return (
            <li key={step.id} className="flex flex-1 items-center gap-2 sm:gap-3">
              <button
                type="button"
                disabled={!canJump}
                onClick={() => canJump && onJump(step.id)}
                className={`group flex items-center gap-2 ${canJump ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}
                aria-current={isActive ? "step" : undefined}
              >
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors sm:size-9 sm:text-sm ${
                    isActive
                      ? "border-primary bg-primary text-primary-foreground"
                      : isDone
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  {isDone ? (
                    <Check className="size-4" />
                  ) : (
                    <step.icon className="size-4" />
                  )}
                </span>
                <span
                  className={`hidden text-sm font-medium sm:inline ${
                    isActive
                      ? "text-foreground"
                      : isDone
                        ? "text-foreground"
                        : "text-muted-foreground"
                  }`}
                >
                  {step.label}
                </span>
              </button>
              {idx < STEPS.length - 1 && (
                <div
                  className={`h-0.5 flex-1 rounded-full transition-colors ${
                    step.id < current ? "bg-primary" : "bg-border"
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ---------- Step 1: Welcome ---------- */

function WelcomeStep({
  name,
  setName,
  onNext,
  onSkip,
  skipping,
}: {
  name: string;
  setName: (n: string) => void;
  onNext: () => void;
  onSkip: () => void;
  skipping: boolean;
}) {
  const items = [
    {
      icon: FileText,
      title: "One structured master resume",
      desc: "Upload once and we'll structure every section so you can reuse it forever.",
    },
    {
      icon: ScanLine,
      title: "Instant ATS match analysis",
      desc: "Paste any job description and get a category-by-category match score in seconds.",
    },
    {
      icon: Wand2,
      title: "AI tailoring with full transparency",
      desc: "Our AI rewrites your resume for each role — and shows you exactly what changed and why.",
    },
    {
      icon: FileDown,
      title: "ATS-friendly PDF & DOCX export",
      desc: "Export clean, parseable resumes designed to sail through applicant tracking systems.",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <div className="space-y-3 text-center">
        <Badge variant="secondary" className="mx-auto gap-1.5">
          <Sparkles className="size-3.5" />
          Welcome to Resumate
        </Badge>
        <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          Smarter resumes, better interviews.
        </h1>
        <p className="mx-auto max-w-2xl text-pretty text-muted-foreground sm:text-lg">
          Resumate turns your existing resume into a structured profile, then
          uses AI to tailor it for every job — with full transparency and
          ATS-ready exports.
        </p>
      </div>

      <div className="mx-auto max-w-sm space-y-2 text-left bg-muted/40 p-5 rounded-xl border">
        <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">What should we call you?</label>
        <Input
          type="text"
          placeholder="Enter your full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="bg-background"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((it) => (
          <Card
            key={it.title}
            className="gap-3 py-5 shadow-sm transition-shadow hover:shadow-md"
          >
            <CardContent className="space-y-2">
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <it.icon className="size-5" />
              </div>
              <h3 className="text-base font-semibold">{it.title}</h3>
              <p className="text-sm text-muted-foreground">{it.desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button size="lg" onClick={onNext} className="sm:min-w-48">
          Get Started
          <ArrowRight className="size-4" />
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={onSkip}
          disabled={skipping}
          className="sm:min-w-48"
        >
          {skipping && <Loader2 className="size-4 animate-spin" />}
          {skipping ? "Skipping…" : "Skip for now"}
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        You can complete your profile anytime from the dashboard.
      </p>
    </div>
  );
}

/* ---------- Step 2: Upload Resume ---------- */

function UploadStep({
  onNext,
  onEnterManually,
}: {
  onNext: () => void;
  onEnterManually: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (progressTimer.current) clearInterval(progressTimer.current);
    };
  }, []);

  const validateFile = useCallback((f: File): string | null => {
    const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase();
    if (!ACCEPTED_EXT.includes(ext)) {
      return "Only .pdf and .docx files are supported.";
    }
    if (f.size > MAX_BYTES) {
      return "File exceeds the 5 MB limit.";
    }
    return null;
  }, []);

  const pickFile = useCallback(
    (f: File | null) => {
      if (!f) return;
      const err = validateFile(f);
      if (err) {
        toast.error(err);
        return;
      }
      setFile(f);
    },
    [validateFile]
  );

  const startParsingProgress = useCallback(() => {
    setProgress(8);
    progressTimer.current = setInterval(() => {
      setProgress((p) => {
        // Asymptotic approach to 92% — jumps to 100 on success.
        if (p >= 92) return p;
        const next = p + Math.max(1, (92 - p) * 0.12);
        return Math.min(92, next);
      });
    }, 350);
  }, []);

  const stopParsingProgress = useCallback(() => {
    if (progressTimer.current) clearInterval(progressTimer.current);
    progressTimer.current = null;
  }, []);

  const handleParse = async () => {
    if (!file) {
      toast.error("Please choose a file first.");
      return;
    }
    setParsing(true);
    startParsingProgress();
    try {
      const base64 = await fileToBase64(file);
      await api("/api/resume/parse", {
        method: "POST",
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type || "application/octet-stream",
          fileData: base64,
        }),
      });
      setProgress(100);
      stopParsingProgress();
      toast.success("Resume parsed successfully!");
      // brief beat to show 100%
      setTimeout(() => onNext(), 450);
    } catch (err) {
      stopParsingProgress();
      setParsing(false);
      setProgress(0);
      const msg =
        err instanceof ApiError
          ? err.message
          : "We couldn't parse this resume. Please try again or enter your profile manually.";
      toast.error(msg);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0];
    pickFile(f);
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="space-y-1 text-center">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Upload your resume
        </h2>
        <p className="text-muted-foreground">
          We&apos;ll parse it into a structured profile you can edit. Supports
          PDF and DOCX up to 5 MB.
        </p>
      </div>

      {!parsing ? (
        <>
          {!file ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors ${
                dragActive
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:border-primary/40 hover:bg-accent/40"
              }`}
            >
              <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UploadCloud className="size-7" />
              </div>
              <div>
                <p className="text-base font-medium">
                  Drag &amp; drop your resume here
                </p>
                <p className="text-sm text-muted-foreground">
                  or click to browse — .pdf or .docx, max 5 MB
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => inputRef.current?.click()}
              >
                <FileText className="size-4" />
                Choose file
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
            </div>
          ) : (
            <Card className="gap-3 py-4">
              <CardContent className="flex items-center gap-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileCheck2 className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatBytes(file.size)} ·{" "}
                    {(file.name.split(".").pop() ?? "").toUpperCase()}
                  </p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setFile(null)}
                  aria-label="Remove file"
                >
                  <X className="size-4" />
                </Button>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-muted-foreground"
              onClick={onEnterManually}
            >
              Enter manually instead
            </Button>
            <Button
              type="button"
              onClick={handleParse}
              disabled={!file}
              className="sm:min-w-40"
            >
              <Sparkles className="size-4" />
              Parse Resume
            </Button>
          </div>
        </>
      ) : (
        <Card className="gap-5 py-8">
          <CardContent className="space-y-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="relative flex size-16 items-center justify-center">
                <div className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
                <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Loader2 className="size-7 animate-spin" />
                </div>
              </div>
              <div>
                <p className="text-lg font-semibold">Analyzing your resume…</p>
                <p className="text-sm text-muted-foreground">
                  Our AI is extracting your experience, skills, and education.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Progress value={progress} className="h-2" />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{Math.round(progress)}%</span>
                <span>This usually takes 5–15 seconds</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* ---------- Step 3: Review & Confirm ---------- */

interface DraftState {
  personalInfo: PersonalInfo;
  summary: string;
  skills: Skills;
  experiences: Experience[];
  education: Education[];
  projects: Project[];
  certifications: Certification[];
  awards: Award[];
}

function profileToDraft(p: Profile): DraftState {
  return {
    personalInfo: { ...p.personalInfo },
    summary: p.summary ?? "",
    skills: {
      technical: [...p.skills.technical],
      soft: [...p.skills.soft],
      languages: [...p.skills.languages],
      tools: [...p.skills.tools],
    },
    experiences: p.experiences.map((e) => ({ ...e, bulletPoints: [...e.bulletPoints] })),
    education: p.education.map((e) => ({ ...e })),
    projects: p.projects.map((x) => ({ ...x, technologies: [...x.technologies] })),
    certifications: p.certifications.map((x) => ({ ...x })),
    awards: p.awards.map((x) => ({ ...x })),
  };
}

function FieldLabel({
  children,
  htmlFor,
}: {
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">
      {children}
    </Label>
  );
}

function ReviewStep({
  draft,
  setDraft,
  onBack,
  onSave,
  saving,
}: {
  draft: DraftState;
  setDraft: React.Dispatch<React.SetStateAction<DraftState | null>>;
  onBack: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  const updatePersonal = <K extends keyof PersonalInfo>(
    key: K,
    value: PersonalInfo[K]
  ) => {
    setDraft((d) => (d ? { ...d, personalInfo: { ...d.personalInfo, [key]: value } } : d));
  };

  const updateSkill = (key: keyof Skills, raw: string) => {
    const arr = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setDraft((d) => (d ? { ...d, skills: { ...d.skills, [key]: arr } } : d));
  };

  const updateExperience = (id: string, patch: Partial<Experience>) => {
    setDraft((d) =>
      d
        ? {
            ...d,
            experiences: d.experiences.map((e) =>
              e.id === id ? { ...e, ...patch } : e
            ),
          }
        : d
    );
  };

  const removeExperience = (id: string) => {
    setDraft((d) =>
      d ? { ...d, experiences: d.experiences.filter((e) => e.id !== id) } : d
    );
  };

  const addExperience = () => {
    setDraft((d) =>
      d
        ? {
            ...d,
            experiences: [
              ...d.experiences,
              { ...newExperience(), sortOrder: d.experiences.length },
            ],
          }
        : d
    );
  };

  const updateEducation = (id: string, patch: Partial<Education>) => {
    setDraft((d) =>
      d
        ? {
            ...d,
            education: d.education.map((e) =>
              e.id === id ? { ...e, ...patch } : e
            ),
          }
        : d
    );
  };

  const removeEducation = (id: string) => {
    setDraft((d) =>
      d ? { ...d, education: d.education.filter((e) => e.id !== id) } : d
    );
  };

  const addEducation = () => {
    setDraft((d) =>
      d
        ? {
            ...d,
            education: [
              ...d.education,
              { ...newEducation(), sortOrder: d.education.length },
            ],
          }
        : d
    );
  };

  const skillFields: { key: keyof Skills; label: string; placeholder: string }[] = [
    { key: "technical", label: "Technical Skills", placeholder: "React, TypeScript, Node.js, Python" },
    { key: "tools", label: "Tools & Platforms", placeholder: "Git, Docker, AWS, Figma, Jira" },
    { key: "soft", label: "Soft Skills", placeholder: "Leadership, Communication, Mentoring" },
    { key: "languages", label: "Languages", placeholder: "English, Spanish, French" },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="space-y-1 text-center">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Review &amp; confirm your profile
        </h2>
        <p className="text-muted-foreground">
          We&apos;ve parsed your resume — please review and edit anything below.
          You can change this anytime later.
        </p>
      </div>

      {/* Personal Info */}
      <Card className="gap-4 py-5">
        <CardHeader className="gap-1">
          <CardTitle className="flex items-center gap-2 text-lg">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Mail className="size-4" />
            </span>
            Personal Information
          </CardTitle>
          <CardDescription>
            Your contact details appear at the top of every tailored resume.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="pi-name">Full Name</FieldLabel>
              <Input
                id="pi-name"
                value={draft.personalInfo.name}
                onChange={(e) => updatePersonal("name", e.target.value)}
                placeholder="Jane Doe"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="pi-title">Professional Title</FieldLabel>
              <Input
                id="pi-title"
                value={draft.personalInfo.title ?? ""}
                onChange={(e) => updatePersonal("title", e.target.value)}
                placeholder="Senior Frontend Engineer"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="pi-email">Email</FieldLabel>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="pi-email"
                  type="email"
                  className="pl-9"
                  value={draft.personalInfo.email}
                  onChange={(e) => updatePersonal("email", e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="pi-phone">Phone</FieldLabel>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="pi-phone"
                  className="pl-9"
                  value={draft.personalInfo.phone}
                  onChange={(e) => updatePersonal("phone", e.target.value)}
                  placeholder="+1 (555) 123-4567"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="pi-location">Location</FieldLabel>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="pi-location"
                  className="pl-9"
                  value={draft.personalInfo.location}
                  onChange={(e) => updatePersonal("location", e.target.value)}
                  placeholder="San Francisco, CA"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="pi-linkedin">LinkedIn</FieldLabel>
              <div className="relative">
                <Linkedin className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="pi-linkedin"
                  className="pl-9"
                  value={draft.personalInfo.linkedin}
                  onChange={(e) => updatePersonal("linkedin", e.target.value)}
                  placeholder="linkedin.com/in/janedoe"
                />
              </div>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel htmlFor="pi-portfolio">Portfolio / Website</FieldLabel>
              <div className="relative">
                <Globe className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="pi-portfolio"
                  className="pl-9"
                  value={draft.personalInfo.portfolio}
                  onChange={(e) => updatePersonal("portfolio", e.target.value)}
                  placeholder="janedoe.dev"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary */}
      <Card className="gap-4 py-5">
        <CardHeader className="gap-1">
          <CardTitle className="flex items-center gap-2 text-lg">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <FileText className="size-4" />
            </span>
            Professional Summary
          </CardTitle>
          <CardDescription>
            A 2–4 sentence pitch highlighting your experience and strengths.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            value={draft.summary}
            onChange={(e) =>
              setDraft((d) => (d ? { ...d, summary: e.target.value } : d))
            }
            rows={4}
            placeholder="Senior frontend engineer with 7+ years building data-heavy web apps. Passionate about design systems, performance, and developer experience."
          />
        </CardContent>
      </Card>

      {/* Skills */}
      <Card className="gap-4 py-5">
        <CardHeader className="gap-1">
          <CardTitle className="flex items-center gap-2 text-lg">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Sparkles className="size-4" />
            </span>
            Skills
          </CardTitle>
          <CardDescription>
            Enter skills as a comma-separated list. We&apos;ll use these to
            match against job descriptions.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {skillFields.map((sf) => (
            <div key={sf.key} className="space-y-1.5">
              <FieldLabel>{sf.label}</FieldLabel>
              <Input
                value={draft.skills[sf.key].join(", ")}
                onChange={(e) => updateSkill(sf.key, e.target.value)}
                placeholder={sf.placeholder}
              />
              {draft.skills[sf.key].length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {draft.skills[sf.key].slice(0, 6).map((s, i) => (
                    <Badge key={`${s}-${i}`} variant="secondary" className="font-normal">
                      {s}
                    </Badge>
                  ))}
                  {draft.skills[sf.key].length > 6 && (
                    <Badge variant="outline" className="font-normal">
                      +{draft.skills[sf.key].length - 6} more
                    </Badge>
                  )}
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Experience */}
      <Card className="gap-4 py-5">
        <CardHeader className="gap-1">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Briefcase className="size-4" />
              </span>
              Experience
            </CardTitle>
            <Button size="sm" variant="outline" onClick={addExperience}>
              <Plus className="size-4" />
              Add Experience
            </Button>
          </div>
          <CardDescription>
            One bullet point per line. Each entry is editable.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {draft.experiences.length === 0 && (
            <div className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
              No experiences yet. Click “Add Experience” to create one.
            </div>
          )}
          {draft.experiences.map((exp, idx) => (
            <div
              key={exp.id}
              className="space-y-3 rounded-lg border bg-card p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline" className="font-normal">
                  Experience {idx + 1}
                </Badge>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7 text-muted-foreground hover:text-destructive"
                  onClick={() => removeExperience(exp.id)}
                  aria-label="Remove experience"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <FieldLabel>Job Title</FieldLabel>
                  <Input
                    value={exp.title}
                    onChange={(e) =>
                      updateExperience(exp.id, { title: e.target.value })
                    }
                    placeholder="Senior Frontend Engineer"
                  />
                </div>
                <div className="space-y-1.5">
                  <FieldLabel>Company</FieldLabel>
                  <Input
                    value={exp.company}
                    onChange={(e) =>
                      updateExperience(exp.id, { company: e.target.value })
                    }
                    placeholder="Acme Inc."
                  />
                </div>
                <div className="space-y-1.5">
                  <FieldLabel>Location</FieldLabel>
                  <Input
                    value={exp.location}
                    onChange={(e) =>
                      updateExperience(exp.id, { location: e.target.value })
                    }
                    placeholder="Remote"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <FieldLabel>Start Date</FieldLabel>
                    <Input
                      value={exp.startDate}
                      onChange={(e) =>
                        updateExperience(exp.id, { startDate: e.target.value })
                      }
                      placeholder="Jan 2022"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <FieldLabel>End Date</FieldLabel>
                    <Input
                      value={exp.endDate}
                      onChange={(e) =>
                        updateExperience(exp.id, { endDate: e.target.value })
                      }
                      placeholder="Present"
                      disabled={exp.current}
                    />
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 rounded border-input accent-primary"
                  checked={exp.current}
                  onChange={(e) =>
                    updateExperience(exp.id, {
                      current: e.target.checked,
                      endDate: e.target.checked ? "" : exp.endDate,
                    })
                  }
                />
                I currently work here
              </label>
              <div className="space-y-1.5">
                <FieldLabel>Bullet Points (one per line)</FieldLabel>
                <Textarea
                  rows={4}
                  value={exp.bulletPoints.join("\n")}
                  onChange={(e) =>
                    updateExperience(exp.id, {
                      bulletPoints: e.target.value.split("\n"),
                    })
                  }
                  placeholder={
                    "Led migration to TypeScript across 3 teams\nReduced bundle size by 38% via code-splitting"
                  }
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Education */}
      <Card className="gap-4 py-5">
        <CardHeader className="gap-1">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                <GraduationCap className="size-4" />
              </span>
              Education
            </CardTitle>
            <Button size="sm" variant="outline" onClick={addEducation}>
              <Plus className="size-4" />
              Add Education
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {draft.education.length === 0 && (
            <div className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
              No education entries yet. Click “Add Education” to create one.
            </div>
          )}
          {draft.education.map((edu, idx) => (
            <div key={edu.id} className="space-y-3 rounded-lg border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline" className="font-normal">
                  Education {idx + 1}
                </Badge>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7 text-muted-foreground hover:text-destructive"
                  onClick={() => removeEducation(edu.id)}
                  aria-label="Remove education"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <FieldLabel>Degree</FieldLabel>
                  <Input
                    value={edu.degree}
                    onChange={(e) =>
                      updateEducation(edu.id, { degree: e.target.value })
                    }
                    placeholder="B.S. Computer Science"
                  />
                </div>
                <div className="space-y-1.5">
                  <FieldLabel>Institution</FieldLabel>
                  <Input
                    value={edu.institution}
                    onChange={(e) =>
                      updateEducation(edu.id, { institution: e.target.value })
                    }
                    placeholder="University of California, Berkeley"
                  />
                </div>
                <div className="space-y-1.5">
                  <FieldLabel>Location</FieldLabel>
                  <Input
                    value={edu.location}
                    onChange={(e) =>
                      updateEducation(edu.id, { location: e.target.value })
                    }
                    placeholder="Berkeley, CA"
                  />
                </div>
                <div className="space-y-1.5">
                  <FieldLabel>Graduation Date</FieldLabel>
                  <Input
                    value={edu.graduationDate}
                    onChange={(e) =>
                      updateEducation(edu.id, { graduationDate: e.target.value })
                    }
                    placeholder="May 2018"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <FieldLabel>GPA (optional)</FieldLabel>
                  <Input
                    value={edu.gpa}
                    onChange={(e) =>
                      updateEducation(edu.id, { gpa: e.target.value })
                    }
                    placeholder="3.8 / 4.0"
                  />
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Separator />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" onClick={onBack} disabled={saving}>
          <ArrowLeft className="size-4" />
          Back to Upload
        </Button>
        <Button onClick={onSave} disabled={saving} className="sm:min-w-48">
          {saving && <Loader2 className="size-4 animate-spin" />}
          {saving ? "Saving…" : "Save & Continue"}
          {!saving && <CheckCircle2 className="size-4" />}
        </Button>
      </div>
    </div>
  );
}

/* ---------- Loading fallback for step 3 ---------- */

function LoadingReview() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 py-20 text-center">
      <Loader2 className="size-8 animate-spin text-primary" />
      <div>
        <p className="text-lg font-semibold">Loading your profile…</p>
        <p className="text-sm text-muted-foreground">
          Fetching your parsed resume data.
        </p>
      </div>
    </div>
  );
}

/* ---------- Main view ---------- */

export function OnboardingView() {
  const { setView } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [maxReached, setMaxReached] = useState<1 | 2 | 3>(1);
  const [skipping, setSkipping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [name, setName] = useState("");

  const goToStep = useCallback(
    (s: number) => {
      if (s < 1 || s > 3) return;
      setStep(s as 1 | 2 | 3);
      setMaxReached((m) => Math.max(m, s) as 1 | 2 | 3);
    },
    []
  );

  // Whenever entering step 3, fetch the current profile (post-parse or empty).
  const loadProfileForReview = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const res = await api<{ profile: Profile | null }>("/api/resume");
      const profile = res.profile ?? emptyProfile();
      setDraft(profileToDraft(profile));
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Couldn't load your profile. Using an empty draft.";
      toast.error(msg);
      setDraft(profileToDraft(emptyProfile()));
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    if (step === 3 && !draft) {
      void loadProfileForReview();
    }
  }, [step, draft, loadProfileForReview]);

  const handleSkip = async () => {
    setSkipping(true);
    try {
      await api("/api/onboarding", {
        method: "POST",
        body: JSON.stringify({ complete: true }),
      });
      toast.success("Welcome aboard! You can complete your profile anytime.");
      setView("overview");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error(msg);
    } finally {
      setSkipping(false);
    }
  };

  const handleEnterManually = () => {
    setDraft(null); // force reload
    goToStep(3);
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await api("/api/resume", {
        method: "PUT",
        body: JSON.stringify({
          personalInfo: draft.personalInfo,
          summary: draft.summary,
          skills: draft.skills,
          experiences: draft.experiences.map(({ id, sortOrder, ...rest }) => ({
            ...rest,
            id: id.startsWith("exp_") ? undefined : id,
            sortOrder,
          })),
          education: draft.education.map(({ id, sortOrder, ...rest }) => ({
            ...rest,
            id: id.startsWith("edu_") ? undefined : id,
            sortOrder,
          })),
          projects: draft.projects.map(({ id, sortOrder, ...rest }) => ({
            ...rest,
            id: id.startsWith("id_") ? undefined : id,
            sortOrder,
          })),
          certifications: draft.certifications.map(({ id, sortOrder, ...rest }) => ({
            ...rest,
            id: id.startsWith("id_") ? undefined : id,
            sortOrder,
          })),
          awards: draft.awards.map(({ id, sortOrder, ...rest }) => ({
            ...rest,
            id: id.startsWith("id_") ? undefined : id,
            sortOrder,
          })),
        }),
      });
      await api("/api/onboarding", {
        method: "POST",
        body: JSON.stringify({ complete: true }),
      });
      toast.success("Profile saved! Welcome to your dashboard.");
      setView("overview");
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Couldn't save your profile. Please try again.";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Top bar */}
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <FileText className="size-4" />
            </div>
            <span className="text-sm font-semibold">Resumate</span>
            <Badge variant="outline" className="ml-1 hidden sm:inline">
              Setup
            </Badge>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            disabled={skipping}
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
          >
            {skipping ? "Skipping…" : "Skip setup"}
          </button>
        </div>
      </header>

      {/* Stepper */}
      <div className="border-b bg-card/30">
        <div className="mx-auto max-w-3xl px-4 py-4 sm:px-6">
          <Stepper
            current={step}
            maxReached={maxReached}
            onJump={(s) => setStep(s as 1 | 2 | 3)}
          />
        </div>
      </div>

      {/* Step body */}
      <main className="flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {step === 1 && (
          <WelcomeStep
            name={name}
            setName={setName}
            onNext={async () => {
              if (!name.trim()) {
                toast.error("Please enter your name to proceed.");
                return;
              }
              try {
                await api("/api/onboarding", {
                  method: "POST",
                  body: JSON.stringify({ name }),
                });
                window.dispatchEvent(new Event("profile:updated"));
                goToStep(2);
              } catch {
                toast.error("Failed to save name. Please try again.");
              }
            }}
            onSkip={async () => {
              if (!name.trim()) {
                toast.error("Please enter your name to proceed.");
                return;
              }
              try {
                await api("/api/onboarding", {
                  method: "POST",
                  body: JSON.stringify({ name, complete: true }),
                });
                window.dispatchEvent(new Event("profile:updated"));
                toast.success("Welcome aboard! You can complete your profile anytime.");
                setView("overview");
              } catch {
                toast.error("Something went wrong.");
              }
            }}
            skipping={skipping}
          />
        )}

        {step === 2 && (
          <UploadStep
            onNext={() => goToStep(3)}
            onEnterManually={handleEnterManually}
          />
        )}

        {step === 3 &&
          (loadingProfile || !draft ? (
            <LoadingReview />
          ) : (
            <ReviewStep
              draft={draft}
              setDraft={setDraft}
              onBack={() => goToStep(2)}
              onSave={handleSave}
              saving={saving}
            />
          ))}
      </main>

      <footer className="border-t bg-card/30">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-muted-foreground sm:px-6">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="size-3.5" />
            Your data is encrypted and never shared.
          </span>
          <span>Step {step} of 3</span>
        </div>
      </footer>
    </div>
  );
}
