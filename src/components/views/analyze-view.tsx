"use client";

import { useEffect, useState, useCallback } from "react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
} from "recharts";
import {
  Sparkles,
  Briefcase,
  Building2,
  MapPin,
  Link2,
  FileSearch,
  ArrowRight,
  ArrowLeft,
  ListChecks,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  Clock,
  Wand2,
  Mail,
  Loader2,
  TrendingUp,
  Award,
  Star,
  ArrowUpRight,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Target,
  XCircle,
  Info,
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { useApp } from "@/lib/store";
import { api, ApiError } from "@/lib/api-client";
import type {
  JobData,
  MatchAnalysis,
  MatchCategory,
  Suggestion,
  SuggestionEffort,
  TransferableSkill,
  ScoreBreakdownItem,
  RecruiterConfidence,
  ExpectedImprovement,
  MatchBreakdown,
  EvidenceSkill,
} from "@/types";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface AnalysisResult {
  id: string;
  job: JobData;
  analysis: MatchAnalysis;
  matchScore: number;
}

interface RecentJobItem {
  id: string;
  jobTitle: string;
  company: string;
  location: string;
  jobType: string;
  experienceLevel: string;
  matchScore: number;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function scoreColor(score: number): string {
  if (score >= 70) return "#16a34a"; // green
  if (score >= 40) return "#f59e0b"; // amber
  return "#dc2626"; // red
}

function scoreLabel(score: number): string {
  if (score >= 85) return "Excellent Fit";
  if (score >= 70) return "Strong Fit";
  if (score >= 55) return "Moderate Fit";
  if (score >= 40) return "Weak Fit";
  return "Poor Fit";
}

function effortMeta(effort: SuggestionEffort): {
  label: string;
  className: string;
  icon: typeof Lightbulb;
} {
  switch (effort) {
    case "quick-win":
      return {
        label: "Quick Win",
        className:
          "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30",
        icon: CheckCircle2,
      };
    case "moderate":
      return {
        label: "Moderate",
        className:
          "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400 border-amber-200 dark:border-amber-500/30",
        icon: Clock,
      };
    case "consider":
    default:
      return {
        label: "Consider",
        className:
          "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300 border-slate-200 dark:border-slate-500/30",
        icon: Lightbulb,
      };
  }
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

/* ------------------------------------------------------------------ */
/* Main view                                                           */
/* ------------------------------------------------------------------ */

export function AnalyzeView() {
  const { setView, setActiveJobId } = useApp();
  const [phase, setPhase] = useState<"input" | "loading" | "results">("input");
  const [loadingMsg, setLoadingMsg] = useState(
    "Extracting job requirements..."
  );

  // form state
  const [description, setDescription] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [location, setLocation] = useState("");
  const [url, setUrl] = useState("");

  // result + recents
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [recents, setRecents] = useState<RecentJobItem[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  const loadRecents = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const data = await api<{ items: RecentJobItem[] }>("/api/jobs");
      setRecents(data.items ?? []);
    } catch {
      // silent — recents are non-critical
    } finally {
      setLoadingRecent(false);
    }
  }, []);

  useEffect(() => {
    loadRecents();
  }, [loadRecents]);

  // Loading message cycling
  useEffect(() => {
    if (phase !== "loading") return;
    const messages = [
      "Extracting job requirements...",
      "Identifying required skills...",
      "Matching against your profile...",
      "Computing ATS match score...",
      "Generating improvement suggestions...",
    ];
    let i = 0;
    const interval = setInterval(() => {
      i = (i + 1) % messages.length;
      setLoadingMsg(messages[i]);
    }, 1600);
    return () => clearInterval(interval);
  }, [phase]);

  const handleAnalyze = async () => {
    if (description.trim().length < 20) {
      toast.error("Please paste a longer job description (at least 20 characters).");
      return;
    }
    // Clean all previous/stale analysis data before starting
    setResult(null);
    setPhase("loading");
    try {
      const res = await api<AnalysisResult>("/api/analysis/match", {
        method: "POST",
        body: JSON.stringify({
          description: description.trim(),
          jobTitle: jobTitle.trim() || undefined,
          company: company.trim() || undefined,
          location: location.trim() || undefined,
          url: url.trim() || undefined,
        }),
      });
      setResult(res);
      setPhase("results");
      // refresh recents in background
      loadRecents();
      toast.success("Analysis complete!");
    } catch (e) {
      const msg =
        e instanceof ApiError ? e.message : "Analysis failed. Please try again.";
      toast.error(msg);
      setPhase("input");
    }
  };

  const handleOpenRecent = async (id: string) => {
    setResult(null);
    setPhase("loading");
    setLoadingMsg("Loading saved analysis...");
    try {
      const data = await api<{
        id: string;
        jobData: JobData;
        matchAnalysis: MatchAnalysis;
        matchScore: number;
      }>(`/api/jobs/${id}`);
      setResult({
        id: data.id,
        job: data.jobData,
        analysis: data.matchAnalysis,
        matchScore: data.matchScore,
      });
      setPhase("results");
    } catch {
      toast.error("Could not load this analysis.");
      setPhase("input");
    }
  };

  const resetToInput = () => {
    setResult(null);
    setPhase("input");
    // Clear inputs to start a fresh job analysis from scratch
    setDescription("");
    setJobTitle("");
    setCompany("");
    setLocation("");
    setUrl("");
  };

  const goToTailor = () => {
    if (!result) return;
    setActiveJobId(result.id);
    setView("tailor");
  };

  const goToCoverLetter = () => {
    if (!result) return;
    setActiveJobId(result.id);
    setView("cover-letter");
  };

  /* ---------------- Phase: loading ---------------- */
  if (phase === "loading") {
    return <LoadingState message={loadingMsg} />;
  }

  /* ---------------- Phase: results ---------------- */
  if (phase === "results" && result) {
    return (
      <ResultsView
        result={result}
        onAnalyzeAnother={resetToInput}
        onTailor={goToTailor}
        onCoverLetter={goToCoverLetter}
      />
    );
  }

  /* ---------------- Phase: input ---------------- */
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6">
      {/* Header */}
      <header className="mb-8">
        <div className="flex items-center gap-2 text-sm font-medium text-primary mb-2">
          <Sparkles className="size-4" />
          <span>AI Job Analysis</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
          New Job Analysis
        </h1>
        <p className="mt-1 text-muted-foreground">
          Paste any job description to get an instant ATS match score.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Form card */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Job Posting</CardTitle>
              <CardDescription>
                Fill in what you know — the AI will infer the rest from the
                description.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="job-title" className="flex items-center gap-1.5">
                    <Briefcase className="size-3.5 text-muted-foreground" />
                    Job Title <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="job-title"
                    placeholder="e.g. Senior Frontend Engineer"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company" className="flex items-center gap-1.5">
                    <Building2 className="size-3.5 text-muted-foreground" />
                    Company <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="company"
                    placeholder="e.g. Acme Corp"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="location" className="flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-muted-foreground" />
                    Location <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="location"
                    placeholder="e.g. Remote, San Francisco"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="url" className="flex items-center gap-1.5">
                    <Link2 className="size-3.5 text-muted-foreground" />
                    Job URL <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="url"
                    placeholder="https://..."
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">
                  Job Description <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="description"
                  placeholder="Paste the full job description here..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="min-h-[300px] resize-y font-mono text-[13px] leading-relaxed"
                />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Lightbulb className="size-3.5" />
                    Tip: Paste the full job posting for the most accurate
                    analysis.
                  </span>
                  <span>{description.trim().length} chars</span>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setDescription("");
                    setJobTitle("");
                    setCompany("");
                    setLocation("");
                    setUrl("");
                  }}
                >
                  Clear
                </Button>
                <Button
                  onClick={handleAnalyze}
                  disabled={description.trim().length < 20}
                  size="lg"
                >
                  <Wand2 className="size-4" />
                  Analyze Job
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent analyses */}
        <div className="lg:col-span-1">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4 text-muted-foreground" />
                Recent Analyses
              </CardTitle>
              <CardDescription>
                Click any item to reopen its results.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingRecent && recents.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin mr-2" /> Loading...
                </div>
              ) : recents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <FileSearch className="size-10 text-muted-foreground/50 mb-3" />
                  <p className="text-sm text-muted-foreground">
                    No analyses yet.
                    <br />
                    Your analyzed jobs will appear here.
                  </p>
                </div>
              ) : (
                <ScrollArea className="h-[420px] pr-2">
                  <ul className="space-y-2">
                    {recents.map((r) => (
                      <li key={r.id}>
                        <button
                          onClick={() => handleOpenRecent(r.id)}
                          className="group w-full text-left rounded-lg border p-3 transition-colors hover:bg-accent hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-sm">
                                {r.jobTitle || "Untitled Role"}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {r.company || "Unknown company"}
                                {r.location ? ` · ${r.location}` : ""}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {formatDate(r.createdAt)}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span
                                className="inline-flex items-center justify-center rounded-md px-1.5 py-0.5 text-xs font-bold text-white"
                                style={{ backgroundColor: scoreColor(r.matchScore) }}
                              >
                                {r.matchScore}
                              </span>
                              <ArrowRight className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                            </div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Loading state                                                       */
/* ------------------------------------------------------------------ */

function LoadingState({ message }: { message: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 md:px-6">
      <Card className="overflow-hidden">
        <CardContent className="py-16">
          <div className="flex flex-col items-center justify-center text-center">
            <div className="relative mb-6">
              <div className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
              <div className="relative flex size-16 items-center justify-center rounded-full bg-primary/10">
                <Loader2 className="size-8 animate-spin text-primary" />
              </div>
            </div>
            <h2 className="text-xl font-semibold">Analyzing your job posting</h2>
            <p className="mt-1 text-sm text-muted-foreground">{message}</p>
            <div className="mt-6 w-full max-w-sm">
              <Progress value={66} className="h-1.5" />
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              This usually takes 10–20 seconds.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Results view                                                        */
/* ------------------------------------------------------------------ */

function ResultsView({
  result,
  onAnalyzeAnother,
  onTailor,
  onCoverLetter,
}: {
  result: AnalysisResult;
  onAnalyzeAnother: () => void;
  onTailor: () => void;
  onCoverLetter: () => void;
}) {
  const { job, analysis, matchScore } = result;
  const color = scoreColor(matchScore);
  const isV2 = ["v2", "v3", "v4", "v5"].includes(analysis.analysisVersion ?? "");
  const isV3 = ["v3", "v4", "v5"].includes(analysis.analysisVersion ?? "");
  const isV4 = ["v4", "v5"].includes(analysis.analysisVersion ?? "");
  const isV5 = analysis.analysisVersion === "v5";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6">
      {/* Top bar */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" size="sm" onClick={onAnalyzeAnother} className="self-start">
          <ArrowLeft className="size-4" />
          Analyze Another Job
        </Button>
        <div className="flex flex-wrap gap-2 items-center">
          {isV4 && (
            <Badge variant="outline" className="gap-1.5 text-[10px] font-semibold bg-primary/5 border-primary/30 text-primary">
              <Sparkles className="size-2.5" />
              v4 Engine · Evidence-Based
            </Badge>
          )}
          <Button variant="outline" onClick={onCoverLetter}>
            <Mail className="size-4" />
            Generate Cover Letter
          </Button>
          <Button onClick={onTailor}>
            <Wand2 className="size-4" />
            Tailor Resume
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: job summary (sticky) */}
        <div className="lg:col-span-2">
          <JobSummaryCard job={job} />
        </div>

        {/* Right: rich ATS analysis */}
        <div className="lg:col-span-3 space-y-5">
          {/* 1. Score hero */}
          <MatchScoreCard
            overall={matchScore}
            color={color}
            fitSummary={analysis.fitSummary}
          />

          {/* 1a. AI Hiring Copilot additions (v5 only) */}
          {isV5 && analysis.fitScores && (
            <FitScoresCard fitScores={analysis.fitScores} />
          )}

          {isV5 && analysis.recruiterSummary && (
            <RecruiterSummaryCard summary={analysis.recruiterSummary} />
          )}

          {isV5 && analysis.hiringRisks && analysis.hiringRisks.length > 0 && (
            <HiringRisksCard risks={analysis.hiringRisks} />
          )}

          {isV5 && analysis.predictedQuestions && analysis.predictedQuestions.length > 0 && (
            <PredictedQuestionsCard questions={analysis.predictedQuestions} />
          )}

          {/* 1b. Recruiter Confidence (v3 only) */}
          {isV3 && analysis.recruiterConfidence && (
            <RecruiterConfidenceCard confidence={analysis.recruiterConfidence} />
          )}

          {/* 2. Why You're a Strong Match (v2/v3 only) */}
          {isV2 && analysis.whyStrongMatch && analysis.whyStrongMatch.length > 0 && (
            <WhyStrongMatchCard bullets={analysis.whyStrongMatch} />
          )}

          {/* 2b. Expected Improvement (v3 only) */}
          {isV3 && analysis.expectedImprovement && (
            <ExpectedImprovementCard
              improvement={analysis.expectedImprovement}
              onTailor={onTailor}
            />
          )}

          {/* 2c. Detailed Match Breakdown Grid (v3 only) */}
          {isV3 && analysis.matchBreakdown && (
            <MatchBreakdownCard breakdown={analysis.matchBreakdown} />
          )}

          {/* 2d. Explicit vs Inferred Skills Table (v3 only) */}
          {isV3 && analysis.evidenceSkills && analysis.evidenceSkills.length > 0 && (
            <EvidenceSkillsCard evidence={analysis.evidenceSkills} />
          )}

          {/* 3. ATS Score Breakdown (v2/v3 only) */}
          {isV2 && analysis.scoreBreakdown && analysis.scoreBreakdown.length > 0 && (
            <ScoreBreakdownCard breakdown={analysis.scoreBreakdown} />
          )}

          {/* 4 + 5. Missing Critical vs Preferred (v2/v3) — fallback to old KeywordsCard */}
          {isV2 ? (
            <>
              <CriticalMissingCard
                critical={analysis.missingCritical ?? analysis.missingKeywords}
                matched={analysis.matchedKeywords}
              />
              {(analysis.missingPreferred ?? []).length > 0 && (
                <PreferredMissingCard preferred={analysis.missingPreferred!} />
              )}
              {isV3 && (analysis.missingOptional ?? []).length > 0 && (
                <OptionalMissingCard optional={analysis.missingOptional!} />
              )}
            </>
          ) : (
            <KeywordsCard
              matched={analysis.matchedKeywords}
              missing={analysis.missingKeywords}
            />
          )}

          {/* 6. Transferable Skills (v2/v3 only) */}
          {isV2 && analysis.transferableSkills && analysis.transferableSkills.length > 0 && (
            <TransferableSkillsCard skills={analysis.transferableSkills} />
          )}

          {/* 7. Resume Strengths (v2/v3 only) */}
          {isV2 && analysis.resumeStrengths && analysis.resumeStrengths.length > 0 && (
            <ResumeStrengthsCard strengths={analysis.resumeStrengths} />
          )}

          {/* 8. Category Breakdown */}
          <CategoryBreakdownCard categories={analysis.categories} />

          {/* 9. Improvement Opportunities / Suggestions */}
          {isV2 && analysis.improvementOpportunities && analysis.improvementOpportunities.length > 0 && (
            <ImprovementOpportunitiesCard opportunities={analysis.improvementOpportunities} />
          )}
          {analysis.suggestions?.length > 0 && (
            <SuggestionsCard suggestions={analysis.suggestions} />
          )}

          {/* 10. Expected Score After Tailoring (v2 only, fallback if expectedImprovement not present) */}
          {!isV3 && isV2 && analysis.expectedScoreAfterTailoring != null && (
            <ExpectedScoreCard
              current={matchScore}
              expected={analysis.expectedScoreAfterTailoring}
              onTailor={onTailor}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Job summary card                                                    */
/* ------------------------------------------------------------------ */

function JobSummaryCard({ job }: { job: JobData }) {
  const allSkills = [
    ...(job.skills?.technical ?? []),
    ...(job.skills?.tools ?? []),
    ...(job.skills?.domain ?? []),
    ...(job.skills?.soft ?? []),
  ];

  return (
    <Card className="lg:sticky lg:top-6">
      <CardHeader>
        <div className="flex items-center gap-2 text-xs font-medium text-primary">
          <Briefcase className="size-3.5" />
          EXTRACTED JOB
        </div>
        <CardTitle className="text-xl leading-tight">
          {job.jobTitle || "Untitled Role"}
        </CardTitle>
        <CardDescription className="space-y-0.5">
          {job.company && (
            <div className="flex items-center gap-1.5">
              <Building2 className="size-3.5" /> {job.company}
            </div>
          )}
          {(job.location || job.jobType || job.experienceLevel) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              {job.location && (
                <span className="flex items-center gap-1.5">
                  <MapPin className="size-3.5" /> {job.location}
                </span>
              )}
              {job.jobType && <span>{job.jobType}</span>}
              {job.experienceLevel && <span>{job.experienceLevel}</span>}
            </div>
          )}
          {job.salaryRange && (
            <div className="mt-1">
              <Badge variant="secondary" className="font-normal">
                {job.salaryRange}
              </Badge>
            </div>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {job.requirements?.length > 0 && (
          <Section title="Requirements">
            <ul className="space-y-1.5 text-sm">
              {job.requirements.slice(0, 8).map((r, i) => (
                <li key={i} className="flex gap-2 text-muted-foreground">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
                  <span>{r}</span>
                </li>
              ))}
              {job.requirements.length > 8 && (
                <li className="text-xs text-muted-foreground/70 pl-3">
                  +{job.requirements.length - 8} more
                </li>
              )}
            </ul>
          </Section>
        )}

        {job.responsibilities?.length > 0 && (
          <Section title="Responsibilities">
            <ul className="space-y-1.5 text-sm">
              {job.responsibilities.slice(0, 6).map((r, i) => (
                <li key={i} className="flex gap-2 text-muted-foreground">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {allSkills.length > 0 && (
          <Section title="Required Skills">
            <div className="flex flex-wrap gap-1.5">
              {allSkills.slice(0, 24).map((s, i) => (
                <Badge
                  key={i}
                  variant="outline"
                  className="font-normal bg-secondary/60"
                >
                  {s}
                </Badge>
              ))}
            </div>
          </Section>
        )}

        {job.preferred?.length > 0 && (
          <Section title="Nice to Have">
            <ul className="space-y-1 text-sm text-muted-foreground">
              {job.preferred.slice(0, 5).map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </CardContent>
    </Card>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h4>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Match score card with donut                                         */
/* ------------------------------------------------------------------ */

function MatchScoreCard({
  overall,
  color,
  fitSummary,
}: {
  overall: number;
  color: string;
  fitSummary: string;
}) {
  const data = [
    { name: "score", value: overall },
    { name: "remaining", value: 100 - overall },
  ];
  const remaining = overall >= 70 ? "#e2e8f0" : overall >= 40 ? "#fde68a" : "#fecaca";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ListChecks className="size-4 text-muted-foreground" />
          ATS Match Score
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          {/* Donut */}
          <div className="relative h-44 w-44 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  innerRadius={62}
                  outerRadius={84}
                  startAngle={90}
                  endAngle={-270}
                  stroke="none"
                  paddingAngle={0}
                >
                  <Cell fill={color} />
                  <Cell fill={remaining} />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="text-4xl font-bold tabular-nums"
                style={{ color }}
              >
                {Math.round(overall)}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                out of 100
              </span>
            </div>
          </div>

          {/* Label + summary */}
          <div className="flex-1 text-center sm:text-left">
            <div
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold"
              style={{
                backgroundColor: `${color}1a`,
                color,
              }}
            >
              {scoreLabel(overall)}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {fitSummary}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v5: AI Hiring Copilot Additions                                     */
/* ------------------------------------------------------------------ */

function FitScoresCard({ fitScores }: { fitScores: NonNullable<MatchAnalysis["fitScores"]> }) {
  const scores = [
    { label: "ATS Match", value: fitScores.atsMatch, desc: "Keyword and semantic skill coverage" },
    { label: "Recruiter Fit", value: fitScores.recruiterFit, desc: "Title matching and seniority level alignment" },
    { label: "Technical Fit", value: fitScores.technicalFit, desc: "Engineering depth and stack compatibility" },
    { label: "Product Fit", value: fitScores.productFit, desc: "Metrics orientation and delivery focus" },
    { label: "Domain Fit", value: fitScores.domainFit, desc: "Industry context suitability (e.g. SaaS, FinTech)" },
    { label: "Experience Fit", value: fitScores.experienceFit, desc: "Scope of work, tenure, and responsibility levels" },
    { label: "Culture Fit", value: fitScores.cultureFit, desc: "Working style and startup maturity alignment" },
    { label: "Hiring Confidence", value: fitScores.hiringConfidence, desc: "Evaluation certainty based on resume evidence" }
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Target className="size-4 text-muted-foreground" />
          Hiring Fit Scores Matrix
        </CardTitle>
        <CardDescription>
          Multi-dimensional semantic fit evaluated across candidate background competencies.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {scores.map((score, i) => (
            <div key={i} className="space-y-1.5 border rounded-lg p-3 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">{score.label}</span>
                <span className="text-xs font-bold" style={{ color: scoreColor(score.value) }}>
                  {score.value}%
                </span>
              </div>
              <Progress value={score.value} className="h-1.5" style={{ "--progress-fill": scoreColor(score.value) } as any} />
              <p className="text-[10px] text-muted-foreground leading-relaxed pt-0.5">
                {score.desc}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function RecruiterSummaryCard({ summary }: { summary: string }) {
  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-primary">
          <Sparkles className="size-4" />
          AI Recruiter Pitch Summary
        </CardTitle>
        <CardDescription className="text-primary/70">
          Executive shortlisting evaluation and highlights.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-relaxed text-foreground whitespace-pre-line">
          {summary}
        </p>
      </CardContent>
    </Card>
  );
}

function HiringRisksCard({ risks }: { risks: string[] }) {
  if (risks.length === 0) return null;
  return (
    <Card className="border-rose-200 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-rose-700 dark:text-rose-400">
          <ShieldAlert className="size-4" />
          Hiring Concern & Risk Analysis
        </CardTitle>
        <CardDescription className="text-rose-700/70 dark:text-rose-400/70">
          Potential interview red flags, seniority alignment concerns, or gaps to address.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2.5">
          {risks.map((risk, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed">
              <AlertTriangle className="size-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <span className="text-foreground">{risk}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function PredictedQuestionsCard({ questions }: { questions: string[] }) {
  if (questions.length === 0) return null;
  return (
    <Card className="border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-400">
          <Lightbulb className="size-4" />
          Predicted Interview Questions
        </CardTitle>
        <CardDescription className="text-amber-700/70 dark:text-amber-400/70">
          Likely behavior/technical prompts tailored to your experience gaps.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {questions.map((q, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed bg-white dark:bg-slate-900 border rounded-lg p-3 shadow-sm">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-500/20 text-xs font-bold text-amber-800 dark:text-amber-300">
                {i + 1}
              </span>
              <span className="text-foreground font-medium">{q}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v2: Why You're a Strong Match                                       */
/* ------------------------------------------------------------------ */

function WhyStrongMatchCard({ bullets }: { bullets: string[] }) {
  return (
    <Card className="border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="size-4" />
          Why You&apos;re a Strong Match
        </CardTitle>
        <CardDescription>
          Evidence-based reasons from your actual resume.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2.5">
          {bullets.map((b, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed">
              <CheckCircle2 className="size-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="text-foreground">{b}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v2: ATS Score Breakdown table                                       */
/* ------------------------------------------------------------------ */

function ScoreBreakdownCard({ breakdown }: { breakdown: ScoreBreakdownItem[] }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Target className="size-4 text-muted-foreground" />
          Score Breakdown
        </CardTitle>
        <CardDescription>
          How each dimension contributed to your ATS match score.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {breakdown.map((item) => {
          const pct = Math.round(item.rawScore);
          const barColor =
            pct >= 70
              ? "bg-emerald-500"
              : pct >= 40
              ? "bg-amber-400"
              : "bg-red-400";
          const textColor =
            pct >= 70
              ? "text-emerald-700 dark:text-emerald-400"
              : pct >= 40
              ? "text-amber-700 dark:text-amber-400"
              : "text-red-700 dark:text-red-400";
          const bgColor =
            pct >= 70
              ? "bg-emerald-50 dark:bg-emerald-500/10"
              : pct >= 40
              ? "bg-amber-50 dark:bg-amber-500/10"
              : "bg-red-50 dark:bg-red-500/10";

          return (
            <TooltipProvider key={item.dimension}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="group cursor-help space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium">{item.dimension}</span>
                        <Info className="size-3 text-muted-foreground/50 group-hover:text-muted-foreground transition-colors" />
                        <span className="text-[11px] text-muted-foreground">
                          {Math.round(item.weight * 100)}% weight
                        </span>
                      </div>
                      <span className={`rounded px-1.5 py-0.5 text-xs font-bold tabular-nums ${textColor} ${bgColor}`}>
                        {pct}/100
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[280px]">
                  <p className="text-xs">{item.rationale}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        })}

        {/* Weighted total */}
        <div className="pt-2 border-t">
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>Weighted Total</span>
            <span className="tabular-nums">
              {breakdown.reduce((s, i) => s + (i.weightedScore ?? 0), 0).toFixed(1)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v2: Missing Critical Skills                                         */
/* ------------------------------------------------------------------ */

function CriticalMissingCard({
  critical,
  matched,
}: {
  critical: string[];
  matched: string[];
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Keyword Match</CardTitle>
        <CardDescription>
          {matched.length} matched · {critical.length} required skills missing.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5" />
            Matched ({matched.length})
          </div>
          {matched.length === 0 ? (
            <p className="text-sm text-muted-foreground">No matched keywords.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {matched.map((k, i) => (
                <Badge
                  key={i}
                  variant="outline"
                  className="border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/30 font-normal"
                >
                  {k}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <Separator />
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
            <ShieldAlert className="size-3.5" />
            Missing Required Skills ({critical.length})
          </div>
          <p className="mb-2 text-xs text-muted-foreground">
            These are <strong>required</strong> qualifications — gaps here directly reduce your ATS score. If you have related experience, name it explicitly.
          </p>
          {critical.length === 0 ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">
              ✓ No critical skill gaps detected.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {critical.map((k, i) => (
                <Badge
                  key={i}
                  variant="outline"
                  className="border-red-300 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/30 font-normal"
                >
                  <XCircle className="size-2.5 mr-1" />
                  {k}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v2: Missing Preferred Skills (never penalized)                      */
/* ------------------------------------------------------------------ */

function PreferredMissingCard({ preferred }: { preferred: string[] }) {
  return (
    <Card className="border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-400">
          <Star className="size-4" />
          Missing Preferred Skills
        </CardTitle>
        <CardDescription>
          These are <strong>optional</strong> — your score was <strong>not penalized</strong> for missing them. Adding them is a bonus.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {preferred.map((k, i) => (
            <Badge
              key={i}
              variant="outline"
              className="border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30 font-normal"
            >
              {k}
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v2: Transferable Skills                                             */
/* ------------------------------------------------------------------ */

function confidenceColor(confidence: "high" | "medium" | "low") {
  switch (confidence) {
    case "high":
      return "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30";
    case "medium":
      return "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400 border-blue-200 dark:border-blue-500/30";
    case "low":
      return "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300 border-slate-200 dark:border-slate-500/30";
  }
}

function TransferableSkillsCard({ skills }: { skills: TransferableSkill[] }) {
  return (
    <Card className="border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-blue-700 dark:text-blue-400">
          <Shuffle className="size-4" />
          Transferable Experience Detected
        </CardTitle>
        <CardDescription>
          Your background maps to job requirements even without exact keyword matches.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {skills.map((s, i) => (
          <div key={i} className="rounded-lg border bg-background p-3 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-muted-foreground">{s.from}</span>
              <ArrowRight className="size-3.5 shrink-0 text-blue-500" />
              <span className="text-sm font-semibold text-foreground">{s.to}</span>
              <Badge variant="outline" className={`text-[10px] font-medium ${confidenceColor(s.confidence)}`}>
                {s.confidence} confidence
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{s.explanation}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v2: Resume Strengths                                                */
/* ------------------------------------------------------------------ */

function ResumeStrengthsCard({ strengths }: { strengths: string[] }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Award className="size-4 text-primary" />
          Resume Strengths
        </CardTitle>
        <CardDescription>
          Specific highlights from your profile that stand out to this employer.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {strengths.map((s, i) => (
            <li key={i} className="flex gap-2.5 text-sm">
              <Star className="size-3.5 mt-0.5 shrink-0 text-amber-500 fill-amber-500" />
              <span>{s}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v2: Improvement Opportunities                                       */
/* ------------------------------------------------------------------ */

function ImprovementOpportunitiesCard({ opportunities }: { opportunities: string[] }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <TrendingUp className="size-4 text-primary" />
          Improvement Opportunities
        </CardTitle>
        <CardDescription>
          Ranked actions that will boost your match score the most.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2">
          {opportunities.map((o, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="shrink-0 inline-flex size-5 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
                {i + 1}
              </span>
              <span className="text-muted-foreground">{o}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v2: Expected Score After Tailoring                                  */
/* ------------------------------------------------------------------ */

function ExpectedScoreCard({
  current,
  expected,
  onTailor,
}: {
  current: number;
  expected: number;
  onTailor: () => void;
}) {
  const gain = expected - current;
  const currentColor = scoreColor(current);
  const expectedColor = scoreColor(expected);

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ArrowUpRight className="size-4 text-primary" />
          Expected Score After Tailoring
        </CardTitle>
        <CardDescription>
          Realistic estimate if you apply the top improvement suggestions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4 mb-4">
          <div className="text-center">
            <div className="text-2xl font-bold tabular-nums" style={{ color: currentColor }}>{current}</div>
            <div className="text-xs text-muted-foreground mt-0.5">Current</div>
          </div>
          <div className="flex-1 relative">
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${current}%`, backgroundColor: currentColor }}
              />
            </div>
            <div
              className="absolute top-0 h-2 rounded-full opacity-30"
              style={{ left: `${current}%`, right: `${100 - expected}%`, backgroundColor: expectedColor }}
            />
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold tabular-nums" style={{ color: expectedColor }}>{expected}</div>
            <div className="text-xs text-muted-foreground mt-0.5">Expected</div>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            Applying suggestions could add 
            <span className="font-semibold text-foreground">+{gain} points</span> to your score.
          </span>
          <Button size="sm" onClick={onTailor}>
            <Wand2 className="size-3.5" />
            Tailor Now
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Category breakdown                                                  */
/* ------------------------------------------------------------------ */

function CategoryBreakdownCard({ categories }: { categories: MatchCategory[] }) {
  const list = categories?.length ? categories : [];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Category Breakdown</CardTitle>
        <CardDescription>
          How your profile scored across weighted categories.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {list.map((cat) => {
          const color = scoreColor(cat.score);
          const weightPct = Math.round((cat.weight ?? 0) * 100);
          return (
            <div key={cat.name} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{cat.label || cat.name}</span>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          {weightPct}%
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{cat.rationale ?? "Category weight in overall score"}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <span
                  className="font-bold tabular-nums"
                  style={{ color }}
                >
                  {Math.round(cat.score)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(2, Math.min(100, cat.score))}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Keywords card (v1 fallback only)                                    */
/* ------------------------------------------------------------------ */

function KeywordsCard({
  matched,
  missing,
}: {
  matched: string[];
  missing: string[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Keyword Match</CardTitle>
        <CardDescription>
          {matched.length} matched · {missing.length} missing from your resume.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5" />
            Matched ({matched.length})
          </div>
          {matched.length === 0 ? (
            <p className="text-sm text-muted-foreground">No matched keywords.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {matched.map((k, i) => (
                <Badge
                  key={i}
                  variant="outline"
                  className="border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/30 font-normal"
                >
                  {k}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <Separator />
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
            <AlertTriangle className="size-3.5" />
            Missing ({missing.length})
          </div>
          {missing.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Great — no missing keywords detected!
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {missing.map((k, i) => (
                <Badge
                  key={i}
                  variant="outline"
                  className="border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30 font-normal"
                >
                  {k}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Suggestions card                                                    */
/* ------------------------------------------------------------------ */

function SuggestionsCard({ suggestions }: { suggestions: Suggestion[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Lightbulb className="size-4 text-amber-500" />
          Improvement Suggestions
        </CardTitle>
        <CardDescription>
          Targeted actions to boost your match score.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2">
          {suggestions.map((s) => {
            const meta = effortMeta(s.effort);
            const Icon = meta.icon;
            return (
              <div
                key={s.id}
                className="flex flex-col gap-2 rounded-lg border p-3 transition-colors hover:border-primary/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-semibold leading-snug">
                    {s.title}
                  </h4>
                  <Badge
                    variant="outline"
                    className={`shrink-0 gap-1 font-normal ${meta.className}`}
                  >
                    <Icon className="size-3" />
                    {meta.label}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {s.why}
                </p>
                <div className="mt-auto flex items-center gap-1.5 pt-1 flex-wrap">
                  <Badge variant="secondary" className="font-normal text-[11px]">
                    {s.category}
                  </Badge>
                  {s.keyword && (
                    <span className="text-[11px] text-muted-foreground">
                      keyword:{" "}
                      <code className="rounded bg-muted px-1 py-0.5 text-[10px]">
                        {s.keyword}
                      </code>
                    </span>
                  )}
                  {(s as any).estimatedGain && (
                    <span className="ml-auto text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {(s as any).estimatedGain}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v3: Recruiter Confidence Card                                       */
/* ------------------------------------------------------------------ */

function RecruiterConfidenceCard({
  confidence,
}: {
  confidence: RecruiterConfidence;
}) {
  const starsString = "★".repeat(Math.floor(confidence.stars)) + (confidence.stars % 1 >= 0.4 ? "½" : "") + "☆".repeat(Math.max(0, 5 - Math.ceil(confidence.stars)));
  
  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-primary">
          <Star className="size-4 fill-primary" />
          Recruiter Confidence
        </CardTitle>
        <CardDescription>
          Evaluation from senior corporate hiring managers.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl font-extrabold text-primary">{confidence.score}%</span>
            <div className="flex flex-col">
              <span className="text-amber-500 font-bold text-lg leading-tight tracking-wider">{starsString}</span>
              <span className="text-xs text-muted-foreground">Verdict Rating</span>
            </div>
          </div>
          <div className="flex-1 text-sm text-muted-foreground border-t sm:border-t-0 sm:border-l pt-3 sm:pt-0 sm:pl-4">
            {confidence.reason}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v3: Expected Improvement Card                                       */
/* ------------------------------------------------------------------ */

function ExpectedImprovementCard({
  improvement,
  onTailor,
}: {
  improvement: ExpectedImprovement;
  onTailor: () => void;
}) {
  const currentVal = Math.round(improvement.currentScore);
  const expectedVal = Math.round(improvement.expectedScore);
  const gainVal = Math.round(improvement.gain);
  const currentColor = scoreColor(currentVal);
  const expectedColor = scoreColor(expectedVal);

  return (
    <Card className="border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-emerald-800 dark:text-emerald-400">
          <TrendingUp className="size-4" />
          Expected Resume Improvement
        </CardTitle>
        <CardDescription>
          Aligning existing details and domain phrasing can yield high ATS returns.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4 mb-3">
          <div>
            <div className="text-xl font-bold tabular-nums" style={{ color: currentColor }}>{currentVal}%</div>
            <div className="text-[10px] text-muted-foreground uppercase font-semibold">Current</div>
          </div>
          <div className="flex-1 relative h-2 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${currentVal}%`, backgroundColor: currentColor }}
            />
            <div
              className="absolute top-0 h-full opacity-35"
              style={{ left: `${currentVal}%`, width: `${gainVal}%`, backgroundColor: expectedColor }}
            />
          </div>
          <div>
            <div className="text-xl font-bold tabular-nums" style={{ color: expectedColor }}>{expectedVal}%</div>
            <div className="text-[10px] text-muted-foreground uppercase font-semibold">Expected</div>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-muted-foreground leading-relaxed sm:max-w-[70%]">
            <strong className="text-emerald-700 dark:text-emerald-400">+{gainVal}% potential improvement</strong>: {improvement.explanation}
          </p>
          <Button size="sm" onClick={onTailor} className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white shrink-0">
            <Wand2 className="size-3.5 mr-1" />
            Optimize Now
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v3: Detailed Match Breakdown Card                                   */
/* ------------------------------------------------------------------ */

function MatchBreakdownCard({ breakdown }: { breakdown: MatchBreakdown }) {
  const items = [
    { label: "Overall Fit", score: breakdown.overall },
    { label: "Technical Skills", score: breakdown.skills },
    { label: "Experience Alignment", score: breakdown.experience },
    { label: "Projects Scale", score: breakdown.projects },
    { label: "Academic Profile", score: breakdown.education },
    { label: "Domain Expertise", score: breakdown.domain },
    { label: "Ownership & Leadership", score: breakdown.leadership },
    { label: "Stakeholder Communication", score: breakdown.communication },
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Target className="size-4 text-muted-foreground" />
          Detailed Match Breakdown
        </CardTitle>
        <CardDescription>
          Granular scoring analysis across 8 core recruitment dimensions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3.5 sm:grid-cols-2">
          {items.map((item, idx) => {
            const color = scoreColor(item.score);
            return (
              <div key={idx} className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-muted-foreground">{item.label}</span>
                  <span style={{ color }} className="font-bold">{item.score}%</span>
                </div>
                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${item.score}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v3: Explicit vs Inferred Skills Evidence                           */
/* ------------------------------------------------------------------ */

function EvidenceSkillsCard({ evidence }: { evidence: EvidenceSkill[] }) {
  // Sort: explicit first, then inferred, then partial
  const sortOrder = { explicit: 0, inferred: 1, partial: 2 };
  const sorted = [...evidence].sort((a, b) => (sortOrder[a.type as keyof typeof sortOrder] ?? 3) - (sortOrder[b.type as keyof typeof sortOrder] ?? 3));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Award className="size-4 text-primary" />
          Recruiter Skills Verification
        </CardTitle>
        <CardDescription>
          Evidence-based match audit. Every skill is traced to your resume.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {/* Legend */}
        <div className="flex flex-wrap gap-2 px-4 py-2.5 border-b bg-muted/20">
          <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide self-center mr-1">Legend:</span>
          <Badge variant="outline" className="text-[10px] font-medium border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400">Explicit — listed directly</Badge>
          <Badge variant="outline" className="text-[10px] font-medium border-blue-300 bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-400">Inferred — demonstrated in bullets</Badge>
          <Badge variant="outline" className="text-[10px] font-medium border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">Partial — adjacent/related skill</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b bg-muted/30 text-muted-foreground">
                <th className="p-3 font-semibold">Skill / Competency</th>
                <th className="p-3 font-semibold w-24">Verification</th>
                <th className="p-3 font-semibold">Evidence Details & Locations</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {sorted.map((item, idx) => {
                const badgeClass =
                  item.type === "explicit"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400"
                    : item.type === "inferred"
                    ? "border-blue-300 bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-400"
                    : "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400";
                
                return (
                  <tr key={idx} className="hover:bg-muted/10">
                    <td className="p-3 font-semibold text-foreground text-sm">{item.name}</td>
                    <td className="p-3">
                      <Badge variant="outline" className={`font-semibold capitalize text-[10px] ${badgeClass}`}>
                        {item.type}
                      </Badge>
                    </td>
                    <td className="p-3 space-y-1">
                      <div className="text-muted-foreground leading-relaxed font-medium">{item.evidence}</div>
                      {item.foundIn && item.foundIn.length > 0 && (
                        <div className="flex flex-wrap gap-1 items-center">
                          <span className="text-[9px] text-muted-foreground/80 uppercase tracking-wider font-semibold mr-1">Trace:</span>
                          {item.foundIn.map((loc, lidx) => (
                            <Badge key={lidx} variant="secondary" className="text-[9px] font-normal py-0 px-1.5 bg-muted">
                              {loc}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* v3: Missing Optional Skills Card (no penalty)                      */
/* ------------------------------------------------------------------ */

function OptionalMissingCard({ optional }: { optional: string[] }) {
  return (
    <Card className="border-slate-200 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-800/10">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-slate-700 dark:text-slate-300">
          <Star className="size-4" />
          Nice-to-Have Skills
        </CardTitle>
        <CardDescription>
          Supplementary optional credentials. Missing them has <strong>no score penalty</strong>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {optional.map((k, i) => (
            <Badge
              key={i}
              variant="outline"
              className="border-slate-300 bg-slate-50 text-slate-700 dark:bg-slate-700/30 dark:text-slate-300 font-normal"
            >
              {k}
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

