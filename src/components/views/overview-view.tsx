"use client";

import { useEffect, useState } from "react";
import {
  FileText,
  Target,
  TrendingUp,
  Download,
  Briefcase,
  Sparkles,
  ArrowRight,
  Clock,
  Award,
  Plus,
} from "lucide-react";
import { StrengthWidget } from "@/components/strength-widget";
import { DeadlinesWidget } from "@/components/deadlines-widget";
import { StatsWidget } from "@/components/stats-widget";
import { CompletionChecklist } from "@/components/completion-checklist";
import { RecommendationsWidget } from "@/components/recommendations-widget";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { api, ApiError } from "@/lib/api-client";
import { useApp } from "@/lib/store";

interface DashboardData {
  stats: {
    totalApplications: number;
    totalVersions: number;
    totalCoverLetters: number;
    avgScore: number;
    totalExports: number;
    statusCounts: { status: string; count: number }[];
  };
  recent: {
    applications: Array<{
      id: string;
      jobAnalysisId: string | null;
      jobTitle: string;
      company: string;
      status: string;
      matchScore: number;
      createdAt: string;
    }>;
    versions: Array<{
      id: string;
      jobTitle: string;
      company: string;
      matchScore: number;
      createdAt: string;
    }>;
    analyses: Array<{
      id: string;
      jobTitle: string;
      company: string;
      matchScore: number;
      createdAt: string;
    }>;
    coverLetters: Array<{
      id: string;
      jobTitle: string;
      company: string;
      createdAt: string;
    }>;
  };
  upcomingDeadlines?: Array<{
    id: string;
    jobTitle: string;
    company: string;
    deadline: string | null;
    status: string;
    jobAnalysisId: string | null;
  }>;
}

const STATUS_COLORS: Record<string, string> = {
  processed: "bg-slate-100 text-slate-700",
  exported: "bg-blue-100 text-blue-700",
  applied: "bg-cyan-100 text-cyan-700",
  interviewing: "bg-amber-100 text-amber-700",
  offer: "bg-emerald-100 text-emerald-700",
  rejected: "bg-rose-100 text-rose-700",
};

