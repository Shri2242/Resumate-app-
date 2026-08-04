"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mail,
  Sparkles,
  Wand2,
  Copy,
  Download,
  Printer,
  RefreshCw,
  Loader2,
  Briefcase,
  Building2,
  FileText,
  Type,
  AlignLeft,
  Check,
  Zap,
  BookOpen,
  Minimize2,
  LayoutTemplate,
} from "lucide-react";
import { toast } from "sonner";
import { sanitizeFileName } from "@/lib/utils/file-name";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { useApp } from "@/lib/store";
import { api, ApiError } from "@/lib/api-client";
import type {
  CoverLetterTone,
  CoverLetterLength,
  UserSettings,
} from "@/types";

/* ------------------------------------------------------------------ */
/* Types & constants                                                   */
/* ------------------------------------------------------------------ */

type CoverLetterTemplate = "classic" | "modern" | "narrative" | "concise";

interface CoverLetterResponse {
  id: string;
  content: string;
  tone: CoverLetterTone;
  length: CoverLetterLength;
  template: CoverLetterTemplate;
}

interface JobMeta {
  id: string;
  jobTitle: string;
  company: string;
}

const TONES: { value: CoverLetterTone; label: string; description: string }[] = [
  {
    value: "professional",
    label: "Professional",
    description: "Formal, polished, business-appropriate.",
  },
  {
    value: "conversational",
    label: "Conversational",
    description: "Warm, approachable, easy to read.",
  },
  {
    value: "enthusiastic",
    label: "Enthusiastic",
    description: "Energetic, confident, high-impact.",
  },
];

const LENGTHS: {
  value: CoverLetterLength;
  label: string;
  hint: string;
  range: string;
}[] = [
  { value: "short", label: "Short", hint: "Punchy", range: "150–200 words" },
  { value: "medium", label: "Medium", hint: "Balanced", range: "250–350 words" },
  { value: "long", label: "Long", hint: "Detailed", range: "400–500 words" },
];

