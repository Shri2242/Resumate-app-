"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  RefreshCw,
  Briefcase,
  Building2,
  MapPin,
  Banknote,
  AlertTriangle,
  ArrowRight,
  Zap,
  GraduationCap,
} from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface JobRecommendation {
  id: string;
  title: string;
  company: string;
  location: string;
  jobType: string;
  experienceLevel: string;
  whyItFits: string;
  matchEstimate: number; // 0-100
  keySkillsMatched: string[];
  salaryRange?: string;
  source: string;
}

type MatchTone = "green" | "blue" | "amber";

function getMatchTone(score: number): MatchTone {
  if (score >= 80) return "green";
  if (score >= 60) return "blue";
  return "amber";
}

const MATCH_STYLES: Record<
  MatchTone,
  { ring: string; text: string; bg: string; label: string }
> = {
  green: {
    ring: "text-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
    label: "Strong match",
  },
  blue: {
    ring: "text-blue-500",
    text: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-50 dark:bg-blue-950/30",
    label: "Good match",
  },
  amber: {
    ring: "text-amber-500",
    text: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-950/30",
    label: "Possible fit",
  },
};

export function RecommendationsWidget() {
  const { setView } = useApp();
  const [recs, setRecs] = useState<JobRecommendation[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchRecs = async () => {
    setLoading(true);
    setError(false);
    setErrorMsg(null);
    try {
      const res = await api<{ recommendations: JobRecommendation[] }>(
        "/api/recommendations",
        { method: "POST" }
      );
      setRecs(res.recommendations);
      if (res.recommendations.length === 0) {
        toast.message("No recommendations yet", {
          description:
            "We couldn't generate any roles right now. Try refreshing later.",
        });
      } else {
        toast.success(`Found ${res.recommendations.length} matching roles`);
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to generate recommendations. Please try again.";
      setError(true);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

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
                  <CardTitle className="text-base">
                    AI Job Recommendations
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Roles that match your profile
                  </CardDescription>
                </div>
              </div>
              {recs && recs.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  onClick={fetchRecs}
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

          <CardContent className="space-y-3">
            {/* Initial empty state */}
            {!recs && !loading && !error && (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                  <Briefcase className="h-7 w-7 text-primary" />
                </div>
                <div className="max-w-sm">
                  <p className="text-sm font-medium">
                    Discover roles tailored to your resume
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Our AI analyzes your profile and suggests realistic job
                    opportunities with match estimates and skill highlights.
                  </p>
                </div>
                <Button
                  className="gap-2 shadow-primary"
                  onClick={fetchRecs}
                  disabled={loading}
                >
                  <Sparkles className="h-4 w-4" />
                  Get recommendations
                </Button>
              </div>
            )}

            {/* Loading shimmer placeholders */}
            {loading && (
              <div className="space-y-3 py-2">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="rounded-lg border bg-card p-4"
                    aria-hidden="true"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-2/3 shimmer rounded" />
                        <div className="h-3 w-1/2 shimmer rounded" />
                      </div>
                      <div className="h-12 w-12 shimmer rounded-full" />
                    </div>
                    <div className="mt-3 h-2.5 w-full shimmer rounded" />
                    <div className="mt-2 h-2.5 w-4/5 shimmer rounded" />
                    <div className="mt-3 flex gap-1.5">
                      <div className="h-5 w-16 shimmer rounded-full" />
                      <div className="h-5 w-20 shimmer rounded-full" />
                      <div className="h-5 w-14 shimmer rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Error state */}
            {error && !loading && (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950/40">
                  <AlertTriangle className="h-6 w-6 text-rose-600" />
                </div>
                <div className="max-w-sm">
                  <p className="text-sm font-medium">
                    Couldn&apos;t load recommendations
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {errorMsg ??
                      "Something went wrong. Please try again in a moment."}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={fetchRecs}
                  disabled={loading}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </Button>
              </div>
            )}

            {/* Results */}
            {recs && !loading && !error && recs.length > 0 && (
              <div className="max-h-96 space-y-3 overflow-y-auto scroll-thin pr-1 animate-fade-in">
                {recs.map((rec) => (
                  <RecommendationCard
                    key={rec.id}
                    rec={rec}
                    onAnalyze={() => setView("analyze")}
                  />
                ))}
              </div>
            )}

            {/* Empty results (API returned 0) */}
            {recs && !loading && !error && recs.length === 0 && (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                  <Briefcase className="h-6 w-6 text-muted-foreground" />
                </div>
                <div className="max-w-sm">
                  <p className="text-sm font-medium">No roles found</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Try refreshing — or enrich your profile with more experience
                    and skills for better matches.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={fetchRecs}
                  disabled={loading}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </Button>
              </div>
            )}
          </CardContent>
        </div>
      </div>
    </Card>
  );
}

function RecommendationCard({
  rec,
  onAnalyze,
}: {
  rec: JobRecommendation;
  onAnalyze: () => void;
}) {
  const tone = getMatchTone(rec.matchEstimate);
  const styles = MATCH_STYLES[tone];

  return (
    <div className="hover-lift shadow-card rounded-lg border bg-card p-4 transition-shadow hover:shadow-lifted">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-bold leading-tight">
            {rec.title}
          </h4>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3 w-3" />
              <span className="truncate">{rec.company}</span>
            </span>
            {rec.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                <span className="truncate">{rec.location}</span>
              </span>
            )}
          </div>
        </div>

        {/* Match badge */}
        <div
          className={cn(
            "relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full",
            styles.bg
          )}
          title={styles.label}
        >
          <svg className="h-14 w-14 -rotate-90" viewBox="0 0 36 36">
            <circle
              cx="18"
              cy="18"
              r="15.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              className="text-muted/50"
            />
            <circle
              cx="18"
              cy="18"
              r="15.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={`${(rec.matchEstimate / 100) * 97.4} 97.4`}
              className={cn("transition-all duration-700", styles.ring)}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-sm font-bold tabular-nums leading-none">
              {Math.round(rec.matchEstimate)}
            </span>
            <span className="text-[8px] uppercase tracking-wide text-muted-foreground">
              match
            </span>
          </div>
        </div>
      </div>

      {/* Type + experience badges */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {rec.jobType && (
          <Badge
            variant="outline"
            className="gap-1 border-0 bg-primary/10 text-[11px] font-medium text-primary"
          >
            <Briefcase className="h-3 w-3" />
            {rec.jobType}
          </Badge>
        )}
        {rec.experienceLevel && (
          <Badge
            variant="outline"
            className="gap-1 border-0 bg-slate-100 text-[11px] font-medium text-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
          >
            <GraduationCap className="h-3 w-3" />
            {rec.experienceLevel}
          </Badge>
        )}
      </div>

      {/* Why it fits */}
      {rec.whyItFits && (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Why it fits:</span>{" "}
          {rec.whyItFits}
        </p>
      )}

      {/* Matched skills */}
      {rec.keySkillsMatched && rec.keySkillsMatched.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {rec.keySkillsMatched.map((skill, i) => (
            <span
              key={`${rec.id}-skill-${i}`}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <Zap className="h-2.5 w-2.5" />
              {skill}
            </span>
          ))}
        </div>
      )}

      {/* Footer: salary + source + CTA */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <div className="flex flex-col gap-0.5">
          {rec.salaryRange ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Banknote className="h-3 w-3" />
              {rec.salaryRange}
            </span>
          ) : null}
          {rec.source && (
            <span className="text-[10px] text-muted-foreground">
              Source: {rec.source}
            </span>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 text-xs"
          onClick={onAnalyze}
        >
          Analyze this job
          <ArrowRight className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
