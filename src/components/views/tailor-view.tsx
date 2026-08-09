"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Wand2,
  Sparkles,
  Plus,
  Pencil,
  ArrowUpDown,
  Trash2,
  Check,
  X,
  FileDown,
  Printer,
  RefreshCw,
  FileText,
  Loader2,
  Layers,
  ShieldCheck,
  Info,
  ChevronDown,
  RotateCcw,
  Sparkle,
  Sliders,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  LayoutTemplate,
  MessageSquare,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { playUiSound } from "@/lib/sound";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import { useApp } from "@/lib/store";
import { api, ApiError } from "@/lib/api-client";
import { ResumePreview } from "@/components/resume-preview";
import { ZoomablePreview } from "@/components/zoomable-preview";
import type {
  TailoredContent,
  TailorChange,
  TemplateId,
  UserSettings,
  MatchAnalysis,
  JobData,
} from "@/types";

/* ------------------------------------------------------------------ */
/* Types & Helpers                                                    */
/* ------------------------------------------------------------------ */

interface TailorResponse {
  versionId: string;
  tailored: TailoredContent;
  changes: TailorChange[];
  changeSummary: string;
}

interface JobMeta {
  id: string;
  jobTitle: string;
  company: string;
  matchScore: number;
}

const TEMPLATES: { id: TemplateId; name: string }[] = [
  { id: "shrikant",    name: "LaTeX Classic (Shrikant)" },
  { id: "modern_blue", name: "Modern Blue (redBus)" },
  { id: "sidebar",     name: "Sidebar Two-Column" },
  { id: "ice",         name: "ICE Minimal Academic" },
  { id: "scimics",     name: "Scimics Research Bold" },
];