const TEMPLATES: {
  value: CoverLetterTemplate;
  label: string;
  description: string;
  icon: typeof FileText;
}[] = [
  {
    value: "classic",
    label: "Classic",
    description: "Traditional formal business letter format",
    icon: FileText,
  },
  {
    value: "modern",
    label: "Modern",
    description: "Punchy paragraphs with bullet achievements",
    icon: Zap,
  },
  {
    value: "narrative",
    label: "Narrative",
    description: "Storytelling arc with personal anecdote",
    icon: BookOpen,
  },
  {
    value: "concise",
    label: "Concise",
    description: "2-paragraph direct format, no fluff",
    icon: Minimize2,
  },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function countWords(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  return t.split(/\s+/).length;
}


/* ------------------------------------------------------------------ */
/* Main view                                                           */
/* ------------------------------------------------------------------ */

export function CoverLetterView() {
  const { activeJobId, setView } = useApp();

  const [job, setJob] = useState<JobMeta | null>(null);
  const [loadingJob, setLoadingJob] = useState(false);

  const [tone, setTone] = useState<CoverLetterTone>("professional");
  const [length, setLength] = useState<CoverLetterLength>("medium");
  const [template, setTemplate] =
    useState<CoverLetterTemplate>("classic");

  const [content, setContent] = useState("");
  const [letterId, setLetterId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const printRef = useRef<HTMLDivElement>(null);

  /* Load job + default settings on mount */
  const loadDefaults = useCallback(async () => {
    if (!activeJobId) return;
    setLoadingJob(true);
    try {
      const [jobRes, settingsRes] = await Promise.all([
        api<{ id: string; jobTitle: string; company: string }>(
          `/api/jobs/${activeJobId}`
        ),
        api<{ settings: UserSettings }>("/api/settings").catch(() => null),
      ]);
      setJob({
        id: jobRes.id,
        jobTitle: jobRes.jobTitle,
        company: jobRes.company,
      });
      if (settingsRes) {
        setTone(settingsRes.settings.coverLetterTone);
        setLength(settingsRes.settings.coverLetterLength);
      }
    } catch {
      toast.error("Could not load this job analysis.");
    } finally {
      setLoadingJob(false);
    }
  }, [activeJobId]);

  // Reset cover letter states synchronously when activeJobId changes
  useEffect(() => {
    setJob(null);
    setContent("");
    setLetterId(null);
  }, [activeJobId]);

  useEffect(() => {
    loadDefaults();
  }, [loadDefaults]);

  /* Generate */
  const handleGenerate = async () => {
    if (!activeJobId) return;
    setGenerating(true);
    try {
      const res = await api<CoverLetterResponse>("/api/tailor/cover-letter", {
        method: "POST",
        body: JSON.stringify({
          jobAnalysisId: activeJobId,
          tone,
          length,
          template,
        }),
      });
      setContent(res.content);
      setLetterId(res.id);
      toast.success("Cover letter generated!");
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? e.message
          : "Cover letter generation failed. Please try again.";
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  /* Copy */
  const handleCopy = async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      toast.success("Copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  /* Download .txt */
  const handleDownload = () => {
    if (!content) return;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CoverLetter_${
      sanitizeFileName(job?.company || "General")
    }.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("Cover letter downloaded.");
  };

  /* Print */
  const handlePrint = () => {
    if (!content) return;
    const w = window.open("", "_blank", "width=820,height=900");
    if (!w) {
      toast.error("Pop-up blocked. Please allow pop-ups to print.");
      return;
    }
    const escaped = content
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br />");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8" />
      <title>Cover Letter${job?.company ? ` — ${job.company}` : ""}</title>
      <style>
        @page { margin: 1in; }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: 'Inter', Georgia, serif; color: #0f172a; background: #fff; line-height: 1.7; font-size: 13pt; }
        .header { margin-bottom: 24px; }
        .header h1 { font-size: 18pt; margin: 0 0 4px; }
        .header .sub { color: #64748b; font-size: 11pt; }
        .body { white-space: pre-wrap; }
      </style>
    </head><body>
      <div class="header">
        <h1>${job?.jobTitle ? escapeHtml(job.jobTitle) : "Cover Letter"}</h1>
        ${job?.company ? `<div class="sub">${escapeHtml(job.company)}</div>` : ""}
      </div>
      <div class="body">${escaped}</div>
    </body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => {
      try {
        w.print();
      } catch {
        /* noop */
      }
    }, 350);
  };

  /* ---------- Empty state ---------- */
  if (!activeJobId) {
    return (
      <EmptyState
        title="No job selected"
        description="Analyze a job first to generate a cover letter tailored to its requirements and your profile."
        actionLabel="Go to Job Analysis"
        onAction={() => setView("analyze")}
      />
    );
  }

  /* ---------- Loading job ---------- */
  if (loadingJob && !job) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-16 md:px-6">
        <Card>
          <CardContent className="py-16">
            <div className="flex flex-col items-center justify-center text-center">
              <Loader2 className="size-8 animate-spin text-primary mb-4" />
              <p className="text-sm text-muted-foreground">Loading job…</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const words = countWords(content);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6">
      {/* Header */}
      <header className="mb-6">
        <div className="flex items-center gap-2 text-sm font-medium text-primary mb-2">
          <Mail className="size-4" />
          <span>Cover Letter</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
          {job?.jobTitle
            ? `Cover Letter for ${job.jobTitle}`
            : "Cover Letter"}
        </h1>
        {job?.company && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Building2 className="size-3.5" />
            {job.company}
          </p>
        )}
      </header>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Controls */}
        <div className="lg:col-span-2">
          <Card className="lg:sticky lg:top-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="size-4 text-primary" />
                Generation Settings
              </CardTitle>
              <CardDescription>
                Tune the tone and length, then generate.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Letter style / template */}
              <div className="animate-fade-in space-y-2">
                <Label className="flex items-center gap-1.5 text-sm">
                  <LayoutTemplate className="size-3.5 text-muted-foreground" />
                  Letter Style
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  {TEMPLATES.map((tpl) => {
                    const Icon = tpl.icon;
                    const selected = template === tpl.value;
                    return (
                      <button
                        key={tpl.value}
                        type="button"
                        onClick={() => setTemplate(tpl.value)}
                        aria-pressed={selected}
                        className={cn(
                          "hover-lift shadow-card group flex flex-col gap-2 rounded-lg border p-3 text-left transition-all",
                          selected
                            ? "border-primary bg-primary/5 ring-2 ring-primary"
                            : "border-border hover:border-primary/40 hover:bg-accent"
                        )}
                      >
                        <div
                          className={cn(
                            "flex size-8 items-center justify-center rounded-md transition-colors",
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-primary/10 text-primary group-hover:bg-primary/15"
                          )}
                        >
                          <Icon className="size-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold">
                            {tpl.label}
                          </div>
                          <div className="text-[11px] leading-snug text-muted-foreground">
                            {tpl.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tone */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-sm">
                  <Type className="size-3.5 text-muted-foreground" />
                  Tone
                </Label>
                <div className="grid gap-2">
                  {TONES.map((t) => (
                    <button
                      key={t.value}
                      onClick={() => setTone(t.value)}
                      className={cn(
                        "flex items-start gap-3 rounded-lg border p-3 text-left transition-all",
                        tone === t.value
                          ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                          : "hover:border-primary/40 hover:bg-accent"
                      )}
                    >
                      <div
                        className={cn(
                          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                          tone === t.value
                            ? "border-primary bg-primary"
                            : "border-muted-foreground/40"
                        )}
                      >
                        {tone === t.value && (
                          <Check className="size-2.5 text-primary-foreground" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{t.label}</div>
                        <div className="text-xs text-muted-foreground">
                          {t.description}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Length */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-sm">
                  <AlignLeft className="size-3.5 text-muted-foreground" />
                  Length
                </Label>
                <Select
                  value={length}
                  onValueChange={(v) => setLength(v as CoverLetterLength)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select length" />
                  </SelectTrigger>
                  <SelectContent>
                    {LENGTHS.map((l) => (
                      <SelectItem key={l.value} value={l.value}>
                        <span className="font-medium">{l.label}</span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {l.range}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {LENGTHS.find((l) => l.value === length)?.hint} — target{" "}
                  {LENGTHS.find((l) => l.value === length)?.range}
                </p>
              </div>

              <Separator />

              <Button
                className="w-full"
                size="lg"
                onClick={handleGenerate}
                disabled={generating}
              >
                {generating ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Generating…
                  </>
                ) : content ? (
                  <>
                    <RefreshCw className="size-4" />
                    Regenerate
                  </>
                ) : (
                  <>
                    <Wand2 className="size-4" />
                    Generate Cover Letter
                  </>
                )}
              </Button>

              {letterId && (
                <p className="text-center text-[11px] text-muted-foreground">
                  Saved · ID {letterId.slice(-8)}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Letter editor */}
        <div className="lg:col-span-3">
          <Card className="flex h-full flex-col">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="size-4 text-muted-foreground" />
                  Your Cover Letter
                </CardTitle>
                {content && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "font-normal",
                      words >= 100
                        ? "border-emerald-300 text-emerald-700 dark:text-emerald-400"
                        : "text-muted-foreground"
                    )}
                  >
                    {words} words
                  </Badge>
                )}
              </div>
              <CardDescription>
                {content
                  ? "Edit freely — your changes stay local until you copy or download."
                  : "Your generated letter will appear here."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              {content ? (
                <>
                  <Textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="min-h-[420px] flex-1 resize-y leading-relaxed"
                    placeholder="Your cover letter…"
                  />
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={handleCopy}>
                      {copied ? (
                        <>
                          <Check className="size-4 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="size-4" />
                          Copy to Clipboard
                        </>
                      )}
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleDownload}>
                      <Download className="size-4" />
                      Download .txt
                    </Button>
                    <Button variant="outline" size="sm" onClick={handlePrint}>
                      <Printer className="size-4" />
                      Print / PDF
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
                  <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-primary/10">
                    <Mail className="size-7 text-primary" />
                  </div>
                  <p className="text-sm font-medium">No letter yet</p>
                  <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                    Pick a tone and length, then click Generate to draft a
                    personalized cover letter.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Hidden print container (kept for future single-page print integration) */}
      <div ref={printRef} className="hidden" aria-hidden />
    </div>
  );
}

function Separator() {
  return <div className="h-px w-full bg-border" />;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ------------------------------------------------------------------ */
/* Empty state                                                         */
/* ------------------------------------------------------------------ */

function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 md:px-6">
      <Card>
        <CardContent className="py-16">
          <div className="flex flex-col items-center justify-center text-center">
            <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-primary/10">
              <Mail className="size-8 text-primary" />
            </div>
            <h2 className="text-xl font-semibold">{title}</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
            <Button className="mt-6" size="lg" onClick={onAction}>
              <Briefcase className="size-4" />
              {actionLabel}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
