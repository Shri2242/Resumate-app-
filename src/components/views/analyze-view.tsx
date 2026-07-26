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

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6">
      {/* Top bar */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" size="sm" onClick={onAnalyzeAnother} className="self-start">
          <ArrowLeft className="size-4" />
          Analyze Another Job
        </Button>
        <div className="flex flex-wrap gap-2">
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
        {/* Left: job summary */}
        <div className="lg:col-span-2">
          <JobSummaryCard job={job} />
        </div>

        {/* Right: ATS analysis */}
        <div className="lg:col-span-3 space-y-6">
          <MatchScoreCard
            overall={matchScore}
            color={color}
            fitSummary={analysis.fitSummary}
          />
          <CategoryBreakdownCard categories={analysis.categories} />
          <KeywordsCard
            matched={analysis.matchedKeywords}
            missing={analysis.missingKeywords}
          />
          {analysis.suggestions?.length > 0 && (
            <SuggestionsCard suggestions={analysis.suggestions} />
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
                        <p>Category weight in overall score</p>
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
/* Keywords card                                                       */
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
                <div className="mt-auto flex items-center gap-1.5 pt-1">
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
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