export function OverviewView() {
  const { setView, setActiveJobId } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    api<DashboardData>("/api/dashboard")
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-64 bg-muted animate-pulse rounded" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="h-4 w-24 bg-muted rounded mb-3" />
                <div className="h-8 w-16 bg-muted rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          Unable to load dashboard. Please refresh.
        </CardContent>
      </Card>
    );
  }

  const { stats, recent } = data;
  const completionPct = Math.min(
    100,
    Math.round((stats.totalVersions / Math.max(1, stats.totalApplications || 1)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="animate-gradient relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 p-6 text-primary-foreground shadow-xl sm:p-8">
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl animate-pulse" style={{ animationDuration: "6s" }} />
        <div className="absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-white/10 blur-2xl animate-pulse" style={{ animationDuration: "8s" }} />
        <div className="absolute right-1/4 top-0 h-32 w-32 rounded-full bg-white/5 blur-3xl" />
        <div className="relative animate-slide-up">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="h-5 w-5 text-amber-300 animate-spin-slow" />
            <span className="text-sm font-semibold opacity-90 tracking-wide uppercase">Welcome back</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl text-pretty leading-none">
            Land your next role faster
          </h1>
          <p className="mt-2.5 max-w-xl text-sm opacity-90 leading-relaxed text-pretty">
            Paste any job description, get an instant ATS match score, tailor your
            resume in seconds, and export an ATS-friendly document — all from one
            structured master profile.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              size="lg"
              variant="secondary"
              className="gap-2 font-bold shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0"
              onClick={() => setView("analyze")}
            >
              <Plus className="h-4 w-4" /> New Job Analysis
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="gap-2 border-white/30 bg-white/10 text-white font-bold hover:bg-white/25 hover:text-white transition-all transform hover:-translate-y-0.5 active:translate-y-0"
              onClick={() => setView("resume")}
            >
              <FileText className="h-4 w-4" /> Edit Master Resume
            </Button>
          </div>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="animate-slide-up">
          <StatCard
            icon={<Briefcase className="h-5 w-5" />}
            label="Applications"
            value={stats.totalApplications}
            tone="blue"
          />
        </div>
        <div className="animate-slide-up delay-100">
          <StatCard
            icon={<Target className="h-5 w-5" />}
            label="Avg Match Score"
            value={`${stats.avgScore}%`}
            tone={stats.avgScore >= 70 ? "green" : stats.avgScore >= 40 ? "amber" : "rose"}
          />
        </div>
        <div className="animate-slide-up delay-200">
          <StatCard
            icon={<FileText className="h-5 w-5" />}
            label="Tailored Resumes"
            value={stats.totalVersions}
            tone="blue"
          />
        </div>
        <div className="animate-slide-up delay-300">
          <StatCard
            icon={<Download className="h-5 w-5" />}
            label="Exports"
            value={stats.totalExports}
            tone="green"
          />
        </div>
      </div>

      {/* Upcoming deadlines (full width) */}
      {data.upcomingDeadlines && data.upcomingDeadlines.length > 0 && (
        <DeadlinesWidget initial={data.upcomingDeadlines} />
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent applications */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base">Recent Applications</CardTitle>
              <CardDescription className="text-xs">
                Jobs you&apos;ve analyzed recently
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1 text-xs"
              onClick={() => setView("applications")}
            >
              View all <ArrowRight className="h-3 w-3" />
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="max-h-96">
              {recent.applications.length === 0 ? (
                <EmptyMini
                  text="No applications yet"
                  cta="Analyze a job"
                  onClick={() => setView("analyze")}
                />
              ) : (
                <div className="divide-y">
                  {recent.applications.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => {
                        if (a.jobAnalysisId) {
                          setActiveJobId(a.jobAnalysisId);
                          setView("tailor");
                        } else {
                          setView("analyze");
                        }
                      }}
                      className="flex w-full items-center gap-3 px-6 py-3 text-left transition-colors hover:bg-muted/50"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Briefcase className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium">
                            {a.jobTitle || "Untitled role"}
                          </p>
                          {a.company && (
                            <span className="truncate text-xs text-muted-foreground">
                              · {a.company}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {timeAgo(a.createdAt)}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className={
                          STATUS_COLORS[a.status] ?? "bg-slate-100 text-slate-700"
                        }
                      >
                        {a.status}
                      </Badge>
                      <ScoreChip score={a.matchScore} />
                    </button>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Application funnel + quick actions + strength + checklist */}
        <div className="space-y-6">
          <StrengthWidget />

          <CompletionChecklist />

          <Card className="hover-lift">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Application Funnel</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {stats.statusCounts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No application data yet.
                </p>
              ) : (
                stats.statusCounts
                  .sort((a, b) => b.count - a.count)
                  .map((s) => {
                    const max = Math.max(
                      ...stats.statusCounts.map((x) => x.count),
                      1
                    );
                    return (
                      <div key={s.status}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="capitalize text-muted-foreground">
                            {s.status}
                          </span>
                          <span className="font-medium">{s.count}</span>
                        </div>
                        <Progress value={(s.count / max) * 100} className="h-1.5" />
                      </div>
                    );
                  })
              )}
              {stats.totalApplications > 0 && (
                <>
                  <Separator className="my-2" />
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Tailoring rate</span>
                    <span className="font-medium">{completionPct}%</span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <QuickAction
                icon={<Target className="h-4 w-4" />}
                label="Analyze a new job"
                onClick={() => setView("analyze")}
              />
              <QuickAction
                icon={<FileText className="h-4 w-4" />}
                label="Edit master resume"
                onClick={() => setView("resume")}
              />
              <QuickAction
                icon={<Award className="h-4 w-4" />}
                label="Browse templates"
                onClick={() => setView("templates")}
              />
              <QuickAction
                icon={<Clock className="h-4 w-4" />}
                label="Version history"
                onClick={() => setView("history")}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Recent tailored versions */}
      {recent.versions.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base">Recent Tailored Resumes</CardTitle>
              <CardDescription className="text-xs">
                Your latest AI-tailored versions
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1 text-xs"
              onClick={() => setView("history")}
            >
              View all <ArrowRight className="h-3 w-3" />
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-3">
              {recent.versions.slice(0, 3).map((v) => (
                <button
                  key={v.id}
                  onClick={() => setView("history")}
                  className="group rounded-lg border bg-card p-4 text-left transition-all hover:border-primary/40 hover:shadow-md"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <ScoreChip score={v.matchScore} />
                  </div>
                  <p className="truncate text-sm font-medium">
                    {v.jobTitle || "Untitled"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {v.company || "—"} · {timeAgo(v.createdAt)}
                  </p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Statistics charts */}
      <StatsWidget />

      {/* AI Job Recommendations */}
      <RecommendationsWidget />
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  tone: "blue" | "green" | "amber" | "rose";
}) {
  const tones = {
    blue: "bg-primary/10 text-primary",
    green: "bg-emerald-100 text-emerald-600",
    amber: "bg-amber-100 text-amber-600",
    rose: "bg-rose-100 text-rose-600",
  };
  return (
    <Card className="overflow-hidden border-slate-200/60 dark:border-slate-800 shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lg hover:border-primary/20 dark:hover:border-primary/30">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg shadow-soft transition-transform duration-300 group-hover:scale-110 ${tones[tone]}`}>
            {icon}
          </div>
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}

function ScoreChip({ score }: { score: number }) {
  const s = Math.round(score || 0);
  const color =
    s >= 70
      ? "bg-emerald-100 text-emerald-700"
      : s >= 40
        ? "bg-amber-100 text-amber-700"
        : "bg-rose-100 text-rose-700";
  return (
    <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold ${color}`}>
      {s}%
    </span>
  );
}

function QuickAction({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-left text-sm font-medium transition-all duration-300 hover:border-primary/40 hover:bg-muted/30 hover:translate-x-1"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary transition-transform duration-300 group-hover:scale-105">
        {icon}
      </span>
      {label}
      <ArrowRight className="ml-auto h-3.5 w-3.5 text-muted-foreground transition-transform duration-300 group-hover:translate-x-1 group-hover:text-primary" />
    </button>
  );
}

function EmptyMini({
  text,
  cta,
  onClick,
}: {
  text: string;
  cta: string;
  onClick: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <p className="text-sm text-muted-foreground">{text}</p>
      <Button variant="outline" size="sm" onClick={onClick} className="gap-1">
        <Plus className="h-3.5 w-3.5" /> {cta}
      </Button>
    </div>
  );
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}
