"use client";

import { useEffect, useState } from "react";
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
  CheckCircle2,
  Circle,
  ArrowRight,
  User,
  FileText,
  Briefcase,
  GraduationCap,
  Wrench,
  FolderGit2,
  Award,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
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

const SECTION_ICONS: Record<string, React.ReactNode> = {
  personal: <User className="h-3.5 w-3.5" />,
  summary: <FileText className="h-3.5 w-3.5" />,
  experience: <Briefcase className="h-3.5 w-3.5" />,
  education: <GraduationCap className="h-3.5 w-3.5" />,
  skills: <Wrench className="h-3.5 w-3.5" />,
  projects: <FolderGit2 className="h-3.5 w-3.5" />,
  certifications: <Award className="h-3.5 w-3.5" />,
};

export function CompletionChecklist() {
  const { setView } = useApp();
  const [data, setData] = useState<CompletionData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<CompletionData>("/api/resume/completion")
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Card className="hover-lift shadow-card">
        <CardHeader className="pb-3">
          <div className="h-4 w-32 shimmer rounded mb-2" />
          <div className="h-2 w-48 shimmer rounded" />
        </CardHeader>
        <CardContent className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="h-4 w-4 shimmer rounded-full" />
              <div className="h-3 flex-1 shimmer rounded" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const { overall, sections, missing } = data;
  const isComplete = overall >= 100;

  const tone =
    overall >= 80
      ? "text-emerald-600"
      : overall >= 50
        ? "text-blue-600"
        : "text-amber-600";
  const barTone =
    overall >= 80
      ? "bg-emerald-500"
      : overall >= 50
        ? "bg-blue-500"
        : "bg-amber-500";

  return (
    <Card className="hover-lift overflow-hidden shadow-card">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-sm">Profile Checklist</CardTitle>
              <CardDescription className="text-xs">
                {isComplete
                  ? "Your resume is fully detailed"
                  : `${missing.length} section${missing.length !== 1 ? "s" : ""} need attention`}
              </CardDescription>
            </div>
          </div>
          <div className="text-right">
            <span className={cn("text-2xl font-bold tabular-nums", tone)}>
              {overall}%
            </span>
          </div>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full transition-all duration-700", barTone)}
            style={{ width: `${overall}%` }}
          />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="max-h-64">
          <div className="divide-y">
            {sections.map((s) => (
              <button
                key={s.key}
                onClick={() => setView("resume")}
                className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-muted/50"
              >
                <div
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                    s.done
                      ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {SECTION_ICONS[s.key] ?? <Circle className="h-3.5 w-3.5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium">{s.label}</span>
                    {s.done ? (
                      <Badge
                        variant="outline"
                        className="border-0 bg-emerald-100 px-1 py-0 text-[9px] text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        Done
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-0 bg-amber-100 px-1 py-0 text-[9px] text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        To do
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {s.detail}
                  </p>
                </div>
                {s.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                )}
              </button>
            ))}
          </div>
        </ScrollArea>
        {!isComplete && (
          <div className="border-t bg-muted/30 p-3">
            <Button
              size="sm"
              className="w-full gap-1.5 shadow-primary"
              onClick={() => setView("resume")}
            >
              <ArrowRight className="h-3.5 w-3.5" />
              Complete your profile
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
