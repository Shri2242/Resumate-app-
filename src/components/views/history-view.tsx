"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownUp,
  Calendar,
  Check,
  ChevronDown,
  Columns2,
  Download,
  Eye,
  GitCompare,
  Loader2,
  Plus,
  Search,
  Star,
  StickyNote,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ResumePreview } from "@/components/resume-preview";
import { ZoomablePreview } from "@/components/zoomable-preview";
import type {
  Skills,
  TailorChange,
  TailoredContent,
  TemplateId,
} from "@/types";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";

interface VersionListItem {
  id: string;
  jobTitle: string;
  company: string;
  templateId: TemplateId;
  matchScore: number;
  createdAt: string;
  jobAnalysisId: string | null;
  starred: boolean;
  tags: string[];
  notes: string;
}

interface VersionDetail {
  id: string;
  jobTitle: string;
  company: string;
  templateId: TemplateId;
  matchScore: number;
  createdAt: string;
  tailoredContent: TailoredContent;
  changeSummary: TailorChange[];
  jobAnalysisId: string | null;
}

interface CompareVersion {
  id: string;
  jobTitle: string;
  company: string;
  templateId: TemplateId;
  matchScore: number;
  createdAt: string;
  tailoredContent: TailoredContent;
}

interface CompareResult {
  a: CompareVersion;
  b: CompareVersion;
}

interface DiffChange {
  id: string;
  section: string;
  type: "added" | "removed" | "modified" | "reordered";
  description: string;
}

interface DiffResult {
  master: {
    personalInfo: Record<string, unknown>;
    summary: string;
    experiences: Array<Record<string, unknown>>;
    education: Array<Record<string, unknown>>;
    projects: Array<Record<string, unknown>>;
    skills: Record<string, string[]>;
    certifications: Array<Record<string, unknown>>;
    awards: Array<Record<string, unknown>>;
  };
  tailored: {
    personalInfo: Record<string, unknown>;
    summary: string;
    experiences: Array<Record<string, unknown>>;
    education: Array<Record<string, unknown>>;
    projects: Array<Record<string, unknown>>;
    skills: Record<string, string[]>;
    certifications: Array<Record<string, unknown>>;
    awards: Array<Record<string, unknown>>;
  };
  changes: DiffChange[];
  version: {
    id: string;
    jobTitle: string;
    company: string;
    templateId: string;
    matchScore: number;
    createdAt: string;
  };
}

type SortKey = "date-desc" | "date-asc" | "score-desc" | "score-asc";

function matchScoreBadge(score: number) {
  let cls = "bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-400";
  if (score >= 85)
    cls = "bg-green-500/10 text-green-700 border-green-500/30 dark:text-green-400";
  else if (score >= 70)
    cls = "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-400";
  else if (score >= 50)
    cls = "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400";
  return (
    <Badge variant="outline" className={`px-2 py-0.5 font-mono ${cls}`}>
      {score}%
    </Badge>
  );
}

function templateLabel(id: TemplateId): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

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

function countSkills(skills?: Skills): number {
  if (!skills) return 0;
  return (
    (skills.technical?.length ?? 0) +
    (skills.soft?.length ?? 0) +
    (skills.languages?.length ?? 0) +
    (skills.tools?.length ?? 0)
  );
}

// Tag palette — cycled by string hash so the same tag always gets the same color.
const TAG_COLORS = [
  "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  "bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300",
  "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
];

function tagColor(tag: string) {
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) | 0;
  return TAG_COLORS[Math.abs(h) % TAG_COLORS.length];
}

const MAX_TAGS = 5;
const MAX_TAG_LEN = 20;
const MAX_NOTES_LEN = 2000;

