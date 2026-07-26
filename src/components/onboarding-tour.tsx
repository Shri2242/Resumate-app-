"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  ChevronRight,
  ChevronLeft,
  X,
  Sparkles,
  Target,
  FileText,
  Wand2,
  Mail,
  Download,
  Check,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

interface TourStep {
  title: string;
  description: string;
  icon: React.ReactNode;
  highlight?: string; // CSS selector to highlight
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "Welcome to Resumate!",
    description:
      "Your AI-powered career companion. Let's take a quick tour of the key features. You can dismiss this anytime and explore on your own.",
    icon: <Sparkles className="h-6 w-6" />,
  },
  {
    title: "Build your Master Resume",
    description:
      "Upload your existing resume or build one from scratch. This structured profile is the single source of truth — every tailored version is generated from it.",
    icon: <FileText className="h-6 w-6" />,
  },
  {
    title: "Analyze any Job",
    description:
      "Paste a job description and get an instant ATS match score with keyword gaps, category breakdowns, and actionable suggestions — all in seconds.",
    icon: <Target className="h-6 w-6" />,
  },
  {
    title: "AI-Powered Tailoring",
    description:
      "Generate a tailored resume for any job with full transparency. Every change is highlighted and reviewable — accept or reject individual edits.",
    icon: <Wand2 className="h-6 w-6" />,
  },
  {
    title: "Cover Letters",
    description:
      "Generate personalized cover letters in 4 styles (Classic, Modern, Narrative, Concise) with adjustable tone and length. Edit freely before export.",
    icon: <Mail className="h-6 w-6" />,
  },
  {
    title: "Export & Track",
    description:
      "Export ATS-friendly PDF and DOCX files. Track all your applications, set deadlines, and view statistics — all in one place.",
    icon: <Download className="h-6 w-6" />,
  },
  {
    title: "You're all set!",
    description:
      "Press Cmd+K (or Ctrl+K) anytime to open the command palette. Use 'g + key' shortcuts to navigate fast. Your data is private and never shared.",
    icon: <Check className="h-6 w-6" />,
  },
];

const STORAGE_KEY = "resumate-tour-completed";

export function OnboardingTour() {
  const { setView } = useApp();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  // Check if tour should be shown (first-time users only)
  useEffect(() => {
    try {
      const completed = localStorage.getItem(STORAGE_KEY);
      if (!completed) {
        // Small delay to let the app shell render
        const timer = setTimeout(() => setOpen(true), 1500);
        return () => clearTimeout(timer);
      }
    } catch {
      // localStorage not available
    }
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch {
      // ignore
    }
  }, []);

  const next = useCallback(() => {
    if (step < TOUR_STEPS.length - 1) {
      setStep((s) => s + 1);
    } else {
      close();
    }
  }, [step, close]);

  const prev = useCallback(() => {
    if (step > 0) setStep((s) => s - 1);
  }, [step]);

  const skip = useCallback(() => {
    close();
  }, [close]);

  const current = TOUR_STEPS[step];
  const isLast = step === TOUR_STEPS.length - 1;
  const isFirst = step === 0;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && skip()}>
      <DialogContent className="max-w-md overflow-hidden p-0 sm:max-w-md" showCloseButton={false}>
        <DialogTitle className="sr-only">Welcome tour</DialogTitle>
        <DialogDescription className="sr-only">
          Interactive walkthrough of Resumate features
        </DialogDescription>

        {/* Close button */}
        <button
          onClick={skip}
          className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Skip tour"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Progress bar */}
        <div className="h-1 w-full bg-muted">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${((step + 1) / TOUR_STEPS.length) * 100}%` }}
          />
        </div>

        {/* Content */}
        <div className="animate-fade-in p-6">
          {/* Icon */}
          <div className="mb-4 flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-soft">
              {current.icon}
            </div>
          </div>

          {/* Step indicator */}
          <div className="mb-2 text-center">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Step {step + 1} of {TOUR_STEPS.length}
            </span>
          </div>

          {/* Title */}
          <h2 className="mb-2 text-center text-xl font-bold tracking-tight">
            {current.title}
          </h2>

          {/* Description */}
          <p className="mb-6 text-center text-sm text-muted-foreground">
            {current.description}
          </p>

          {/* Dot indicators */}
          <div className="mb-6 flex justify-center gap-1.5">
            {TOUR_STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  i === step
                    ? "w-6 bg-primary"
                    : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/50"
                )}
                aria-label={`Go to step ${i + 1}`}
              />
            ))}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2">
            {!isFirst ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={prev}
                className="gap-1"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={skip}
                className="text-muted-foreground"
              >
                Skip tour
              </Button>
            )}

            <Button
              onClick={next}
              className="gap-1 shadow-primary"
              size="sm"
            >
              {isLast ? (
                <>
                  <Check className="h-4 w-4" />
                  Get started
                </>
              ) : (
                <>
                  Next
                  <ChevronRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
