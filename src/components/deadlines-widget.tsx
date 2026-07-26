"use client";

import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CalendarClock, AlertTriangle, ChevronRight, Plus } from "lucide-react";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Deadline {
  id: string;
  jobTitle: string;
  company: string;
  deadline: string | null;
  status: string;
  jobAnalysisId: string | null;
}

interface Props {
  /** initial deadlines from dashboard prefetch */
  initial?: Deadline[];
}

export function DeadlinesWidget({ initial }: Props) {
  const { setView, setActiveJobId } = useApp();
  const [items, setItems] = useState<Deadline[]>(initial ?? []);

  useEffect(() => {
    if (initial) return;
    // The dashboard API includes upcomingDeadlines; fetch it
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => {
        if (d?.upcomingDeadlines) setItems(d.upcomingDeadlines);
      })
      .catch(() => {});
  }, [initial]);

  if (items.length === 0) {
    return (
      <Card className="hover-lift border-dashed">
        <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10">
            <CalendarClock className="h-5 w-5 text-primary" />
          </div>
          <p className="text-sm font-medium">No upcoming deadlines</p>
          <p className="text-xs text-muted-foreground">
            Set deadlines on your applications to never miss a closing date.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-1 gap-1"
            onClick={() => setView("applications")}
          >
            <Plus className="h-3.5 w-3.5" /> Track applications
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="hover-lift overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CalendarClock className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-base">Upcoming Deadlines</CardTitle>
            <CardDescription className="text-xs">
              {items.length} application{items.length !== 1 ? "s" : ""} closing
              soon
            </CardDescription>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 gap-1 text-xs"
          onClick={() => setView("applications")}
        >
          View all <ChevronRight className="h-3 w-3" />
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="max-h-72">
          <div className="divide-y">
            {items.map((d) => {
              const days = daysUntil(d.deadline);
              const urgent = days <= 2;
              const soon = days <= 7 && days > 2;
              return (
                <button
                  key={d.id}
                  onClick={() => {
                    if (d.jobAnalysisId) {
                      setActiveJobId(d.jobAnalysisId);
                      setView("tailor");
                    } else {
                      setView("applications");
                    }
                  }}
                  className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/50"
                >
                  <div
                    className={cn(
                      "flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg text-center",
                      urgent
                        ? "bg-rose-100 text-rose-600 dark:bg-rose-950/40"
                        : soon
                          ? "bg-amber-100 text-amber-600 dark:bg-amber-950/40"
                          : "bg-primary/10 text-primary"
                    )}
                  >
                    <span className="text-base font-bold leading-none tabular-nums">
                      {days}
                    </span>
                    <span className="text-[9px] font-medium uppercase leading-none">
                      {days === 1 ? "day" : "days"}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {d.jobTitle || "Untitled role"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {d.company || "Unknown company"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {urgent && (
                      <Badge
                        variant="outline"
                        className="gap-1 border-0 bg-rose-100 text-[10px] text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Urgent
                      </Badge>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      {formatDate(d.deadline)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

function daysUntil(iso: string | null): number {
  if (!iso) return 0;
  const diff = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