export function HistoryView() {
  const { setView, setActiveJobId } = useApp();

  const [items, setItems] = useState<VersionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("date-desc");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewDetail, setPreviewDetail] = useState<VersionDetail | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Diff vs master state
  const [diffId, setDiffId] = useState<string | null>(null);
  const [diffData, setDiffData] = useState<DiffResult | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Compare mode state
  const [compareMode, setCompareMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [compareDialogOpen, setCompareDialogOpen] = useState(false);
  const [compareData, setCompareData] = useState<CompareResult | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  // Star / tag / notes state
  const [starredOnly, setStarredOnly] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [tagInputId, setTagInputId] = useState<string | null>(null);
  const [tagInputValue, setTagInputValue] = useState("");
  const [notesId, setNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [notesSaving, setNotesSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ items: VersionListItem[] }>(
        "/api/history/versions"
      );
      // Normalize so the rest of the component can assume non-null fields.
      setItems(
        (res.items ?? []).map((v) => ({
          ...v,
          starred: !!v.starred,
          tags: Array.isArray(v.tags) ? v.tags : [],
          notes: typeof v.notes === "string" ? v.notes : "",
        }))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Fetch full version on preview open
  useEffect(() => {
    if (!previewId) {
      setPreviewDetail(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setPreviewLoading(true);
      try {
        const res = await api<VersionDetail>(
          `/api/history/versions/${previewId}`
        );
        if (!cancelled) setPreviewDetail(res);
      } catch (err) {
        if (!cancelled)
          toast.error(
            err instanceof Error ? err.message : "Failed to load version"
          );
        if (!cancelled) setPreviewId(null);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [previewId]);

  // Fetch diff on diff dialog open
  useEffect(() => {
    if (!diffId) {
      setDiffData(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setDiffLoading(true);
      try {
        const res = await api<DiffResult>(`/api/history/versions/${diffId}/diff`);
        if (!cancelled) setDiffData(res);
      } catch (err) {
        if (!cancelled)
          toast.error(
            err instanceof Error ? err.message : "Failed to load diff"
          );
        if (!cancelled) setDiffId(null);
      } finally {
        if (!cancelled) setDiffLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [diffId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let arr = items;
    if (starredOnly) arr = arr.filter((v) => v.starred);
    if (activeTag) arr = arr.filter((v) => v.tags?.includes(activeTag));
    if (q) {
      arr = arr.filter(
        (v) =>
          v.jobTitle?.toLowerCase().includes(q) ||
          v.company?.toLowerCase().includes(q) ||
          (v.tags ?? []).some((t) => t.toLowerCase().includes(q)) ||
          (v.notes ?? "").toLowerCase().includes(q)
      );
    }
    arr = [...arr].sort((a, b) => {
      // Starred versions always float to the top (mirrors server default order).
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      switch (sort) {
        case "date-asc":
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        case "score-desc":
          return b.matchScore - a.matchScore;
        case "score-asc":
          return a.matchScore - b.matchScore;
        case "date-desc":
        default:
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
      }
    });
    return arr;
  }, [items, search, sort, starredOnly, activeTag]);

  // Distinct tag list across all versions, sorted by frequency (desc).
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of items) {
      for (const t of v.tags ?? []) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.keys()).sort(
      (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)
    );
  }, [items]);

  const patchTag = useCallback(
    async (
      id: string,
      patch: { starred?: boolean; tags?: string[]; notes?: string }
    ): Promise<boolean> => {
      try {
        await api(`/api/history/versions/${id}/tag`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        });
        return true;
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to update version"
        );
        return false;
      }
    },
    []
  );

  async function toggleStar(v: VersionListItem) {
    const prev = v.starred;
    setItems((cur) =>
      cur.map((x) => (x.id === v.id ? { ...x, starred: !prev } : x))
    );
    const ok = await patchTag(v.id, { starred: !prev });
    if (!ok) {
      setItems((cur) =>
        cur.map((x) => (x.id === v.id ? { ...x, starred: prev } : x))
      );
    }
  }

  function commitAddTag(v: VersionListItem, raw: string) {
    const tag = raw.trim().toLowerCase().slice(0, MAX_TAG_LEN);
    if (!tag) return;
    if (v.tags.includes(tag)) {
      toast.info(`Tag "${tag}" already on this version`);
      return;
    }
    if (v.tags.length >= MAX_TAGS) {
      toast.info(`Maximum ${MAX_TAGS} tags per version`);
      return;
    }
    const prev = v.tags;
    const next = [...v.tags, tag];
    setItems((cur) =>
      cur.map((x) => (x.id === v.id ? { ...x, tags: next } : x))
    );
    setTagInputValue("");
    // Keep the popover open so users can add several tags in a row.
    patchTag(v.id, { tags: next }).then((ok) => {
      if (!ok) {
        setItems((cur) =>
          cur.map((x) => (x.id === v.id ? { ...x, tags: prev } : x))
        );
      }
    });
  }

  function removeTag(v: VersionListItem, tag: string) {
    const prev = v.tags;
    const next = prev.filter((t) => t !== tag);
    setItems((cur) =>
      cur.map((x) => (x.id === v.id ? { ...x, tags: next } : x))
    );
    patchTag(v.id, { tags: next }).then((ok) => {
      if (!ok) {
        setItems((cur) =>
          cur.map((x) => (x.id === v.id ? { ...x, tags: prev } : x))
        );
      }
    });
  }

  function openNotes(v: VersionListItem) {
    setNotesId(v.id);
    setNotesDraft(v.notes ?? "");
  }

  async function saveNotes() {
    if (!notesId) return;
    const id = notesId;
    const prev = items.find((x) => x.id === id)?.notes ?? "";
    const next = notesDraft.slice(0, MAX_NOTES_LEN);
    setNotesSaving(true);
    setItems((cur) =>
      cur.map((x) => (x.id === id ? { ...x, notes: next } : x))
    );
    const ok = await patchTag(id, { notes: next });
    setNotesSaving(false);
    if (!ok) {
      setItems((cur) =>
        cur.map((x) => (x.id === id ? { ...x, notes: prev } : x))
      );
    } else {
      toast.success("Notes saved");
      setNotesId(null);
    }
  }

  // Helper to render the inline "add tag" popover — shared by both desktop
  // and mobile layouts so the markup stays consistent.
  function renderAddTagTrigger(v: VersionListItem) {
    const open = tagInputId === v.id;
    return (
      <Popover
        open={open}
        onOpenChange={(o) => {
          if (o) {
            setTagInputId(v.id);
            setTagInputValue("");
          } else {
            setTagInputId(null);
            setTagInputValue("");
          }
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Add tag to ${v.jobTitle}`}
            className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-muted-foreground/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
          >
            <Plus className="size-2.5" /> tag
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-60 p-2" align="start">
          <Input
            autoFocus
            placeholder="Type a tag, press Enter"
            value={tagInputValue}
            onChange={(e) => setTagInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitAddTag(v, tagInputValue);
              }
            }}
            maxLength={MAX_TAG_LEN}
            className="h-8 text-xs"
          />
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>lowercase, max {MAX_TAG_LEN} chars</span>
            <span>
              {v.tags.length}/{MAX_TAGS}
            </span>
          </div>
          <div className="mt-2 flex justify-end">
            <Button
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={() => commitAddTag(v, tagInputValue)}
            >
              <Plus className="size-3" /> Add
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  function renderTagBadges(v: VersionListItem) {
    return (v.tags ?? []).map((t) => (
      <button
        key={t}
        type="button"
        aria-label={`Remove tag ${t}`}
        onClick={() => removeTag(v, t)}
        className="group inline-flex"
      >
        <span
          className={cn(
            "animate-fade-in inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
            tagColor(t)
          )}
        >
          {t}
          <X className="size-2.5 opacity-0 transition-opacity group-hover:opacity-80" />
        </span>
      </button>
    ));
  }

  async function handleDownload(id: string, jobTitle: string, company: string) {
    setDownloadingId(id);
    try {
      const res = await fetch("/api/export/docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: id }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || `Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const m = /filename="?([^";]+)"?/i.exec(disposition);
      const filename =
        m?.[1] ||
        `${(jobTitle || "Resume").replace(/[^a-z0-9_-]+/gi, "_")}_${
          (company || "General").replace(/[^a-z0-9_-]+/gi, "_")
        }.docx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("DOCX downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api(`/api/history/versions/${deleteId}`, { method: "DELETE" });
      setItems((prev) => prev.filter((v) => v.id !== deleteId));
      toast.success("Version deleted");
      setDeleteId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  function enterCompareMode() {
    setCompareMode(true);
    setSelectedIds([]);
  }

  function exitCompareMode() {
    setCompareMode(false);
    setSelectedIds([]);
  }

  function toggleCompareSelection(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 2) {
        // Replace the oldest (first) selection so the newest pick stays.
        toast.info("Replaced the first selected version.");
        return [prev[1], id];
      }
      return [...prev, id];
    });
  }

  async function handleCompareNow() {
    if (selectedIds.length !== 2) return;
    const [aId, bId] = selectedIds;
    setCompareDialogOpen(true);
    setCompareLoading(true);
    setCompareError(null);
    setCompareData(null);
    try {
      const res = await api<CompareResult>(
        `/api/history/versions/compare?a=${encodeURIComponent(aId)}&b=${encodeURIComponent(bId)}`
      );
      setCompareData(res);
    } catch (err) {
      setCompareError(
        err instanceof Error ? err.message : "Failed to load comparison"
      );
    } finally {
      setCompareLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-6">
          <div className="h-8 w-48 bg-muted animate-pulse rounded mb-2" />
          <div className="h-4 w-32 bg-muted animate-pulse rounded" />
        </div>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="h-9 flex-1 bg-muted animate-pulse rounded" />
          <div className="flex gap-2">
            <div className="h-9 w-20 bg-muted animate-pulse rounded" />
            <div className="h-9 w-32 bg-muted animate-pulse rounded" />
            <div className="h-9 w-24 bg-muted animate-pulse rounded" />
          </div>
        </div>
        <div className="rounded-xl border bg-card overflow-hidden">
          <div className="grid grid-cols-6 gap-4 px-4 py-3 border-b bg-muted/30">
            {["Star", "Date", "Job Title", "Company", "Match", "Actions"].map(h => (
              <div key={h} className="h-4 w-full bg-muted animate-pulse rounded" />
            ))}
          </div>
          {[0, 1, 2, 3, 4].map(i => (
            <div key={i} className="grid grid-cols-6 gap-4 px-4 py-4 border-b last:border-0">
              {[1, 1, 1, 1, 1, 1].map((_, j) => (
                <div key={j} className="h-4 bg-muted animate-pulse rounded" style={{ opacity: 1 - j * 0.1 }} />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Version History</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every tailored resume you generate is saved here for review,
            re-download, or comparison.
          </p>
        </div>
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="rounded-full bg-primary/10 p-4">
              <Calendar className="size-8 text-primary" />
            </div>
            <div>
              <p className="text-lg font-semibold">
                No tailored resumes yet
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Analyze a job and tailor your resume to get started.
              </p>
            </div>
            <Button onClick={() => setView("analyze")}>
              Analyze a job
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mx-auto max-w-7xl px-4 py-6",
        compareMode && selectedIds.length > 0 && "pb-32"
      )}
    >
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Version History</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {filtered.length} of {items.length} tailored resume
            {items.length === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by title, company, tag, or note…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={starredOnly ? "default" : "outline"}
            size="sm"
            onClick={() => setStarredOnly((s) => !s)}
            className="h-9 gap-1.5"
            aria-pressed={starredOnly}
            title="Show only starred versions"
          >
            <Star
              className={cn(
                "size-4",
                starredOnly && "fill-amber-400 text-amber-500"
              )}
            />
            Starred
          </Button>
          <ArrowDownUp className="size-4 text-muted-foreground" />
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date-desc">Newest first</SelectItem>
              <SelectItem value="date-asc">Oldest first</SelectItem>
              <SelectItem value="score-desc">Score (high → low)</SelectItem>
              <SelectItem value="score-asc">Score (low → high)</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant={compareMode ? "default" : "outline"}
            size="sm"
            onClick={() =>
              compareMode ? exitCompareMode() : enterCompareMode()
            }
            className="h-9 gap-1.5"
            aria-pressed={compareMode}
          >
            {compareMode ? (
              <>
                <X className="size-4" /> Exit
              </>
            ) : (
              <>
                <Columns2 className="size-4" /> Compare
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Tag filter row */}
      {allTags.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Tag className="size-3.5" /> Tags
          </span>
          {allTags.map((t) => {
            const active = activeTag === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setActiveTag(active ? null : t)}
                aria-pressed={active}
                className={cn(
                  "animate-fade-in inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : cn(
                        "border-transparent hover:opacity-80",
                        tagColor(t)
                      )
                )}
              >
                {t}
                {active && <X className="size-3" />}
              </button>
            );
          })}
          {activeTag && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => setActiveTag(null)}
            >
              Clear filter
            </Button>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No versions match your search.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden md:block py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[48px] pl-4">Star</TableHead>
                  {compareMode && (
                    <TableHead className="w-[48px]">Sel.</TableHead>
                  )}
                  <TableHead className="w-[120px]">Date</TableHead>
                  <TableHead>Job Title</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead className="w-[200px]">Tags</TableHead>
                  <TableHead className="w-[110px]">Match</TableHead>
                  <TableHead className="w-[110px]">Template</TableHead>
                  <TableHead className="w-[260px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((v) => (
                  <TableRow
                    key={v.id}
                    className={cn(
                      "transition-colors",
                      v.starred && "bg-amber-50/50 dark:bg-amber-950/20",
                      compareMode &&
                        selectedIds.includes(v.id) &&
                        "bg-primary/5 ring-2 ring-inset ring-primary"
                    )}
                  >
                    <TableCell className="pl-4">
                      <button
                        type="button"
                        aria-label={
                          v.starred ? "Unstar version" : "Star version"
                        }
                        aria-pressed={v.starred}
                        onClick={() => toggleStar(v)}
                        className={cn(
                          "inline-flex size-8 items-center justify-center rounded-md transition-transform hover:scale-110",
                          v.starred
                            ? "text-amber-500"
                            : "text-muted-foreground hover:text-amber-500"
                        )}
                      >
                        <Star
                          className={cn(
                            "size-5",
                            v.starred && "fill-amber-400"
                          )}
                        />
                      </button>
                    </TableCell>
                    {compareMode && (
                      <TableCell>
                        <button
                          type="button"
                          aria-label={`Select ${v.jobTitle} for comparison`}
                          onClick={() => toggleCompareSelection(v.id)}
                          className={cn(
                            "flex size-6 items-center justify-center rounded-md border transition-colors",
                            selectedIds.includes(v.id)
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted-foreground/30 hover:border-primary"
                          )}
                        >
                          {selectedIds.includes(v.id) && (
                            <Check className="size-4" />
                          )}
                        </button>
                      </TableCell>
                    )}
                    <TableCell className="text-muted-foreground">
                      {formatDate(v.createdAt)}
                    </TableCell>
                    <TableCell className="font-medium">{v.jobTitle}</TableCell>
                    <TableCell>{v.company}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        {renderTagBadges(v)}
                        {v.tags.length < MAX_TAGS && renderAddTagTrigger(v)}
                      </div>
                    </TableCell>
                    <TableCell>{matchScoreBadge(v.matchScore)}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">
                        {templateLabel(v.templateId)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setPreviewId(v.id)}
                          className="h-8 gap-1.5"
                        >
                          <Eye className="size-3.5" /> Preview
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDiffId(v.id)}
                          className="h-8 gap-1.5"
                          aria-label="Diff vs master"
                        >
                          <GitCompare className="size-3.5" /> Diff
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openNotes(v)}
                          className="relative size-8"
                          aria-label={v.notes ? "Edit notes" : "Add notes"}
                          title="Notes"
                        >
                          <StickyNote className="size-3.5" />
                          {!!v.notes && (
                            <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={downloadingId === v.id}
                          onClick={() =>
                            handleDownload(v.id, v.jobTitle, v.company)
                          }
                          className="h-8 gap-1.5"
                        >
                          {downloadingId === v.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Download className="size-3.5" />
                          )}
                          DOCX
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setDeleteId(v.id)}
                          className="size-8 text-destructive hover:text-destructive"
                          aria-label="Delete version"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {filtered.map((v) => (
              <Card
                key={v.id}
                className={cn(
                  "py-0 transition-colors",
                  v.starred && "bg-amber-50/50 dark:bg-amber-950/20",
                  compareMode && "hover-lift shadow-card",
                  compareMode &&
                    selectedIds.includes(v.id) &&
                    "ring-2 ring-primary"
                )}
              >
                <CardHeader className="px-4 pt-4 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <button
                        type="button"
                        aria-label={
                          v.starred ? "Unstar version" : "Star version"
                        }
                        aria-pressed={v.starred}
                        onClick={() => toggleStar(v)}
                        className={cn(
                          "mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md transition-transform hover:scale-110",
                          v.starred
                            ? "text-amber-500"
                            : "text-muted-foreground hover:text-amber-500"
                        )}
                      >
                        <Star
                          className={cn(
                            "size-5",
                            v.starred && "fill-amber-400"
                          )}
                        />
                      </button>
                      {compareMode && (
                        <button
                          type="button"
                          aria-label={`Select ${v.jobTitle} for comparison`}
                          onClick={() => toggleCompareSelection(v.id)}
                          className={cn(
                            "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors",
                            selectedIds.includes(v.id)
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted-foreground/30 hover:border-primary"
                          )}
                        >
                          {selectedIds.includes(v.id) && (
                            <Check className="size-4" />
                          )}
                        </button>
                      )}
                      <div className="min-w-0">
                        <CardTitle className="truncate text-base">
                          {v.jobTitle}
                        </CardTitle>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {v.company} • {formatDate(v.createdAt)}
                        </p>
                      </div>
                    </div>
                    {matchScoreBadge(v.matchScore)}
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="mb-3 flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="text-xs">
                      {templateLabel(v.templateId)}
                    </Badge>
                    {renderTagBadges(v)}
                    {v.tags.length < MAX_TAGS && renderAddTagTrigger(v)}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewId(v.id)}
                      className="h-8 gap-1.5"
                    >
                      <Eye className="size-3.5" /> Preview
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDiffId(v.id)}
                      className="h-8 gap-1.5"
                    >
                      <GitCompare className="size-3.5" /> Diff
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openNotes(v)}
                      className="relative h-8 gap-1.5"
                      aria-label={v.notes ? "Edit notes" : "Add notes"}
                    >
                      <StickyNote className="size-3.5" />
                      Notes
                      {!!v.notes && (
                        <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={downloadingId === v.id}
                      onClick={() =>
                        handleDownload(v.id, v.jobTitle, v.company)
                      }
                      className="h-8 gap-1.5"
                    >
                      {downloadingId === v.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Download className="size-3.5" />
                      )}
                      DOCX
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteId(v.id)}
                      className="ml-auto h-8 gap-1.5 text-destructive"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Compare mode: sticky selection bar */}
      {compareMode && selectedIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-4">
          <div className="glass mx-auto flex max-w-3xl items-center gap-3 rounded-xl border border-border/60 px-4 py-3 shadow-lifted animate-fade-in">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Columns2 className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                Compare {selectedIds.length} of 2 selected
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {selectedIds
                  .map((id) => {
                    const v = items.find((x) => x.id === id);
                    return v ? `${v.jobTitle} @ ${v.company}` : "";
                  })
                  .filter(Boolean)
                  .join("   vs   ")}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={exitCompareMode}
              className="h-8"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleCompareNow}
              disabled={selectedIds.length !== 2}
              className="h-8 gap-1.5"
            >
              <Columns2 className="size-4" />
              Compare now
            </Button>
          </div>
        </div>
      )}

      {/* Preview Dialog */}
      <Dialog
        open={!!previewId}
        onOpenChange={(o) => !o && setPreviewId(null)}
      >
        <DialogContent className="max-h-[92vh] w-full max-w-4xl overflow-hidden p-0 sm:max-w-4xl">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="flex items-center gap-2">
              {previewDetail?.jobTitle ?? "Resume Preview"}
              {previewDetail?.company && (
                <span className="text-sm font-normal text-muted-foreground">
                  • {previewDetail.company}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              {previewDetail
                ? `Created ${formatDate(previewDetail.createdAt)} • Match ${previewDetail.matchScore}% • Template ${templateLabel(previewDetail.templateId)}`
                : "Loading tailored resume…"}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[calc(92vh-9rem)] overflow-y-auto bg-slate-200/50 p-4 dark:bg-slate-900/40">
            {previewLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="size-8 animate-spin text-primary" />
              </div>
            ) : previewDetail ? (
              <>
                <ZoomablePreview className="mb-4 max-h-[60vh]">
                  <div className="mx-auto max-w-[760px] overflow-hidden rounded-md bg-white shadow-lg">
                    <ResumePreview
                      content={previewDetail.tailoredContent}
                      templateId={previewDetail.templateId}
                    />
                  </div>
                </ZoomablePreview>
                {previewDetail.changeSummary?.length > 0 && (
                  <div className="mx-auto mt-4 max-w-[760px]">
                    <Card className="py-0">
                      <CardHeader className="px-4 pt-4 pb-2">
                        <CardTitle className="flex items-center gap-2 text-sm">
                          <ChevronDown className="size-4" />
                          Changes applied ({previewDetail.changeSummary.length})
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="px-4 pb-4">
                        <ul className="space-y-1.5 text-xs">
                          {previewDetail.changeSummary.map((c) => (
                            <li
                              key={c.id}
                              className="flex items-start gap-2 text-muted-foreground"
                            >
                              <Badge
                                variant="outline"
                                className="shrink-0 text-[10px] uppercase"
                              >
                                {c.section}
                              </Badge>
                              <span>{c.description}</span>
                            </li>
                          ))}
                        </ul>
                      </CardContent>
                    </Card>
                  </div>
                )}
                <div className="mx-auto mt-4 flex max-w-[760px] flex-wrap items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (previewDetail.jobAnalysisId) {
                        setActiveJobId(previewDetail.jobAnalysisId);
                        setView("analyze");
                      } else {
                        setView("analyze");
                      }
                    }}
                  >
                    View source job
                  </Button>
                  <Button
                    size="sm"
                    disabled={downloadingId === previewDetail.id}
                    onClick={() =>
                      handleDownload(
                        previewDetail.id,
                        previewDetail.jobTitle,
                        previewDetail.company
                      )
                    }
                  >
                    {downloadingId === previewDetail.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Download className="size-3.5" />
                    )}
                    Download DOCX
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* Diff vs Master Dialog */}
      <Dialog
        open={!!diffId}
        onOpenChange={(o) => !o && !diffLoading && setDiffId(null)}
      >
        <DialogContent className="max-h-[92vh] w-full max-w-6xl overflow-hidden p-0 sm:max-w-6xl animate-fade-in">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="flex items-center gap-2">
              <GitCompare className="size-4 text-primary" />
              {diffData?.version.jobTitle ?? "Diff vs Master Resume"}
              {diffData?.version.company && (
                <span className="text-sm font-normal text-muted-foreground">
                  • {diffData.version.company}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              {diffData
                ? `${diffData.changes.length} change${diffData.changes.length !== 1 ? "s" : ""} from your master resume`
                : "Comparing tailored version against your master resume…"}
            </DialogDescription>
          </DialogHeader>
          <div className="flex max-h-[calc(92vh-9rem)] flex-col overflow-hidden">
            {diffLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="size-8 animate-spin text-primary" />
              </div>
            ) : diffData ? (
              <>
                {/* Changes summary */}
                {diffData.changes.length > 0 && (
                  <div className="border-b bg-muted/30 px-6 py-3">
                    <div className="flex flex-wrap gap-2">
                      {diffData.changes.map((c) => (
                        <Badge
                          key={c.id}
                          variant="outline"
                          className={`gap-1 text-[10px] ${
                            c.type === "added"
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : c.type === "removed"
                                ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                : c.type === "reordered"
                                  ? "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300"
                                  : "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                          }`}
                          title={c.description}
                        >
                          {c.type === "added" && <Plus className="size-2.5" />}
                          {c.type === "removed" && <X className="size-2.5" />}
                          {c.type === "modified" && <ChevronDown className="size-2.5" />}
                          {c.type === "reordered" && <ArrowDownUp className="size-2.5" />}
                          {c.section}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {/* Side-by-side previews */}
                <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-2">
                  <div className="flex flex-col overflow-hidden border-r">
                    <div className="border-b bg-slate-100 px-4 py-2 dark:bg-slate-800/50">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Master Resume
                      </p>
                    </div>
                    <div className="scroll-thin max-h-[60vh] overflow-y-auto bg-slate-200/50 p-3 dark:bg-slate-900/40">
                      <div className="mx-auto overflow-hidden rounded-md bg-white shadow-md">
                        <ResumePreview
                          content={diffData.master as never}
                          templateId="modern"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col overflow-hidden">
                    <div className="border-b bg-primary/5 px-4 py-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                        Tailored Version
                      </p>
                    </div>
                    <div className="scroll-thin max-h-[60vh] overflow-y-auto bg-slate-200/50 p-3 dark:bg-slate-900/40">
                      <div className="mx-auto overflow-hidden rounded-md bg-white shadow-md ring-2 ring-primary/20">
                        <ResumePreview
                          content={diffData.tailored as never}
                          templateId={diffData.version.templateId as never}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                {/* Change details list */}
                {diffData.changes.length > 0 && (
                  <div className="max-h-32 overflow-y-auto border-t bg-muted/30 px-6 py-3 scroll-thin">
                    <p className="mb-2 text-xs font-semibold">Change Details</p>
                    <ul className="space-y-1">
                      {diffData.changes.map((c) => (
                        <li
                          key={c.id}
                          className="flex items-start gap-2 text-xs text-muted-foreground"
                        >
                          <Badge
                            variant="outline"
                            className="shrink-0 text-[10px] uppercase"
                          >
                            {c.section}
                          </Badge>
                          <span>{c.description}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete AlertDialog */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && !deleting && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this version?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the tailored resume. The original job
              analysis and your master resume are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Comparison Dialog */}
      <Dialog
        open={compareDialogOpen}
        onOpenChange={(o) => !o && setCompareDialogOpen(false)}
      >
        <DialogContent className="flex max-h-[90vh] w-full max-w-7xl flex-col gap-0 overflow-hidden p-0 animate-fade-in sm:max-w-7xl">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="flex items-center gap-2">
              <Columns2 className="size-5 text-primary" />
              Comparing 2 Versions
            </DialogTitle>
            <DialogDescription>
              Side-by-side preview of two tailored resumes with a quick diff
              summary.
            </DialogDescription>
          </DialogHeader>

          {compareLoading ? (
            <div className="flex flex-1 items-center justify-center py-24">
              <Loader2 className="size-8 animate-spin text-primary" />
              <span className="sr-only">Loading comparison…</span>
            </div>
          ) : compareError ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-center">
              <AlertCircle className="size-8 text-destructive" />
              <p className="text-sm text-muted-foreground">{compareError}</p>
              <Button size="sm" variant="outline" onClick={handleCompareNow}>
                Retry
              </Button>
            </div>
          ) : compareData ? (
            <>
              {/* Diff summary bar */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b bg-muted/40 px-6 py-2 text-xs text-muted-foreground">
                {(() => {
                  const aExp =
                    compareData.a.tailoredContent.experiences?.length ?? 0;
                  const bExp =
                    compareData.b.tailoredContent.experiences?.length ?? 0;
                  const aSkills = countSkills(
                    compareData.a.tailoredContent.skills
                  );
                  const bSkills = countSkills(
                    compareData.b.tailoredContent.skills
                  );
                  const aProj =
                    compareData.a.tailoredContent.projects?.length ?? 0;
                  const bProj =
                    compareData.b.tailoredContent.projects?.length ?? 0;
                  const scoreDiff =
                    compareData.b.matchScore - compareData.a.matchScore;
                  const scoreDiffStr = `${scoreDiff > 0 ? "+" : ""}${scoreDiff}%`;
                  return (
                    <>
                      <span>
                        <span className="font-medium text-foreground">
                          Version A:
                        </span>{" "}
                        {aExp} experiences · {aSkills} skills · {aProj} projects
                      </span>
                      <span>
                        <span className="font-medium text-foreground">
                          Version B:
                        </span>{" "}
                        {bExp} experiences · {bSkills} skills · {bProj} projects
                      </span>
                      <span
                        className={cn(
                          "font-medium",
                          scoreDiff > 0
                            ? "text-green-600 dark:text-green-400"
                            : scoreDiff < 0
                              ? "text-destructive"
                              : "text-muted-foreground"
                        )}
                      >
                        Score difference: {scoreDiffStr}
                      </span>
                    </>
                  );
                })()}
              </div>

              {/* Side-by-side columns */}
              <div className="grid flex-1 grid-cols-1 gap-4 overflow-hidden p-4 md:grid-cols-2">
                {(["a", "b"] as const).map((side) => {
                  const v = compareData[side];
                  return (
                    <div
                      key={side}
                      className="flex min-h-0 flex-col overflow-hidden rounded-lg border bg-background"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card px-4 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Badge
                            variant="outline"
                            className="bg-primary/10 text-primary"
                          >
                            {side.toUpperCase()}
                          </Badge>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {v.jobTitle}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {v.company} • {formatDate(v.createdAt)}
                            </p>
                          </div>
                        </div>
                        {matchScoreBadge(v.matchScore)}
                      </div>
                      <div className="scroll-thin max-h-[70vh] min-h-0 flex-1 overflow-y-auto bg-slate-200/50 p-4 dark:bg-slate-900/40">
                        <div className="mx-auto max-w-[760px] overflow-hidden rounded-md bg-white shadow-lg">
                          <ResumePreview
                            content={v.tailoredContent}
                            templateId={v.templateId}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t px-6 py-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCompareDialogOpen(false)}
            >
              Close
            </Button>
            {compareData && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={downloadingId === compareData.a.id}
                  onClick={() =>
                    handleDownload(
                      compareData.a.id,
                      compareData.a.jobTitle,
                      compareData.a.company
                    )
                  }
                >
                  {downloadingId === compareData.a.id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  Download A
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={downloadingId === compareData.b.id}
                  onClick={() =>
                    handleDownload(
                      compareData.b.id,
                      compareData.b.jobTitle,
                      compareData.b.company
                    )
                  }
                >
                  {downloadingId === compareData.b.id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  Download B
                </Button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Notes Dialog */}
      <Dialog
        open={!!notesId}
        onOpenChange={(o) => !o && !notesSaving && setNotesId(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <StickyNote className="size-4 text-primary" />
              Version notes
            </DialogTitle>
            <DialogDescription>
              Private reminders about this tailored resume — only visible to
              you. Capture next-step tweaks or why you saved it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Textarea
              autoFocus
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="e.g. Strong for senior backend roles. Next time, lead with the Kafka migration story."
              className="min-h-32"
              maxLength={MAX_NOTES_LEN}
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {notesDraft.length}/{MAX_NOTES_LEN}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={notesSaving}
                  onClick={() => setNotesId(null)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={notesSaving}
                  onClick={saveNotes}
                >
                  {notesSaving ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Check className="size-3.5" />
                  )}
                  Save notes
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
