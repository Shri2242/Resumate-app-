"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Circle, ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface CompletionSection {
  key: string;
  label: string;
  done: boolean;
  detail: string;
}

interface CompletionData {
  overall: number;
  sections: CompletionSection[];
  missing: string[];
}

export function CompletionMeter() {
  const { view, setView } = useApp();
  const [data, setData] = useState<CompletionData | null>(null);

  useEffect(() => {
    const fetchCompletion = () => {
      api<CompletionData>("/api/resume/completion")
        .then(setData)
        .catch(() => {});
    };

    fetchCompletion();

    window.addEventListener("profile:updated", fetchCompletion);
    return () => {
      window.removeEventListener("profile:updated", fetchCompletion);
    };
  }, [view]);

  if (!data) {
    // skeleton
    return (
      <div className="mx-3 mb-3 rounded-lg border bg-card p-3">
        <div className="h-3 w-20 shimmer rounded mb-2" />
        <div className="h-1.5 w-full shimmer rounded-full" />
      </div>
    );
  }

  const { overall, sections, missing } = data;
  const isComplete = overall >= 100;

  // Color based on completion
  const tone =
    overall >= 80
      ? { bar: "bg-emerald-500", text: "text-emerald-600", bg: "bg-emerald-50 dark:bg-emerald-950/30", border: "border-emerald-200 dark:border-emerald-900/50" }
      : overall >= 50
        ? { bar: "bg-blue-500", text: "text-blue-600", bg: "bg-blue-50 dark:bg-blue-950/30", border: "border-blue-200 dark:border-blue-900/50" }
        : { bar: "bg-amber-500", text: "text-amber-600", bg: "bg-amber-50 dark:bg-amber-950/30", border: "border-amber-200 dark:border-amber-900/50" };

  return (
    <div
      className={cn(
        "mx-3 mb-3 rounded-lg border p-3 transition-colors",
        tone.bg,
        tone.border
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {isComplete ? (
            <Sparkles className={cn("h-3.5 w-3.5", tone.text)} />
          ) : (
            <Circle className={cn("h-3.5 w-3.5", tone.text)} />
          )}
          <span className="text-xs font-semibold">
            {isComplete ? "Profile Complete!" : "Profile Completion"}
          </span>
        </div>
        <span className={cn("text-sm font-bold tabular-nums", tone.text)}>
          {overall}%
        </span>
      </div>

      <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-background/50">
        <div
          className={cn("h-full rounded-full transition-all duration-700", tone.bar)}
          style={{ width: `${overall}%` }}
        />
      </div>

      {!isComplete && (
        <>
          <div className="mb-2 space-y-0.5">
            {sections.slice(0, 4).map((s) => (
              <div
                key={s.key}
                className="flex items-center gap-1.5 text-[11px]"
              >
                {s.done ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                ) : (
                  <Circle className="h-3 w-3 shrink-0 text-muted-foreground/50" />
                )}
                <span
                  className={cn(
                    "truncate",
                    s.done
                      ? "text-muted-foreground line-through opacity-60"
                      : "text-foreground"
                  )}
                >
                  {s.label}
                </span>
              </div>
            ))}
          </div>
          {missing.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-full gap-1 text-[11px]"
              onClick={() => setView("resume")}
            >
              Complete profile
              <ArrowRight className="h-3 w-3" />
            </Button>
          )}
        </>
      )}

      {isComplete && (
        <p className="text-[11px] text-muted-foreground">
          Your master resume is ready to tailor.
        </p>
      )}
    </div>
  );
}
