"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Layers,
  ListChecks,
  Loader2,
  MapPin,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { api, ApiError } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface JobItem {
  id: string;
  jobTitle: string;
  company: string;
  location: string;
  jobType: string;
  experienceLevel: string;
  matchScore: number;
  createdAt: string;
}

type JobStatus = "pending" | "processing" | "done" | "error";

interface JobProgress {
  status: JobStatus;
  error?: string;
  versionId?: string;
}

interface BulkResult {
  jobAnalysisId: string;
  jobTitle: string;
  company: string;
  success: boolean;
  error?: string;
  versionId?: string;
  matchScore: number;
}

type Phase = "select" | "processing" | "results";

const MAX_SELECTION = 10;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function scoreBadgeClass(score: number): string {
  if (score >= 70) {
    return "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
  }
  if (score >= 40) {
    return "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30";
  }
  return "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";
}

function scoreLabel(score: number): string {
  if (score >= 70) return "Strong fit";
  if (score >= 40) return "Moderate fit";
  return "Weak fit";
}

/* ------------------------------------------------------------------ */
/* Sub-components                                                      */
/* ------------------------------------------------------------------ */

function MatchScoreBadge({ score }: { score: number }) {
  return (
    <Badge
      variant="outline"
      className={cn("tabular-nums font-semibold", scoreBadgeClass(score))}
      title={scoreLabel(score)}
    >
      {score}
    </Badge>
  );
}

function StatusIcon({ status }: { status: JobStatus }) {
  switch (status) {
    case "done":
      return (
        <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
      );
    case "error":
      return <AlertCircle className="size-5 text-rose-600 dark:text-rose-400" />;
    case "processing":
      return (
        <Loader2 className="size-5 animate-spin text-primary" />
      );
    case "pending":
    default:
      return (
        <div className="size-5 rounded-full border-2 border-dashed border-muted-foreground/30" />
      );
  }
}

/* ------------------------------------------------------------------ */
/* Main view                                                           */
/* ------------------------------------------------------------------ */

