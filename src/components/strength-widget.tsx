"use client";

import { useState, useEffect } from "react";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sparkles,
  RefreshCw,
  TrendingUp,
  Lightbulb,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import type { StrengthReport, StrengthCategory } from "@/types";
import { cn } from "@/lib/utils";

interface Props {
  /** initial cached report, if any (from server prefetch) */
  initial?: StrengthReport | null;
}

const STATUS_CONFIG: Record<
  StrengthCategory["status"],
  { color: string; bar: string; label: string }
> = {
  good: { color: "text-emerald-600", bar: "bg-emerald-500", label: "Good" },
  fair: { color: "text-blue-600", bar: "bg-blue-500", label: "Fair" },
  weak: { color: "text-amber-600", bar: "bg-amber-500", label: "Weak" },
  missing: { color: "text-rose-600", bar: "bg-rose-500", label: "Missing" },
};

const EFFORT_BADGE: Record<string, string> = {
  "quick-win": "bg-emerald-100 text-emerald-700",
  moderate: "bg-amber-100 text-amber-700",
  consider: "bg-slate-100 text-slate-700",
};

export function StrengthWidget({ initial }: Props) {
  const { setView } = useApp();
  const [report, setReport] = useState<StrengthReport | null>(initial ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const analyze = async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await api<{ report: StrengthReport }>("/api/resume/strength", {
        method: "POST",
      });
      setReport(res.report);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to analyze resume strength.";
      setError(true);
      // toast via sonner lazily to avoid top import cycle
      import("sonner").then(({ toast }) => toast.error(msg));
    } finally {
      setLoading(false);
    }
  };

  // Load cached report on mount (if any)
  useEffect(() => {
    if (initial) return;
    api<{ report: StrengthReport | null }>("/api/resume/strength")
      .then((res) => {
        if (res.report) setReport(res.report);
      })
      .catch(() => {});
  }, [initial]);

  return (
    <Card className="overflow-hidden border-0 shadow-card">
      <div className="relative bg-gradient-primary p-px">
        <div className="rounded-[calc(var(--radius)-1px)] bg-card">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base">Resume Strength</CardTitle>
                  <CardDescription className="text-xs">
                    AI analysis of your master resume
                  </CardDescription>
                </div>
              </div>
              {report && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  onClick={analyze}
                  disabled={loading}
                >
                  <RefreshCw
                    className={cn("h-3 w-3", loading && "animate-spin")}
                  />
                  Refresh
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!report && !loading && (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                  <TrendingUp className="h-7 w-7 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">
                    Analyze your resume&apos;s strength
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Get an AI-powered assessment of completeness, impact,
                    skills depth, and more — with actionable suggestions.
                  </p>
                </div>
                <Button
                  className="gap-2 shadow-primary"
                  onClick={analyze}
                  disabled={loading}
                >
                  <Sparkles className="h-4 w-4" />
                  Analyze now
                </Button>
              </div>
            )}

            {loading && (
              <div className="space-y-3 py-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 shimmer rounded-full" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-32 shimmer rounded" />
                    <div className="h-2 w-48 shimmer rounded" />
                  </div>
                </div>
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="h-2.5 w-24 shimmer rounded" />
                    <div className="h-1.5 w-full shimmer rounded-full" />
                  </div>
                ))}
              </div>
            )}

            {report && !loading && (
              <div className="animate-fade-in space-y-4">
                {/* Overall score */}
                <div className="flex items-center gap-4 rounded-lg border bg-gradient-card p-4">
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                    <svg className="h-16 w-16 -rotate-90" viewBox="0 0 36 36">
                      <circle
                        cx="18"
                        cy="18"
                        r="15.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        className="text-muted"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="15.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={`${(report.overall / 100) * 97.4} 97.4`}
                        className={cn(
                          "transition-all duration-700",
                          report.overall >= 80
                            ? "text-emerald-500"
                            : report.overall >= 60
                              ? "text-blue-500"
                              : "text-amber-500"
                        )}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-lg font-bold tabular-nums">
                        {Math.round(report.overall)}
                      </span>
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold">
                        Grade {report.grade}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "border-0",
                          report.grade === "A"
                            ? "bg-emerald-100 text-emerald-700"
                            : report.grade === "B"
                              ? "bg-blue-100 text-blue-700"
                              : report.grade === "C"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-rose-100 text-rose-700"
                        )}
                      >
                        {report.overall >= 85
                          ? "Excellent"
                          : report.overall >= 70
                            ? "Good"
                            : report.overall >= 55
                              ? "Needs work"
                              : "Weak"}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {report.summary}
                    </p>
                  </div>
                </div>

                {/* Category breakdown */}
                <div className="space-y-2.5">
                  {report.categories.map((cat) => {
                    const cfg = STATUS_CONFIG[cat.status];
                    return (
                      <div key={cat.key}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium">{cat.label}</span>
                          <span className="flex items-center gap-1.5">
                            <span className="tabular-nums font-semibold">
                              {Math.round(cat.score)}
                            </span>
                            <span className={cn("text-[10px]", cfg.color)}>
                              {cfg.label}
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-700",
                              cfg.bar
                            )}
                            style={{ width: `${cat.score}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Highlights */}
                {report.highlights.length > 0 && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Strengths
                    </p>
                    <ul className="space-y-1">
                      {report.highlights.map((h, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-1.5 text-xs text-emerald-800 dark:text-emerald-300/80"
                        >
                          <span className="mt-0.5 text-emerald-500">•</span>
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Suggestions */}
                {report.suggestions.length > 0 && (
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
                      <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                      Suggestions to improve
                    </p>
                    <ScrollArea className="max-h-48">
                      <div className="space-y-2 pr-2">
                        {report.suggestions.map((s) => (
                          <div
                            key={s.id}
                            className="rounded-lg border bg-card p-2.5 transition-colors hover:bg-muted/40"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-medium">{s.title}</p>
                              <Badge
                                variant="outline"
                                className={cn(
                                  "shrink-0 border-0 text-[10px]",
                                  EFFORT_BADGE[s.effort] ??
                                    "bg-slate-100 text-slate-700"
                                )}
                              >
                                {s.effort.replace("-", " ")}
                              </Badge>
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {s.detail}
                            </p>
                            {s.section && (
                              <button
                                onClick={() => setView("resume")}
                                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                              >
                                Fix in editor
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>
                )}

                {error && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/20">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Couldn&apos;t refresh. Try again.
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </div>
      </div>
    </Card>
  );
}
