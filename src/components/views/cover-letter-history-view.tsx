"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  Copy,
  Download,
  Eye,
  FileType,
  Loader2,
  Mail,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface CoverLetterItem {
  id: string;
  jobTitle: string;
  company: string;
  tone: string;
  length: string;
  template: string;
  content: string;
  createdAt: string;
  jobAnalysisId: string | null;
  wordCount: number;
}

type TemplateFilter = "all" | "classic" | "modern" | "narrative" | "concise";
type SortKey = "date-desc" | "date-asc";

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

function formatRelative(iso: string): string {
  try {
    const d = new Date(iso);
    const diffMs = Date.now() - d.getTime();
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (days < 1) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    if (days < 30) {
      const weeks = Math.floor(days / 7);
      return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
    }
    return formatDate(iso);
  } catch {
    return iso;
  }
}

function TemplateBadge({ template }: { template: string }) {
  const t = (template || "classic").toLowerCase();
  const map: Record<string, string> = {
    classic:
      "bg-primary/10 text-primary border-primary/30 dark:text-primary capitalize",
    modern:
      "bg-purple-500/10 text-purple-700 border-purple-500/30 dark:text-purple-300 capitalize",
    narrative:
      "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300 capitalize",
    concise:
      "bg-slate-500/10 text-slate-700 border-slate-500/30 dark:text-slate-300 capitalize",
  };
  return (
    <Badge variant="outline" className={cn(map[t] ?? "")}>
      {t}
    </Badge>
  );
}

function ToneBadge({ tone }: { tone: string }) {
  const t = (tone || "professional").toLowerCase();
  const map: Record<string, string> = {
    professional:
      "bg-primary/10 text-primary border-primary/30 dark:text-primary capitalize",
    conversational:
      "bg-cyan-500/10 text-cyan-700 border-cyan-500/30 dark:text-cyan-300 capitalize",
    enthusiastic:
      "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300 capitalize",
  };
  return (
    <Badge variant="outline" className={cn(map[t] ?? "capitalize")}>
      {t}
    </Badge>
  );
}

function LengthBadge({ length }: { length: string }) {
  const l = (length || "medium").toLowerCase();
  return (
    <Badge variant="outline" className="capitalize">
      {l}
    </Badge>
  );
}