export function BulkTailorView() {
  const { setView } = useApp();

  const [items, setItems] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [phase, setPhase] = useState<Phase>("select");
  const [progress, setProgress] = useState<Record<string, JobProgress>>({});
  const [results, setResults] = useState<BulkResult[]>([]);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [retryingIds, setRetryingIds] = useState<Set<string>>(new Set());

  // Refs for the simulated per-job progress animation while a bulk request
  // is in flight (the API itself returns all results at once).
  const cycleTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const cycleIndex = useRef<number>(0);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api<{ items: JobItem[] }>("/api/jobs");
      setItems(res.items ?? []);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load job analyses";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Clean up any in-flight progress timer on unmount.
  useEffect(() => {
    return () => {
      if (cycleTimer.current) clearInterval(cycleTimer.current);
    };
  }, []);

  const selectedCount = selected.size;

  const sortedItems = useMemo(() => {
    // Already sorted desc by createdAt from API, but keep a stable order.
    return [...items];
  }, [items]);

  const toggle = useCallback(
    (id: string) => {
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          if (next.size >= MAX_SELECTION) {
            toast.warning(`You can select up to ${MAX_SELECTION} jobs at once`);
            return prev;
          }
          next.add(id);
        }
        return next;
      });
    },
    []
  );

  const selectAll = useCallback(() => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const it of sortedItems) {
        if (next.size >= MAX_SELECTION) break;
        next.add(it.id);
      }
      return next;
    });
  }, [sortedItems]);

  const clearSelection = useCallback(() => {
    setSelected(new Set());
  }, []);

  /* ---- Bulk tailoring --------------------------------------------- */

  const runBulk = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;

      setPhase("processing");
      setBulkError(null);
      setResults([]);
      setRetryingIds(new Set());

      // Initialize all selected jobs as "pending".
      const initial: Record<string, JobProgress> = {};
      for (const id of ids) initial[id] = { status: "pending" };
      setProgress(initial);

      // Start a simulated per-job "processing" pointer that cycles through
      // the queued jobs while the real request is in flight.
      cycleIndex.current = 0;
      if (cycleTimer.current) clearInterval(cycleTimer.current);
      cycleTimer.current = setInterval(() => {
        cycleIndex.current = (cycleIndex.current + 1) % Math.max(ids.length, 1);
        const currentId = ids[cycleIndex.current];
        setProgress((prev) => {
          // Don't downgrade an already-finished item (defensive).
          if (prev[currentId]?.status === "done" || prev[currentId]?.status === "error") {
            return prev;
          }
          return { ...prev, [currentId]: { status: "processing" } };
        });
      }, 1500);

      try {
        const res = await api<{ results: BulkResult[] }>(
          "/api/tailor/bulk",
          {
            method: "POST",
            body: JSON.stringify({ jobAnalysisIds: ids }),
          }
        );

        if (cycleTimer.current) {
          clearInterval(cycleTimer.current);
          cycleTimer.current = null;
        }

        const finalProgress: Record<string, JobProgress> = {};
        for (const r of res.results ?? []) {
          finalProgress[r.jobAnalysisId] = {
            status: r.success ? "done" : "error",
            error: r.error,
            versionId: r.versionId,
          };
        }
        setProgress(finalProgress);
        setResults(res.results ?? []);

        const ok = (res.results ?? []).filter((r) => r.success).length;
        const fail = (res.results ?? []).filter((r) => !r.success).length;
        if (fail === 0) {
          toast.success(
            `Tailored ${ok} resume${ok === 1 ? "" : "s"} successfully`
          );
        } else if (ok === 0) {
          toast.error(`All ${fail} jobs failed to tailor`);
        } else {
          toast.message(`${ok} succeeded, ${fail} failed`);
        }
        setPhase("results");
      } catch (err) {
        if (cycleTimer.current) {
          clearInterval(cycleTimer.current);
          cycleTimer.current = null;
        }
        const msg =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Bulk tailoring failed";
        setBulkError(msg);
        toast.error(msg);
        // Mark everything as error so the UI reflects the failure.
        const errProgress: Record<string, JobProgress> = {};
        for (const id of ids) {
          errProgress[id] = { status: "error", error: msg };
        }
        setProgress(errProgress);
        setPhase("results");
      }
    },
    []
  );

  const handleTailorAll = useCallback(() => {
    if (selectedCount === 0) {
      toast.warning("Select at least one job to tailor");
      return;
    }
    void runBulk(Array.from(selected));
  }, [selectedCount, selected, runBulk]);

  const handleRetryOne = useCallback(
    (id: string) => {
      setRetryingIds((prev) => new Set(prev).add(id));
      // Reset just this one job's progress visually.
      setProgress((prev) => ({ ...prev, [id]: { status: "pending" } }));
      void runBulk([id]).finally(() => {
        setRetryingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      });
    },
    [runBulk]
  );

  const handleRetryAllFailed = useCallback(() => {
    const failedIds = results.filter((r) => !r.success).map((r) => r.jobAnalysisId);
    if (failedIds.length === 0) return;
    setRetryingIds(new Set(failedIds));
    void runBulk(failedIds).finally(() => {
      setRetryingIds(new Set());
    });
  }, [results, runBulk]);

  const handleReset = useCallback(() => {
    setPhase("select");
    setResults([]);
    setProgress({});
    setBulkError(null);
    setSelected(new Set());
  }, []);

  /* ---- Derived counts --------------------------------------------- */

  const stats = useMemo(() => {
    const succeeded = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;
    const avgMatch =
      results.length > 0
        ? Math.round(
            results.reduce((sum, r) => sum + (r.matchScore || 0), 0) /
              results.length
          )
        : 0;
    return { succeeded, failed, avgMatch };
  }, [results]);

  /* ---- Loading state ---------------------------------------------- */

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-6 animate-fade-in">
        <div className="mb-6">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="mt-2 h-4 w-80" />
        </div>
        <Skeleton className="mb-4 h-12 w-full" />
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </div>
    );
  }

  /* ---- Load-error state ------------------------------------------- */

  if (loadError && items.length === 0) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-6 animate-fade-in">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Bulk Tailoring</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate tailored resumes for multiple jobs at once
          </p>
        </div>
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <AlertCircle className="size-8 text-destructive" />
            <p className="text-sm text-destructive">{loadError}</p>
            <Button variant="outline" onClick={load}>
              <RotateCcw className="size-4" /> Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  /* ---- Empty state ------------------------------------------------ */

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-6 animate-fade-in">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Bulk Tailoring</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate tailored resumes for multiple jobs at once
          </p>
        </div>
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="rounded-full bg-primary/10 p-4">
              <Layers className="size-8 text-primary" />
            </div>
            <div>
              <p className="text-lg font-semibold">No job analyses yet</p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Run a job analysis first so you have jobs to bulk-tailor. Once
                you&apos;ve analyzed a few roles, come back here to generate
                tailored resumes for all of them in one batch.
              </p>
            </div>
            <Button onClick={() => setView("analyze")}>
              <Sparkles className="size-4" /> Analyze a job
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  /* ---- Results phase ---------------------------------------------- */

  if (phase === "results") {
    const total = results.length;
    const pct = total > 0 ? Math.round((stats.succeeded / total) * 100) : 0;

    return (
      <div className="mx-auto max-w-5xl px-4 py-6 animate-fade-in">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Bulk Tailoring</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate tailored resumes for multiple jobs at once
          </p>
        </div>

        {/* Summary card */}
        <Card className="mb-6 shadow-card">
          <CardContent className="grid gap-4 sm:grid-cols-4">
            <div className="sm:col-span-4 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {stats.succeeded} succeeded, {stats.failed} failed
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {pct}% success rate
                </span>
              </div>
              <Progress value={pct} className="h-2" />
            </div>
            <div className="rounded-lg border bg-card p-3">
              <div className="text-xs text-muted-foreground">Tailored</div>
              <div className="text-xl font-bold tabular-nums">
                {stats.succeeded}
                <span className="text-sm font-normal text-muted-foreground">
                  {" "}/ {total}
                </span>
              </div>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <div className="text-xs text-muted-foreground">Failed</div>
              <div className="text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {stats.failed}
              </div>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <div className="text-xs text-muted-foreground">Avg. match</div>
              <div className="text-xl font-bold tabular-nums">
                {stats.avgMatch}
              </div>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <div className="text-xs text-muted-foreground">Status</div>
              <div className="text-sm font-semibold">
                {bulkError ? (
                  <span className="text-rose-600 dark:text-rose-400">
                    Request failed
                  </span>
                ) : stats.failed === 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    All done
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400">
                    Partial success
                  </span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {bulkError && (
          <Card className="mb-6 border-destructive/30 bg-destructive/5">
            <CardContent className="flex items-start gap-3 py-4">
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
              <div className="flex-1 text-sm">
                <p className="font-medium text-destructive">
                  The bulk request could not complete.
                </p>
                <p className="mt-0.5 text-muted-foreground">{bulkError}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Results list */}
        <Card className="mb-6">
          <CardContent className="px-0 py-0">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div className="flex items-center gap-2">
                <ListChecks className="size-4 text-primary" />
                <span className="text-sm font-semibold">Per-job results</span>
              </div>
              {stats.failed > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleRetryAllFailed}
                  disabled={retryingIds.size > 0}
                >
                  {retryingIds.size > 0 ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RotateCcw className="size-4" />
                  )}
                  Retry all failed ({stats.failed})
                </Button>
              )}
            </div>
            <ul className="max-h-96 divide-y overflow-y-auto scroll-thin">
              {results.map((r) => (
                <li
                  key={r.jobAnalysisId}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {r.success ? (
                      <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertCircle className="size-5 shrink-0 text-rose-600 dark:text-rose-400" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {r.jobTitle || "Untitled role"}
                        </span>
                        <MatchScoreBadge score={r.matchScore} />
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        {r.company && (
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="size-3" />
                            {r.company}
                          </span>
                        )}
                        {!r.success && r.error && (
                          <span className="text-rose-600 dark:text-rose-400">
                            · {r.error}
                          </span>
                        )}
                        {r.success && r.versionId && (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            · Saved as version
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 pl-8 sm:pl-0">
                    {r.success ? (
                      <Badge
                        variant="outline"
                        className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30"
                      >
                        Success
                      </Badge>
                    ) : (
                      <>
                        <Badge
                          variant="outline"
                          className="bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30"
                        >
                          Failed
                        </Badge>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleRetryOne(r.jobAnalysisId)}
                          disabled={retryingIds.has(r.jobAnalysisId)}
                        >
                          {retryingIds.has(r.jobAnalysisId) ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <RotateCcw className="size-4" />
                          )}
                          Retry
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Footer actions */}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={handleReset}>
            <Layers className="size-4" /> Start a new batch
          </Button>
          <Button
            onClick={() => setView("history")}
            disabled={stats.succeeded === 0}
          >
            Go to Version History
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  /* ---- Processing phase ------------------------------------------- */

  if (phase === "processing") {
    const total = selected.size;
    const doneCount = Object.values(progress).filter(
      (p) => p.status === "done" || p.status === "error"
    ).length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    return (
      <div className="mx-auto max-w-5xl px-4 py-6 animate-fade-in">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Bulk Tailoring</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tailoring {total} resume{total === 1 ? "" : "s"} — this may take a
            few minutes…
          </p>
        </div>

        <Card className="mb-6 shadow-card">
          <CardContent className="flex items-center gap-3 py-4">
            <Loader2 className="size-5 animate-spin text-primary" />
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  Processing {doneCount} of {total}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {pct}%
                </span>
              </div>
              <Progress value={pct} className="mt-2 h-2" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="px-0 py-0">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <ListChecks className="size-4 text-primary" />
              <span className="text-sm font-semibold">Per-job progress</span>
            </div>
            <ul className="max-h-[60vh] divide-y overflow-y-auto scroll-thin">
              {Array.from(selected).map((id) => {
                const job = items.find((i) => i.id === id);
                const p = progress[id] ?? { status: "pending" as JobStatus };
                const isProcessing = p.status === "processing";
                return (
                  <li
                    key={id}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 transition-colors",
                      isProcessing && "shimmer"
                    )}
                  >
                    <StatusIcon status={p.status} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {job?.jobTitle ?? "Unknown role"}
                        </span>
                        {job && <MatchScoreBadge score={job.matchScore} />}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        {job?.company && (
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="size-3" />
                            {job.company}
                          </span>
                        )}
                        <span className="capitalize">
                          ·{" "}
                          {p.status === "pending"
                            ? "Queued"
                            : p.status === "processing"
                              ? "Tailoring…"
                              : p.status === "done"
                                ? "Saved"
                                : p.error ?? "Failed"}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>
    );
  }

  /* ---- Selection phase (default) ---------------------------------- */

  const allSelected =
    selected.size > 0 && selected.size === items.length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 animate-fade-in pb-32">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Layers className="size-6 text-primary" />
            Bulk Tailoring
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate tailored resumes for multiple jobs at once
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 shadow-card">
          <ListChecks className="size-4 text-primary" />
          <span className="text-sm font-semibold tabular-nums">
            {selectedCount}
            <span className="text-muted-foreground"> / {MAX_SELECTION}</span>
          </span>
          <span className="text-xs text-muted-foreground">selected</span>
        </div>
      </div>

      {/* Selection controls */}
      <Card className="mb-4 py-0">
        <CardContent className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Pick up to {MAX_SELECTION} jobs to tailor in one batch. Each job
            takes ~15-30 seconds.
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={selectAll}>
              <CheckCircle2 className="size-4" /> Select all
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={clearSelection}
              disabled={selectedCount === 0}
            >
              <X className="size-4" /> Deselect all
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Select-all row (header checkbox) */}
      <Card className="mb-2 py-0 hover-lift shadow-card">
        <CardContent className="flex items-center gap-3 px-4 py-3">
          <Checkbox
            id="select-all-jobs"
            checked={allSelected}
            onCheckedChange={(checked) => {
              if (checked) selectAll();
              else clearSelection();
            }}
            aria-label="Select all jobs"
          />
          <label
            htmlFor="select-all-jobs"
            className="flex-1 cursor-pointer text-sm font-medium"
          >
            {allSelected ? "All jobs selected" : "Select all visible jobs"}
          </label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {items.length} job{items.length === 1 ? "" : "s"} total
          </span>
        </CardContent>
      </Card>

      {/* Job list */}
      <ul className="space-y-2">
        {sortedItems.map((job) => {
          const isSel = selected.has(job.id);
          const atLimit = !isSel && selectedCount >= MAX_SELECTION;
          return (
            <li key={job.id}>
              <Card
                className={cn(
                  "py-0 transition-all hover-lift shadow-card",
                  isSel &&
                    "border-primary ring-1 ring-primary/30 bg-primary/5"
                )}
              >
                <CardContent className="flex items-center gap-3 px-4 py-3">
                  <Checkbox
                    id={`job-${job.id}`}
                    checked={isSel}
                    disabled={atLimit}
                    onCheckedChange={() => toggle(job.id)}
                    aria-label={`Select ${job.jobTitle} at ${job.company}`}
                  />
                  <label
                    htmlFor={`job-${job.id}`}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                  >
                    <div className="hidden shrink-0 rounded-lg bg-primary/10 p-2 sm:flex">
                      <Briefcase className="size-4 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold">
                          {job.jobTitle || "Untitled role"}
                        </span>
                        <MatchScoreBadge score={job.matchScore} />
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        {job.company && (
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="size-3" />
                            {job.company}
                          </span>
                        )}
                        {job.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" />
                            {job.location}
                          </span>
                        )}
                        {job.jobType && <span>{job.jobType}</span>}
                        {job.experienceLevel && (
                          <span>{job.experienceLevel}</span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          {formatDate(job.createdAt)}
                        </span>
                      </div>
                    </div>
                  </label>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>

      {/* Sticky bulk action bar */}
      {selectedCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto max-w-5xl px-4 pb-4">
            <div className="glass flex items-center gap-3 rounded-xl border border-border/60 px-4 py-3 shadow-lifted">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Layers className="size-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold tabular-nums">
                    {selectedCount} job{selectedCount === 1 ? "" : "s"}{" "}
                    selected
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    Est. ~{Math.max(selectedCount * 20, 20)}s total processing
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearSelection}
                className="shrink-0"
              >
                <X className="size-4" /> Clear
              </Button>
              <Button
                onClick={handleTailorAll}
                className="shrink-0"
                size="sm"
              >
                <Sparkles className="size-4" />
                <span className="hidden sm:inline">Tailor all</span>
                <span className="sm:hidden">Tailor</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