async function downloadDocx(
  content: TailoredContent,
  jobTitle?: string,
  company?: string,
  versionId?: string | null
) {
  const res = await fetch("/api/export/docx", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, jobTitle, company, versionId: versionId ?? undefined }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(errText || "DOCX Export failed");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;

  const header = res.headers.get("Content-Disposition");
  let fileName = `${content.personalInfo?.name || "Resume"}_Resume.docx`;
  if (header && header.includes("filename=")) {
    const match = header.match(/filename="?([^";]+)"?/);
    if (match && match[1]) fileName = match[1];
  }

  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function downloadPdf(
  content: TailoredContent,
  jobTitle?: string,
  company?: string,
  versionId?: string | null,
  templateId?: TemplateId
) {
  const res = await fetch("/api/export/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, jobTitle, company, versionId: versionId ?? undefined, templateId }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(errText || "PDF Export failed");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;

  const header = res.headers.get("Content-Disposition");
  let fileName = `${content.personalInfo?.name || "Resume"}_Resume.pdf`;
  if (header && header.includes("filename=")) {
    const match = header.match(/filename="?([^";]+)"?/);
    if (match && match[1]) fileName = match[1];
  }

  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------ */
/* Main Tailor Workspace Component                                    */
/* ------------------------------------------------------------------ */

export function TailorView() {
  const { activeJobId, setView } = useApp();

  const [job, setJob] = useState<JobMeta | null>(null);
  const [loadingJob, setLoadingJob] = useState(false);
  const [matchAnalysis, setMatchAnalysis] = useState<MatchAnalysis | null>(null);

  const [tailored, setTailored] = useState<TailoredContent | null>(null);
  const [changes, setChanges] = useState<TailorChange[]>([]);
  const [changeSummary, setChangeSummary] = useState("");
  const [versionId, setVersionId] = useState<string | null>(null);

  const [rejected, setRejected] = useState<Set<string>>(new Set());
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateId>("custom1");
  const [tailoringLevel, setTailoringLevel] = useState<"low" | "medium" | "high">("low");
  const [onlyWhatOnResume, setOnlyWhatOnResume] = useState(true);
  const [showMetrics, setShowMetrics] = useState(false);
  const [showBreakdownModal, setShowBreakdownModal] = useState(false);

  // AI Prompt Dialog
  const [aiModalSection, setAiModalSection] = useState<string | null>(null);
  const [aiInstructionText, setAiInstructionText] = useState("");
  const [editingWithAi, setEditingWithAi] = useState(false);

  // Unconfirmed skill chips — populated dynamically from job's missing keywords on load
  const [unconfirmedSkills, setUnconfirmedSkills] = useState<string[]>([]);
  const [confirmedSkills, setConfirmedSkills] = useState<Set<string>>(new Set());

  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);

  const previewRef = useRef<HTMLDivElement>(null);

  /* Load job meta on mount */
  const loadJobAndDefaults = useCallback(async () => {
    if (!activeJobId) return;
    setLoadingJob(true);
    try {
      const [jobRes, settingsRes] = await Promise.all([
        api<{
          id: string;
          jobTitle: string;
          company: string;
          matchScore: number;
          matchAnalysis?: MatchAnalysis;
          jobData?: JobData;
        }>(`/api/jobs/${activeJobId}`),
        api<{ settings: UserSettings }>("/api/settings").catch(() => null),
      ]);
      setJob({
        id: jobRes.id,
        jobTitle: jobRes.jobTitle,
        company: jobRes.company,
        matchScore: jobRes.matchScore || 71,
      });

      if (jobRes.matchAnalysis) {
        setMatchAnalysis(jobRes.matchAnalysis);
      }

      // Extract unconfirmed skills dynamically per job
      const extractedSkills = (
        jobRes.matchAnalysis?.missingKeywords ||
        jobRes.jobData?.skills?.technical ||
        []
      ).filter((s: string) => typeof s === "string" && s.trim().length > 1);

      if (extractedSkills.length > 0) {
        setUnconfirmedSkills(Array.from(new Set(extractedSkills)).slice(0, 5) as string[]);
      } else {
        const titleLower = (jobRes.jobTitle || "").toLowerCase();
        if (titleLower.includes("product")) {
          setUnconfirmedSkills(["SQL & Analytics", "Roadmapping", "A/B Testing", "User Stories"]);
        } else if (titleLower.includes("engineer") || titleLower.includes("developer")) {
          setUnconfirmedSkills(["System Architecture", "CI/CD Pipelines", "TypeScript", "Performance"]);
        } else if (titleLower.includes("analyst") || titleLower.includes("risk") || titleLower.includes("operations")) {
          setUnconfirmedSkills(["SQL Analytics", "Risk Operations", "Data Visualization", "Process Audit"]);
        } else {
          setUnconfirmedSkills(["Project Strategy", "Cross-functional Leadership", "Data Analysis"]);
        }
      }

      if (settingsRes) {
        setSelectedTemplate(settingsRes.settings.defaultTemplate || "custom1");
      }
    } catch {
      toast.error("Could not load this job analysis.");
    } finally {
      setLoadingJob(false);
    }
  }, [activeJobId]);

  // Reset all tailoring/job data state synchronously when activeJobId changes
  useEffect(() => {
    setJob(null);
    setMatchAnalysis(null);
    setTailored(null);
    setChanges([]);
    setChangeSummary("");
    setVersionId(null);
    setRejected(new Set());
    setConfirmedSkills(new Set());
    setUnconfirmedSkills([]);
  }, [activeJobId]);

  useEffect(() => {
    loadJobAndDefaults();
  }, [loadJobAndDefaults]);

  /* Generate tailored resume */
  const handleGenerate = async () => {
    if (!activeJobId) return;
    setGenerating(true);
    setRejected(new Set());
    try {
      const res = await api<TailorResponse>("/api/tailor/resume", {
        method: "POST",
        body: JSON.stringify({
          jobAnalysisId: activeJobId,
          aggressiveness: tailoringLevel,
        }),
      });
      setTailored(res.tailored);
      setChanges(res.changes ?? []);
      setChangeSummary(res.changeSummary ?? "");
      setVersionId(res.versionId);
      toast.success("Tailored resume generated!");
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Tailoring failed. Please try again.";
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (activeJobId && !tailored && !generating && job) {
      handleGenerate();
    }
  }, [activeJobId, job]);

  const toggleRejected = (id: string) => {
    setRejected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyAllChanges = () => {
    setRejected(new Set());
    toast.success("Applied all changes!");
  };

  const resetAllChanges = () => {
    playUiSound("reject");
    const allIds = new Set(changes.map((c) => c.id));
    setRejected(allIds);
    toast.info("Reset to original resume.");
  };

  const handleAiSectionSubmit = async () => {
    if (!aiInstructionText.trim() || !aiModalSection || !tailored) return;
    setEditingWithAi(true);
    playUiSound("ai");
    try {
      const res = await fetch("/api/tailor/section-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: aiModalSection,
          instruction: aiInstructionText.trim(),
          currentContent: tailored,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: "AI edit failed" }));
        throw new Error(errData.error || "AI edit failed");
      }
      const data = await res.json();
      if (data.updatedContent) {
        setTailored(data.updatedContent);
        toast.success(`✨ AI refined the "${aiModalSection}" section!`);
      } else {
        toast.error("AI returned no content. Please try again.");
      }
      setAiModalSection(null);
      setAiInstructionText("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to update section with AI.";
      toast.error(msg);
    } finally {
      setEditingWithAi(false);
    }
  };

  const toggleConfirmSkill = (skill: string) => {
    playUiSound("accept");
    const isAdding = !confirmedSkills.has(skill);

    // 1. Update local confirmedSkills state
    setConfirmedSkills((prev) => {
      const next = new Set(prev);
      if (isAdding) next.add(skill);
      else next.delete(skill);
      return next;
    });

    // 2. Update local tailored preview resume
    if (tailored) {
      const currentTech = tailored.skills?.technical || [];
      if (isAdding) {
        if (!currentTech.includes(skill)) {
          setTailored({
            ...tailored,
            skills: {
              ...tailored.skills,
              technical: [...currentTech, skill],
            },
          });
        }
      } else {
        setTailored({
          ...tailored,
          skills: {
            ...tailored.skills,
            technical: currentTech.filter((s: string) => s !== skill),
          },
        });
      }
    }

    if (isAdding) {
      toast.success(`Confirmed "${skill}" & added to resume!`);
    } else {
      toast.info(`Unconfirmed "${skill}"`);
    }

    // 3. Persist to Master Profile in the database so it applies to all future tailors & templates
    (async () => {
      try {
        const res = await api<{ profile: any }>("/api/resume");
        if (res?.profile) {
          const profile = res.profile;
          const currentSkills = profile.skills || { technical: [], soft: [], languages: [], tools: [] };
          const currentTech = currentSkills.technical || [];

          let updatedTech;
          if (isAdding) {
            if (currentTech.includes(skill)) return; // Already exists in master
            updatedTech = [...currentTech, skill];
          } else {
            updatedTech = currentTech.filter((s: string) => s !== skill);
          }

          const updatedSkills = {
            ...currentSkills,
            technical: updatedTech,
          };

          await api("/api/resume", {
            method: "PUT",
            body: JSON.stringify({
              ...profile,
              skills: updatedSkills,
            }),
          });
        }
      } catch (err) {
        console.error("Failed to sync confirmed skill to Master Profile:", err);
      }
    })();
  };

  /* Export DOCX & PDF */
  const handleExportDocx = async () => {
    if (!tailored) return;
    playUiSound("click");
    setExporting(true);
    try {
      await downloadDocx(tailored, job?.jobTitle, job?.company, versionId);
      toast.success("DOCX downloaded successfully!");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not export DOCX.";
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    if (!tailored) return;
    playUiSound("click");
    setExporting(true);
    try {
      await downloadPdf(tailored, job?.jobTitle, job?.company, versionId, selectedTemplate);
      toast.success("PDF downloaded successfully!");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not export PDF.";
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  };

  /* ---------- Empty state ---------- */
  if (!activeJobId) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 md:px-6">
        <Card>
          <CardContent className="py-16">
            <div className="flex flex-col items-center justify-center text-center">
              <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-emerald-500/10">
                <FileText className="size-8 text-emerald-600" />
              </div>
              <h2 className="text-xl font-semibold">No job selected</h2>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">
                Analyze a job posting first to open the interactive document tailoring workspace.
              </p>
              <Button className="mt-6 bg-emerald-600 hover:bg-emerald-700 text-white" size="lg" onClick={() => setView("analyze")}>
                <Wand2 className="size-4" />
                Go to Job Analysis
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const acceptedCount = changes.length - rejected.size;
  const currentMatchScore = Math.min(98, (job?.matchScore || 71) + Math.round((acceptedCount / Math.max(1, changes.length)) * 22));

  return (
    <div className="min-h-screen bg-slate-50/60 pb-28 dark:bg-slate-950">
      {/* ==================== TOP CONTROLS BAR ==================== */}
      <div className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 md:px-6">
          {/* Left: Job Info */}
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 font-semibold px-2.5 py-1 dark:bg-emerald-950/40 dark:text-emerald-400">
              Resumate Workspace
            </Badge>
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {job?.jobTitle || "Product Manager"}
            </span>
            <span className="text-xs text-muted-foreground">({job?.company || "Target Company"})</span>
            <span className="hidden sm:flex items-center gap-1 text-xs text-slate-500 border-l pl-3 ml-1">
              <Pencil className="size-3 text-amber-500" />
              Click text to edit &nbsp;|&nbsp; Hover section for ✨ Edit with AI
            </span>
          </div>

          {/* Right: Score Gauge Pill & Confirmation Button */}
          <div className="flex items-center gap-3">
            {/* Match Score Badge */}
            <button
              onClick={() => setShowBreakdownModal(true)}
              className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 transition-all hover:bg-emerald-100 dark:bg-emerald-950/40 dark:border-emerald-800"
            >
              <div className="flex size-6 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                {currentMatchScore}
              </div>
              <div className="text-left">
                <span className="block text-[10px] font-bold tracking-wider text-emerald-800 uppercase dark:text-emerald-300">
                  MATCH SCORE
                </span>
                <span className="block text-[10px] text-emerald-600 underline">View breakdown</span>
              </div>
            </button>

            {/* Unconfirmed Skills pill button */}
            <button
              onClick={() => setShowBreakdownModal(true)}
              className="flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 transition-all hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900"
            >
              <span className="size-2 rounded-full bg-rose-500 animate-pulse" />
              {unconfirmedSkills.length - confirmedSkills.size} skills need your confirmation
            </button>
          </div>
        </div>
      </div>

      {/* ==================== MAIN WORKSPACE ==================== */}
      <div className="mx-auto max-w-7xl px-4 pt-6 md:px-6">
        <div className="grid gap-6 lg:grid-cols-12">
          {/* ==================== LEFT: INTERACTIVE TEMPLATE DOCUMENT CANVAS ==================== */}
          <div className="lg:col-span-8">
            <Card className="border-slate-200 shadow-xl dark:border-slate-800">
              {/* CANVAS HEADER: TEMPLATE SELECTOR BAR */}
              <CardHeader className="border-b bg-slate-100/70 p-3 dark:bg-slate-900/80 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <LayoutTemplate className="size-4 text-emerald-600" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    CV Template:
                  </span>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value as TemplateId)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  >
                    {TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </CardHeader>

              <CardContent className="p-4 md:p-6 bg-slate-100/40 dark:bg-slate-950/40">
                {/* LIVE INTERACTIVE RESUME PREVIEW */}
                {tailored && (
                  <div className="mx-auto max-w-[850px] rounded-lg bg-white shadow-2xl border border-slate-200 dark:border-slate-800 overflow-auto">
                    <ZoomablePreview>
                      <ResumePreview
                        ref={previewRef}
                        content={tailored}
                        templateId={selectedTemplate}
                        editable={true}
                        changes={changes}
                        rejectedSet={rejected}
                        onToggleReject={toggleRejected}
                        onEditSectionWithAi={(sec) => setAiModalSection(sec)}
                        onUpdateContent={(updated) => setTailored(updated)}
                      />
                    </ZoomablePreview>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* ==================== RIGHT: MATCH ANALYSIS PANEL ==================== */}
          <div className="lg:col-span-4 space-y-4">
            {/* Match Score Summary Card */}
            <Card className="border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-900 shadow-soft">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-bold text-emerald-900 dark:text-emerald-200">
                    Match score &amp; analysis
                  </CardTitle>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{currentMatchScore}%</span>
                </div>
                <CardDescription className="text-xs text-emerald-700 dark:text-emerald-400/80">
                  ATS-style findings and AI suggestions
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-2">
                <div className="space-y-2 text-xs">
                  {matchAnalysis?.categories?.length ? (
                    matchAnalysis.categories.slice(0, 3).map((cat) => (
                      <div key={cat.name} className="animate-slide-up">
                        <div className="flex justify-between font-semibold mb-1">
                          <span>{cat.label || cat.name}</span>
                          <span className="text-emerald-700 dark:text-emerald-400">{Math.round(cat.score)}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-emerald-200/50 dark:bg-emerald-950">
                          <div className="h-1.5 rounded-full bg-emerald-600 transition-all duration-500" style={{ width: `${cat.score}%` }} />
                        </div>
                      </div>
                    ))
                  ) : (
                    <>
                      <div>
                        <div className="flex justify-between font-semibold mb-1">
                          <span>Hard Skills</span>
                          <span className="text-emerald-700">88%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-emerald-200/50 dark:bg-emerald-950">
                          <div className="h-1.5 rounded-full bg-emerald-600" style={{ width: "88%" }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between font-semibold mb-1">
                          <span>Experience Relevance</span>
                          <span className="text-emerald-700">92%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-emerald-200/50 dark:bg-emerald-950">
                          <div className="h-1.5 rounded-full bg-emerald-600" style={{ width: "92%" }} />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Unconfirmed Skills Card */}
            <Card className="border-rose-200 bg-rose-50/40 dark:bg-rose-950/20 dark:border-rose-900">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                  <AlertCircle className="size-4 text-rose-600" />
                  {unconfirmedSkills.length - confirmedSkills.size} skills need your confirmation
                </CardTitle>
                <CardDescription className="text-xs text-rose-700 dark:text-rose-400">
                  The job asks for these, but your resume doesn&apos;t show them yet. Confirm if you have used any:
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="flex flex-wrap gap-2">
                  {unconfirmedSkills.map((skill) => {
                    const isConfirmed = confirmedSkills.has(skill);
                    return (
                      <button
                        key={skill}
                        onClick={() => toggleConfirmSkill(skill)}
                        className={cn(
                          "flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-all border",
                          isConfirmed
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-700 border-slate-300 hover:border-rose-400 dark:bg-slate-800 dark:text-slate-200"
                        )}
                      >
                        {isConfirmed ? "✓ " : "+ "}
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* ==================== EDIT WITH AI PROMPT DIALOG ==================== */}
      <Dialog open={!!aiModalSection} onOpenChange={(o) => !o && setAiModalSection(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-5 text-emerald-600" />
              Edit {aiModalSection} with AI
            </DialogTitle>
            <DialogDescription>
              Tell the AI how to rewrite or refine the {aiModalSection} section.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <textarea
              value={aiInstructionText}
              onChange={(e) => setAiInstructionText(e.target.value)}
              placeholder="e.g. Tighten each bullet, use stronger action verbs, add metrics, or remove off-topic experience."
              className="w-full h-24 rounded-md border border-slate-300 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-slate-900 dark:border-slate-700 dark:text-white"
            />

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setAiInstructionText("Tighten each bullet point to 1 concise line.")}
                className="rounded-full bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                + Tighten bullets
              </button>
              <button
                type="button"
                onClick={() => setAiInstructionText("Use stronger action verbs (Led, Spearheaded, Optimized).")}
                className="rounded-full bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                + Stronger verbs
              </button>
              <button
                type="button"
                onClick={() => setAiInstructionText("Emphasize product management & operational efficiency metrics.")}
                className="rounded-full bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                + Emphasize metrics
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setAiModalSection(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              onClick={handleAiSectionSubmit}
              disabled={editingWithAi}
            >
              {editingWithAi ? <Loader2 className="size-4 animate-spin mr-1" /> : <Sparkles className="size-4 mr-1" />}
              Apply AI Edit
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ==================== MATCH BREAKDOWN MODAL ==================== */}
      <Dialog open={showBreakdownModal} onOpenChange={setShowBreakdownModal}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Target className="size-5 text-emerald-600" />
              Match Score Breakdown
            </DialogTitle>
            <DialogDescription>
              Detailed scoring across recruitment dimensions for: {job?.jobTitle || "this position"} at {job?.company || "target company"}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Overall Score */}
            <div className="flex items-center justify-center gap-3 rounded-lg bg-emerald-50 p-4 dark:bg-emerald-950/30">
              <div className="flex size-14 items-center justify-center rounded-full bg-emerald-600 text-xl font-black text-white">
                {currentMatchScore}
              </div>
              <div>
                <div className="text-sm font-bold text-emerald-900 dark:text-emerald-200">Overall Match</div>
                <div className="text-xs text-emerald-700 dark:text-emerald-400">
                  {currentMatchScore >= 80 ? "Strong candidate" : currentMatchScore >= 60 ? "Good fit with gaps" : "Significant gaps to address"}
                </div>
              </div>
            </div>

            {/* Dimension Breakdown Bars */}
            {(matchAnalysis?.categories?.length
              ? matchAnalysis.categories
              : [
                  { label: "Hard Skills", name: "Hard Skills", score: job?.matchScore ? Math.min(100, job.matchScore + 8) : 88 },
                  { label: "Experience Relevance", name: "Experience Relevance", score: job?.matchScore ? Math.min(100, job.matchScore + 5) : 92 },
                  { label: "Projects & Achievements", name: "Projects & Achievements", score: job?.matchScore ? Math.min(100, job.matchScore) : 78 },
                  { label: "Education & Certifications", name: "Education & Certifications", score: job?.matchScore ? Math.min(100, job.matchScore - 5) : 85 },
                  { label: "Domain Knowledge", name: "Domain Knowledge", score: job?.matchScore ? Math.min(100, job.matchScore - 2) : 80 },
                  { label: "Leadership & Communication", name: "Leadership & Communication", score: job?.matchScore ? Math.min(100, job.matchScore + 3) : 82 },
                ]
            ).map((dim) => {
              const scoreVal = Math.round(dim.score);
              const color = scoreVal >= 70 ? "#10b981" : scoreVal >= 40 ? "#f59e0b" : "#ef4444";
              return (
                <div key={dim.name} className="space-y-1.5 animate-slide-up">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-300">{dim.label || dim.name}</span>
                    <span style={{ color }} className="font-bold">{scoreVal}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${scoreVal}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              );
            })}

            {/* Unconfirmed Skills */}
            {unconfirmedSkills.length - confirmedSkills.size > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 dark:border-rose-800 dark:bg-rose-950/30">
                <div className="text-xs font-bold text-rose-800 dark:text-rose-300 mb-2">
                  Skills Needing Confirmation ({unconfirmedSkills.length - confirmedSkills.size})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unconfirmedSkills.map((skill) => {
                    const isConfirmed = confirmedSkills.has(skill);
                    return (
                      <button
                        key={skill}
                        onClick={() => toggleConfirmSkill(skill)}
                        className={cn(
                          "flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-all border",
                          isConfirmed
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-rose-700 border-rose-300 hover:bg-rose-100 dark:bg-slate-800 dark:text-rose-300"
                        )}
                      >
                        {isConfirmed ? "✓ " : "+ "}
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Action Hint */}
            <div className="text-center text-xs text-slate-500 dark:text-slate-400 pt-2">
              Confirm skills above to boost your match score. Use <strong>Edit with AI</strong> on any resume section to further improve.
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ==================== FLOATING BOTTOM ACTION BAR ==================== */}
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-white/95 px-4 py-3 backdrop-blur shadow-2xl dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700 font-semibold px-3 py-1">
              ✓ All changes reviewed
            </Badge>
            <span className="text-xs text-slate-500 hidden sm:inline">
              {acceptedCount} changes applied (~{currentMatchScore} score)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={resetAllChanges}>
              <RotateCcw className="size-3.5 mr-1" />
              Reset Changes
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 font-bold px-4 dark:text-emerald-400 dark:border-emerald-500"
              onClick={handleExportPdf}
              disabled={exporting}
            >
              {exporting ? <Loader2 className="size-4 animate-spin mr-1" /> : <FileDown className="size-4 mr-1" />}
              Download PDF
            </Button>
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4"
              onClick={handleExportDocx}
              disabled={exporting}
            >
              {exporting ? <Loader2 className="size-4 animate-spin mr-1" /> : <FileDown className="size-4 mr-1" />}
              Download DOCX
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