function safeFileName(name: string): string {
  const cleaned = (name || "Unknown")
    .replace(/[^a-zA-Z0-9-_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "Unknown";
}

export function CoverLetterHistoryView() {
  const { setView } = useApp();

  const [items, setItems] = useState<CoverLetterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [templateFilter, setTemplateFilter] = useState<TemplateFilter>("all");
  const [sort, setSort] = useState<SortKey>("date-desc");

  const [viewItem, setViewItem] = useState<CoverLetterItem | null>(null);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ items: CoverLetterItem[] }>("/api/cover-letters");
      setItems(res.items ?? []);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load cover letters";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let arr = items;
    if (q) {
      arr = arr.filter(
        (e) =>
          e.jobTitle?.toLowerCase().includes(q) ||
          e.company?.toLowerCase().includes(q)
      );
    }
    if (templateFilter !== "all") {
      arr = arr.filter(
        (e) => (e.template || "classic").toLowerCase() === templateFilter
      );
    }
    arr = [...arr].sort((a, b) => {
      const at = new Date(a.createdAt).getTime();
      const bt = new Date(b.createdAt).getTime();
      return sort === "date-asc" ? at - bt : bt - at;
    });
    return arr;
  }, [items, search, templateFilter, sort]);

  async function handleCopy(item: CoverLetterItem) {
    try {
      await navigator.clipboard.writeText(item.content || "");
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy to clipboard");
    }
  }

  function handleDownload(item: CoverLetterItem) {
    try {
      const blob = new Blob([item.content || ""], {
        type: "text/plain;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `CoverLetter_${safeFileName(item.company)}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Downloaded");
    } catch {
      toast.error("Couldn't download");
    }
  }

  async function handleDownloadDocx(item: CoverLetterItem) {
    try {
      const res = await fetch(`/api/cover-letters/${item.id}/export`);
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `CoverLetter_${safeFileName(item.company)}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Downloaded DOCX");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Couldn't download DOCX"
      );
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api(`/api/cover-letters/${deleteId}`, { method: "DELETE" });
      setItems((prev) => prev.filter((e) => e.id !== deleteId));
      toast.success("Cover letter deleted");
      setDeleteId(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete";
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  }

  // Loading state
  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 animate-fade-in">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Skeleton className="h-8 w-56" />
            <Skeleton className="mt-2 h-4 w-72" />
          </div>
          <Skeleton className="h-10 w-36" />
        </div>
        <Skeleton className="mb-4 h-12 w-full" />
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    );
  }

  // Error state (no items loaded)
  if (error && items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 animate-fade-in">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">
            Cover Letter History
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All cover letters you&apos;ve generated
          </p>
        </div>
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" onClick={load}>
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Empty state
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 animate-fade-in">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">
            Cover Letter History
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All cover letters you&apos;ve generated
          </p>
        </div>
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="rounded-full bg-primary/10 p-4">
              <Mail className="size-8 text-primary" />
            </div>
            <div>
              <p className="text-lg font-semibold">No cover letters yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Once you generate a cover letter, it will be saved here so you
                can re-read, copy, download, or delete it later.
              </p>
            </div>
            <Button onClick={() => setView("cover-letter")}>
              <Mail className="size-4" /> Generate a cover letter
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 animate-fade-in">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Cover Letter History
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All cover letters you&apos;ve generated
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 shadow-card">
          <Mail className="size-4 text-primary" />
          <span className="text-sm font-semibold tabular-nums">
            {items.length}
          </span>
          <span className="text-xs text-muted-foreground">
            {items.length === 1 ? "letter" : "letters"}
          </span>
        </div>
      </div>

      {/* Filter bar */}
      <Card className="mb-4 py-0">
        <CardContent className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by job title or company…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              aria-label="Search cover letters"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={templateFilter}
              onValueChange={(v) => setTemplateFilter(v as TemplateFilter)}
            >
              <SelectTrigger
                className="w-[160px]"
                aria-label="Filter by template"
              >
                <SelectValue placeholder="Template" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All templates</SelectItem>
                <SelectItem value="classic">Classic</SelectItem>
                <SelectItem value="modern">Modern</SelectItem>
                <SelectItem value="narrative">Narrative</SelectItem>
                <SelectItem value="concise">Concise</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={sort}
              onValueChange={(v) => setSort(v as SortKey)}
            >
              <SelectTrigger
                className="w-[170px]"
                aria-label="Sort cover letters"
              >
                <ArrowDownUp className="size-3.5" />
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date-desc">Newest first</SelectItem>
                <SelectItem value="date-asc">Oldest first</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Results count */}
      <p className="mb-3 text-xs text-muted-foreground">
        {filtered.length} of {items.length}{" "}
        {items.length === 1 ? "letter" : "letters"} shown
      </p>

      {filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No cover letters match your filters.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden py-0 md:block">
            <div className="scroll-thin max-h-[60vh] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead className="w-[130px]">Date</TableHead>
                    <TableHead>Job Title</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead className="w-[110px]">Template</TableHead>
                    <TableHead className="w-[140px]">Tone</TableHead>
                    <TableHead className="w-[100px]">Length</TableHead>
                    <TableHead className="w-[70px] text-right">Words</TableHead>
                    <TableHead className="w-[220px] text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item) => (
                    <TableRow
                      key={item.id}
                      className="transition-colors hover:bg-muted/40"
                    >
                      <TableCell className="text-muted-foreground">
                        <div className="text-sm">
                          {formatDate(item.createdAt)}
                        </div>
                        <div className="text-[11px] text-muted-foreground/70">
                          {formatRelative(item.createdAt)}
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">
                        {item.jobTitle || "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.company || "—"}
                      </TableCell>
                      <TableCell>
                        <TemplateBadge template={item.template} />
                      </TableCell>
                      <TableCell>
                        <ToneBadge tone={item.tone} />
                      </TableCell>
                      <TableCell>
                        <LengthBadge length={item.length} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {item.wordCount ?? 0}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            onClick={() => setViewItem(item)}
                            aria-label={`View cover letter for ${item.jobTitle} at ${item.company}`}
                            title="View"
                          >
                            <Eye className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            onClick={() => handleCopy(item)}
                            aria-label="Copy cover letter"
                            title="Copy"
                          >
                            <Copy className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            onClick={() => handleDownload(item)}
                            aria-label="Download cover letter as text"
                            title="Download .txt"
                          >
                            <Download className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            onClick={() => handleDownloadDocx(item)}
                            aria-label="Download cover letter as DOCX"
                            title="Download DOCX"
                          >
                            <FileType className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8 text-destructive hover:text-destructive"
                            onClick={() => setDeleteId(item.id)}
                            aria-label="Delete cover letter"
                            title="Delete"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>

          {/* Mobile cards */}
          <div className="scroll-thin grid max-h-[70vh] gap-3 overflow-y-auto md:hidden">
            {filtered.map((item) => (
              <Card key={item.id} className="hover-lift shadow-card py-0">
                <CardHeader className="px-4 pb-2 pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base">
                        {item.jobTitle || "Untitled role"}
                      </CardTitle>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {item.company || "—"} • {formatDate(item.createdAt)}
                      </p>
                    </div>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <Mail className="size-4" />
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <TemplateBadge template={item.template} />
                    <ToneBadge tone={item.tone} />
                    <LengthBadge length={item.length} />
                    <span className="text-xs text-muted-foreground">
                      {item.wordCount ?? 0} words
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setViewItem(item)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <Eye className="size-3.5" /> View
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopy(item)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <Copy className="size-3.5" /> Copy
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownload(item)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <Download className="size-3.5" /> .txt
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadDocx(item)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <FileType className="size-3.5" /> DOCX
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteId(item.id)}
                      className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive"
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

      {/* View Dialog */}
      <Dialog
        open={!!viewItem}
        onOpenChange={(o) => !o && setViewItem(null)}
      >
        <DialogContent className="flex max-h-[90vh] w-full max-w-2xl flex-col gap-0 overflow-hidden p-0 animate-fade-in sm:max-w-2xl">
          {viewItem ? (
            <>
              <DialogHeader className="border-b px-6 py-4">
                <DialogTitle className="flex items-center gap-2">
                  <Mail className="size-5 text-primary" />
                  <span className="truncate">
                    {viewItem.jobTitle || "Untitled role"}
                  </span>
                </DialogTitle>
                <DialogDescription className="flex flex-wrap items-center gap-2">
                  <span className="truncate">{viewItem.company || "—"}</span>
                  <span className="text-muted-foreground/60">•</span>
                  <span>{formatDate(viewItem.createdAt)}</span>
                </DialogDescription>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <TemplateBadge template={viewItem.template} />
                  <ToneBadge tone={viewItem.tone} />
                  <LengthBadge length={viewItem.length} />
                  <Badge variant="outline" className="tabular-nums">
                    {viewItem.wordCount ?? 0} words
                  </Badge>
                </div>
              </DialogHeader>

              <div className="scroll-thin flex-1 overflow-y-auto bg-muted/30 px-4 py-6 sm:px-6">
                <div className="mx-auto max-w-xl rounded-lg bg-background p-5 shadow-sm sm:p-6">
                  <pre className="whitespace-pre-wrap font-serif text-[15px] leading-relaxed text-foreground">
                    {viewItem.content || "—"}
                  </pre>
                </div>
              </div>

              <DialogFooter className="flex-col gap-2 border-t bg-card px-6 py-4 sm:flex-row">
                <Button
                  variant="outline"
                  onClick={() => handleCopy(viewItem)}
                  className="gap-1.5"
                >
                  <Copy className="size-4" /> Copy
                </Button>
                <Button
                  onClick={() => handleDownload(viewItem)}
                  className="gap-1.5"
                >
                  <Download className="size-4" /> Download .txt
                </Button>
                <Button
                  onClick={() => handleDownloadDocx(viewItem)}
                  className="gap-1.5"
                >
                  <FileType className="size-4" /> Download .docx
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Delete AlertDialog */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && !deleting && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this cover letter?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the cover letter. This action cannot be
              undone.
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
    </div>
  );
}
